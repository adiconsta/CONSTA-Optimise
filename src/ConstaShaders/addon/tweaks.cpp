#include "tweaks.h"
#include "layer.h"
#include "reflect.h"
#include "../core/menu.h"
#include "../core/fonts_icons.h"
#include <reshade.hpp>
#include <imgui.h>
#include <algorithm>
#include <fstream>
#include <atomic>
#include <mutex>
#include <unordered_map>

using namespace reshade::api;

namespace {
struct CB { std::string name; uint32_t size = 0; std::vector<reflect::Var> vars; std::vector<float> last; uint32_t writes = 0; bool useful = false; };
struct Bind { int stage; uint32_t slot; int cb; };
struct Ov { int cb; uint32_t offset; float mult; bool set = false; }; // set: valoarea devine mult

std::mutex mtx;
std::vector<CB> cbs; std::unordered_map<std::string, int> cbByKey;
std::unordered_map<uint64_t, std::vector<Bind>> byPipeline;
std::unordered_map<uint64_t, int> bufToCb;
std::unordered_map<uint64_t, uint8_t *> mapped;
std::vector<Ov> ovs; std::unordered_map<std::string, float> saved; // „buffer|marime|variabila|componenta” -> multiplicator (doar dezvoltare)
std::filesystem::path file; bool applying = false, devActive = false;
// Reglajele pentru jucatori: valori ale jocului gasite in analiza shaderelor GTA (nume de buffer + variabila), cu multiplicatorul dat de meniu.
struct Rule { const char *cb, *var; float m[4]; };
Rule rules[] = {
    { "misc_globals", "gGlobalFogIntensity", { 1, 1, 1, 1 } }, { "rmptfx_litsprite_locals", "gHeatHaze", { 1, 1, 1, 1 } },
    { "sky_system_locals", "zenithColor", { 1, 1, 1, 1 } }, { "sky_system_locals", "zenithTransitionColor", { 1, 1, 1, 1 } },
    { "sky_system_locals", "azimuthEastColor", { 1, 1, 1, 1 } }, { "sky_system_locals", "azimuthWestColor", { 1, 1, 1, 1 } }, { "sky_system_locals", "azimuthTransitionColor", { 1, 1, 1, 1 } },
    { "sky_system_locals", "sunColorHdr", { 1, 1, 1, 1 } }, { "sky_system_locals", "sunDiscColorHdr", { 1, 1, 1, 1 } },
    { "sky_system_locals", "moonIntensity", { 1, 1, 1, 1 } }, { "sky_system_locals", "starfieldIntensity", { 1, 1, 1, 1 } },
};
// Valori fara nume, gasite dupa pozitia in buffer (bufferul e recunoscut dupa nume + marime din shaderele GTA):
// lighting_globals (960 B): 0x334 si 0x344 = densitatea cetii din departare; 0x2B0..0x310 = 7 culori de lumina ambientala (umbrele).
// more_stuff (128 B) 0x38 = cat de ude sunt drumurile; ssao_locals (352 B) 0x40 = umbrele de contact (AO);
// postfx_cbuffer (1488 B): 0x210 / 0x214 = tremurul aerului, 0x4D0 = adaptarea ochiului; puddle_locals (48 B) 0x10 = 1 -> fara balti.
struct ORule { const char *cb; uint32_t size, off; float m; bool set = false; bool on = false; };
ORule orules[] = { { "lighting_globals", 960, 0x334, 1 }, { "lighting_globals", 960, 0x344, 1 }, { "more_stuff", 128, 0x38, 1 }, { "ssao_locals", 352, 0x40, 1 },
                   { "postfx_cbuffer", 1488, 0x210, 0 }, { "postfx_cbuffer", 1488, 0x214, 0 }, { "postfx_cbuffer", 1488, 0x4D0, 0 }, { "puddle_locals", 48, 0x10, 1, true } };
enum { O_Fog0, O_Fog1, O_Wet, O_Ao, O_Heat0, O_Heat1, O_Adapt, O_Puddle, O_COUNT };
bool oActive(const ORule &o) { return o.on; } // pornita doar de frame()
const uint32_t kAmbient[] = { 0x2B0, 0x2C0, 0x2D0, 0x2E0, 0x2F0, 0x300, 0x310 };
float ambMult = 1; // umbre mai deschise
// Luminile (lighting_locals, 336 B, cate unul pe lumina): 0x30 culoare RGB, 0x3C puterea, 0xE0 puterea conului prin aer.
struct LightSet { bool on = false; float bright = 1, emergency = 1, strength = 0; int scope = 0; float tr = 1, tg = 1, tb = 1; } lights;
enum { R_Fog, R_Heat, R_Sky0, R_Sky4 = R_Sky0 + 4, R_Sun, R_Disc, R_Moon, R_Stars, R_COUNT };
bool setRule(int i, float a, float b, float c, float d) { float n[4] = { a, b, c, d }; bool ch = false; for (int k = 0; k < 4; k++) { ch |= rules[i].m[k] != n[k]; rules[i].m[k] = n[k]; } return ch; }

const char *kUseful[] = { "fog", "sky", "sun", "moon", "star", "cloud", "light", "haze", "expos", "bloom", "ambient", "dir", "height", "dens", "atmos", "scatter", "horizon", "zenith", "weather", "rain", "snow", "lamp", "glow", "tone", "color", "colour" };
bool usefulName(std::string s) { std::transform(s.begin(), s.end(), s.begin(), ::tolower); for (const char *k : kUseful) if (s.find(k) != std::string::npos) return true; return false; }
std::string key(const CB &c, const std::string &var, int comp) { return c.name + "|" + std::to_string(c.size) + "|" + var + "|" + std::to_string(comp); }

void rebuild() { // lista de modificari activa: reglajele din meniu + cele din dezvoltare (sub mtx)
    ovs.clear();
    for (int i = 0; i < (int)cbs.size(); i++) for (const auto &v : cbs[i].vars) for (int k = 0; k < 4 && k * 4u < v.size; k++) {
        float m = 1;
        for (const Rule &ru : rules) if (std::fabs(ru.m[k] - 1) > 0.001f && cbs[i].name == ru.cb && v.name == ru.var) m *= ru.m[k];
        if (devActive) { auto it = saved.find(key(cbs[i], v.name, k)); if (it != saved.end()) m *= it->second; }
        if (std::fabs(m - 1) > 0.001f) ovs.push_back({ i, v.offset + k * 4, m });
    }
    for (int i = 0; i < (int)cbs.size(); i++) {
        for (const ORule &o : orules) if (oActive(o) && cbs[i].size == o.size && cbs[i].name == o.cb) ovs.push_back({ i, o.off, o.m, o.set });
        if (std::fabs(ambMult - 1) > 0.001f && cbs[i].size == 960 && cbs[i].name == "lighting_globals") for (uint32_t a : kAmbient) for (int k = 0; k < 3; k++) ovs.push_back({ i, a + k * 4, ambMult });
    }
}
void load() { std::ifstream f(file); std::string line; while (std::getline(f, line)) { size_t e = line.rfind('='); if (e != std::string::npos) saved[line.substr(0, e)] = (float)atof(line.c_str() + e + 1); } }
void save() { std::ofstream f(file, std::ios::trunc); for (auto &s : saved) if (std::fabs(s.second - 1) > 0.001f) f << s.first << "=" << s.second << "\n"; }

int stageIndex(uint32_t st, bool pipeline) {
    if (pipeline) return (st & (uint32_t)pipeline_stage::pixel_shader) ? 1 : (st & (uint32_t)pipeline_stage::vertex_shader) ? 0 : -1;
    return (st & (uint32_t)shader_stage::pixel) ? 1 : (st & (uint32_t)shader_stage::vertex) ? 0 : -1;
}

// Siguranta: urmarim bufferele doar cand e nevoie (o reglare pornita sau panoul de dezvoltare), le legam de un nume doar daca
// marimea bufferului real e exact cea din shader si nu e legat cu decalaj, iar la orice acces gresit oprim tot, fara sa dam jocul peste cap.
std::atomic<bool> tracking{ false }, broken{ false };
std::unordered_map<uint64_t, uint64_t> bufSize;

#ifdef _MSC_VER
bool safeCopy(void *d, const void *s, size_t n) { __try { memcpy(d, s, n); return true; } __except (EXCEPTION_EXECUTE_HANDLER) { return false; } }
bool safeScale(float *f, float m, bool set) { __try { if (set) *f = m; else *f *= m; return true; } __except (EXCEPTION_EXECUTE_HANDLER) { return false; } }
#else
bool safeCopy(void *d, const void *s, size_t n) { memcpy(d, s, n); return true; }
bool safeScale(float *f, float m, bool set) { if (set) *f = m; else *f *= m; return true; }
#endif
void fail(const char *where) {
    if (broken.exchange(true)) return; tracking = false; bufToCb.clear(); mapped.clear();
    reshade::log::message(reshade::log::level::error, (std::string("CONSTA Shaders: reglajele jocului oprite dupa o eroare in ") + where).c_str());
}

uint64_t sizeOf(device *dev, uint64_t buf) {
    auto it = bufSize.find(buf); if (it != bufSize.end()) return it->second;
    resource_desc d = dev->get_resource_desc(resource{ buf }); uint64_t n = d.type == resource_type::buffer ? d.buffer.size : 0;
    bufSize[buf] = n; return n;
}
struct Cur { command_list *c = nullptr; uint64_t pipe[2] = {}; uint64_t buf[2][16] = {}; bool whole[2][16] = {}; } cur[4]; int nextCur = 0;
Cur &state(command_list *c) { for (Cur &s : cur) if (s.c == c) return s; Cur &s = cur[nextCur++ & 3]; s = {}; s.c = c; return s; }
void link(device *dev, Cur &s, int st) { // leaga bufferele legate acum de numele constantelor din shaderul curent
    auto it = byPipeline.find(s.pipe[st]); if (it == byPipeline.end()) return;
    for (const Bind &b : it->second) {
        if (b.stage != st || b.slot >= 16 || !s.buf[st][b.slot] || !s.whole[st][b.slot]) continue;
        uint64_t buf = s.buf[st][b.slot];
        if (sizeOf(dev, buf) == cbs[b.cb].size) bufToCb[buf] = b.cb; else bufToCb.erase(buf);
    }
}

void onInit(device *dev, pipeline_layout, uint32_t n, const pipeline_subobject *sub, pipeline p) {
    if (dev->get_api() != device_api::d3d11) return;
    std::vector<Bind> binds;
    std::lock_guard<std::mutex> l(mtx);
    for (uint32_t i = 0; i < n; i++) {
        int st = sub[i].type == pipeline_subobject_type::pixel_shader ? 1 : sub[i].type == pipeline_subobject_type::vertex_shader ? 0 : -1;
        if (st < 0 || !sub[i].data) continue;
        const shader_desc &sd = *(const shader_desc *)sub[i].data;
        for (auto &b : reflect::parse(sd.code, sd.code_size)) {
            std::string k = b.name + "#" + std::to_string(b.size); auto it = cbByKey.find(k); int idx;
            if (it != cbByKey.end()) idx = it->second;
            else {
                if (b.size == 0 || b.size > 65536 || cbs.size() > 4000) continue;
                CB c; c.name = b.name; c.size = b.size; c.vars = b.vars; c.last.assign(b.size / 4, 0.0f);
                c.useful = usefulName(c.name); for (auto &v : c.vars) c.useful |= usefulName(v.name);
                idx = (int)cbs.size(); cbs.push_back(std::move(c)); cbByKey[k] = idx; rebuild();
            }
            binds.push_back({ st, b.slot, idx });
        }
    }
    if (!binds.empty()) byPipeline[p.handle] = std::move(binds);
}
void onDestroy(device *, pipeline p) { std::lock_guard<std::mutex> l(mtx); byPipeline.erase(p.handle); }
void onDestroyResource(device *, resource r) { // adresa unui buffer sters poate fi refolosita de joc pentru altceva
    std::lock_guard<std::mutex> l(mtx); bufToCb.erase(r.handle); bufSize.erase(r.handle); mapped.erase(r.handle);
}

void onBind(command_list *c, pipeline_stage st, pipeline p) {
    if (!tracking.load(std::memory_order_relaxed)) return;
    int s = stageIndex((uint32_t)st, true); if (s < 0) return;
    std::lock_guard<std::mutex> l(mtx); Cur &cs = state(c); cs.pipe[s] = p.handle;
    if (((uint32_t)st & (uint32_t)pipeline_stage::vertex_shader) && s == 1) { cs.pipe[0] = p.handle; link(c->get_device(), cs, 0); }
    link(c->get_device(), cs, s);
}
void onPush(command_list *c, shader_stage st, pipeline_layout, uint32_t, const descriptor_table_update &u) {
    if (!tracking.load(std::memory_order_relaxed) || u.type != descriptor_type::constant_buffer || !u.descriptors) return;
    const auto *r = (const buffer_range *)u.descriptors; std::lock_guard<std::mutex> l(mtx); Cur &cs = state(c);
    for (int s = 0; s < 2; s++) {
        if (!(((uint32_t)st) & (s ? (uint32_t)shader_stage::pixel : (uint32_t)shader_stage::vertex))) continue;
        for (uint32_t i = 0; i < u.count && u.binding + i < 16; i++) { cs.buf[s][u.binding + i] = r[i].buffer.handle; cs.whole[s][u.binding + i] = r[i].offset == 0; }
        link(c->get_device(), cs, s);
    }
}

bool finite(float f) { return std::isfinite(f); }
bool orangeLamp(float r, float g, float b) { return r > 0 && finite(r) && r >= g && g >= b && g >= r * 0.45f && b <= r * 0.8f && r - b >= r * 0.12f; }
void editLight(float *L) { // L = inceputul bufferului lighting_locals
    float r = L[12], g = L[13], b = L[14]; if (!finite(r) || !finite(g) || !finite(b)) return;
    bool red = r > 0 && g <= r * 0.3f && b <= r * 0.3f, blue = b > 0 && r <= b * 0.3f && g <= b * 0.6f;
    if ((red || blue) && std::fabs(lights.emergency - 1) > 0.001f) { L[15] *= lights.emergency; L[56] *= lights.emergency; return; } // girofaruri
    bool lamp = orangeLamp(r, g, b);
    if (!lamp && lights.scope == 0) return;
    if (lights.strength > 0) {
        float mx = std::max(r, std::max(g, b)), tm = std::max(lights.tr, std::max(lights.tg, lights.tb));
        if (mx > 0 && tm > 0) { float k = mx / tm, t = lights.strength; L[12] = r + (lights.tr * k - r) * t; L[13] = g + (lights.tg * k - g) * t; L[14] = b + (lights.tb * k - b) * t; }
    }
    if (std::fabs(lights.bright - 1) > 0.001f) { L[15] *= lights.bright; L[56] *= lights.bright; }
}
#ifdef _MSC_VER
bool safeLight(uint8_t *d) { __try { editLight((float *)d); return true; } __except (EXCEPTION_EXECUTE_HANDLER) { return false; } }
#else
bool safeLight(uint8_t *d) { editLight((float *)d); return true; }
#endif
bool patch(int cb, uint8_t *data, uint64_t offset, uint64_t size, bool scale) { // sub mtx; size = cat e valid in data
    CB &c = cbs[cb]; c.writes++;
    if (scale && lights.on && offset == 0 && size >= 0xE4 && c.size == 336 && c.name == "lighting_locals" && !safeLight(data)) return false;
    if (scale) for (const Ov &o : ovs) if (o.cb == cb && o.offset >= offset && o.offset + 4 <= offset + size && !safeScale((float *)(data + (o.offset - offset)), o.mult, o.set)) return false;
    if (offset == 0 && !safeCopy(c.last.data(), data, std::min<size_t>(size, c.last.size() * 4))) return false; // ce primeste jocul
    return true;
}
void onMap(device *, resource r, uint64_t, uint64_t, map_access a, void **data) {
    if (!tracking.load(std::memory_order_relaxed) || !data || !*data || a == map_access::read_only) return;
    std::lock_guard<std::mutex> l(mtx); if (bufToCb.count(r.handle)) mapped[r.handle] = (uint8_t *)*data;
}
void onUnmap(device *, resource r) {
    if (!tracking.load(std::memory_order_relaxed)) return;
    std::lock_guard<std::mutex> l(mtx); auto m = mapped.find(r.handle); if (m == mapped.end()) return;
    uint8_t *p = m->second; mapped.erase(m);
    auto it = bufToCb.find(r.handle); if (it == bufToCb.end()) return;
    if (!patch(it->second, p, 0, cbs[it->second].size, applying)) fail("unmap"); // marimea bufferului = marimea din shader (verificat la legare)
}
thread_local bool inUpdate = false;
bool onUpdate(device *dev, const void *data, resource r, uint64_t offset, uint64_t size) {
    if (inUpdate || !data || !tracking.load(std::memory_order_relaxed)) return false;
    std::unique_lock<std::mutex> l(mtx); auto it = bufToCb.find(r.handle); if (it == bufToCb.end()) return false;
    CB &c = cbs[it->second]; if (size == UINT64_MAX) size = c.size - std::min<uint64_t>(offset, c.size); if (size == 0 || offset + size > c.size) return false;
    std::vector<uint8_t> copy(size); if (!safeCopy(copy.data(), data, size)) { fail("update"); return false; }
    bool any = false; if (applying) for (const Ov &o : ovs) any |= o.cb == it->second && o.offset >= offset && o.offset + 4 <= offset + size;
    if (applying && lights.on && offset == 0 && size >= 0xE4 && c.size == 336 && c.name == "lighting_locals") any = true;
    if (!patch(it->second, copy.data(), offset, size, applying)) { fail("update"); return false; }
    if (!any) return false;
    l.unlock(); inUpdate = true; dev->update_buffer_region(copy.data(), r, offset, size); inUpdate = false; return true;
}

// ---------------- panoul ----------------
#ifdef CONSTA_DEV
int open = -1; std::string selVar; bool onlyUseful = true;
void panel(consta::App &a) {
    char b[160];
    std::vector<int> list; size_t total = 0;
    { std::lock_guard<std::mutex> l(mtx); for (int i = 0; i < (int)cbs.size(); i++) if (cbs[i].writes && (!onlyUseful || cbs[i].useful)) list.push_back(i); total = cbs.size();
      std::sort(list.begin(), list.end(), [](int x, int y) { return cbs[x].name < cbs[y].name; }); }
    snprintf(b, sizeof b, a.T("%d folosite acum, %d în total", "%d in use now, %d total"), (int)list.size(), (int)total); a.caption(a.T("VALORILE JOCULUI", "GAME VALUES"), b);
    if (!layer::localServer()) { a.note(ICON_SHIELD, a.T("Pornește serverul local de test (FXServer) pe acest PC. Valorile nu se pot schimba pe serverele altora.", "Start the local test server (FXServer) on this PC. Values can't be changed on other servers."), 0xFF3CBEFF); return; }
    if (!total) { a.note(ICON_SEARCH, a.T("Jocul nu a trimis încă nicio valoare cu nume. Intră în lume și așteaptă câteva secunde. Dacă rămâne gol, GTA a scos numele din shadere și trebuie altă metodă.", "The game hasn't sent any named values yet. Enter the world and wait a few seconds. If it stays empty, GTA stripped the names and another method is needed."), 0xFFFFAF64); return; }
    a.note(ICON_LIGHT, a.T("Deschide un grup, alege o valoare și mută glisorul: 100% e valoarea jocului, 0% o oprește. Schimbările se salvează și le poți copia ca să mi le trimiți.", "Open a group, pick a value and move the slider: 100% is the game's value, 0% turns it off. Changes are saved and you can copy them to send to me."), 0xFFFFAF64); a.gap(8);
    a.toggleRow("useful", ICON_SEARCH, a.T("Doar nume utile", "Useful names only"), a.T("ceață, cer, soare, lumini, nori, expunere…", "fog, sky, sun, lights, clouds, exposure…"), &onlyUseful);
    float bw = (a.innerW - 10 * a.S) / 2; ImVec2 p = ImGui::GetCursorScreenPos();
    if (a.button("tcopy", ICON_COPY, a.T("Copiază ce am schimbat", "Copy my changes"), bw)) {
        std::string t = "CONSTA tweaks\n"; { std::lock_guard<std::mutex> l(mtx); for (auto &s : saved) if (std::fabs(s.second - 1) > 0.001f) { char x[32]; snprintf(x, sizeof x, "=%.3f\n", s.second); t += s.first + x; } }
        if (a.clipboardSet) a.clipboardSet(t); a.toastMsg(a.T("Copiat", "Copied"), a.T("Trimite-mi textul pe chat", "Send me the text in chat"));
    }
    ImGui::SetCursorScreenPos({ p.x + bw + 10 * a.S, p.y });
    if (a.button("treset", ICON_RESET, a.T("Resetează tot", "Reset all"), bw)) { std::lock_guard<std::mutex> l(mtx); saved.clear(); rebuild(); save(); }
    a.gap(12);
    ImDrawList *d = ImGui::GetWindowDrawList(); float S = a.S;
    for (int i : list) {
        CB c; { std::lock_guard<std::mutex> l(mtx); c = cbs[i]; }
        ImGui::PushID(i); ImVec2 q = ImGui::GetCursorScreenPos(); bool click = ImGui::InvisibleButton("cb", { a.innerW, 40 * S }); bool hov = ImGui::IsItemHovered();
        d->AddRectFilled(q, { q.x + a.innerW, q.y + 40 * S }, IM_COL32(255, 255, 255, open == i ? 34 : hov ? 24 : 14), 12 * S);
        snprintf(b, sizeof b, "%s", c.name.c_str()); d->AddText(a.titleFont(), 13.5f * S, { q.x + 14 * S, q.y + 11 * S }, IM_COL32(245, 245, 247, 255), b);
        snprintf(b, sizeof b, "%d %s · %u B", (int)c.vars.size(), a.T("valori", "values"), c.size); ImVec2 m = a.font()->CalcTextSizeA(12 * S, FLT_MAX, 0, b); d->AddText(a.font(), 12 * S, { q.x + a.innerW - m.x - 14 * S, q.y + 12 * S }, IM_COL32(146, 149, 164, 255), b);
        if (click) { open = open == i ? -1 : i; selVar.clear(); }
        a.gap(6);
        if (open == i) {
            for (auto &v : c.vars) {
                if (onlyUseful && !usefulName(c.name) && !usefulName(v.name)) continue;
                ImGui::PushID(v.name.c_str()); ImVec2 r = ImGui::GetCursorScreenPos(); bool vc = ImGui::InvisibleButton("v", { a.innerW, 30 * S }); bool sel = selVar == v.name;
                if (vc) selVar = sel ? "" : v.name;
                d->AddRectFilled(r, { r.x + a.innerW, r.y + 30 * S }, IM_COL32(10, 132, 255, sel ? 50 : ImGui::IsItemHovered() ? 22 : 0), 8 * S);
                d->AddText(a.font(), 12.5f * S, { r.x + 14 * S, r.y + 7 * S }, IM_COL32(200, 202, 214, 255), v.name.c_str());
                std::string vals; for (uint32_t k = 0; k < 4 && v.offset / 4 + k < c.last.size() && k * 4 < v.size; k++) { char x[24]; snprintf(x, sizeof x, "%s%.3g", k ? "  " : "", c.last[v.offset / 4 + k]); vals += x; }
                if (v.size > 16) vals += a.T("  (matrice)", "  (matrix)");
                ImVec2 vm = a.font()->CalcTextSizeA(12 * S, FLT_MAX, 0, vals.c_str()); d->AddText(a.font(), 12 * S, { r.x + a.innerW - vm.x - 12 * S, r.y + 8 * S }, IM_COL32(146, 149, 164, 255), vals.c_str());
                if (sel && v.size <= 16) {
                    const char *axis[4] = { "x", "y", "z", "w" };
                    for (uint32_t k = 0; k < 4 && k * 4 < v.size; k++) {
                        std::string kk = key(c, v.name, (int)k); float mult; { std::lock_guard<std::mutex> l(mtx); auto it = saved.find(kk); mult = it == saved.end() ? 1.0f : it->second; }
                        snprintf(b, sizeof b, "%s.%s  (%.3g)", v.name.c_str(), axis[k], v.offset / 4 + k < c.last.size() ? c.last[v.offset / 4 + k] : 0.0f);
                        if (a.slider(kk.c_str(), b, &mult, 0, 3, 1, consta::App::F_Percent)) { std::lock_guard<std::mutex> l(mtx); saved[kk] = mult; rebuild(); save(); }
                    }
                    a.gap(6);
                }
                ImGui::PopID();
            }
            a.gap(10);
        }
        ImGui::PopID();
    }
}
#endif
} // namespace

void tweaks::registerEvents() {
    reshade::register_event<reshade::addon_event::init_pipeline>(onInit); reshade::register_event<reshade::addon_event::destroy_pipeline>(onDestroy);
    reshade::register_event<reshade::addon_event::bind_pipeline>(onBind); reshade::register_event<reshade::addon_event::push_descriptors>(onPush);
    reshade::register_event<reshade::addon_event::map_buffer_region>(onMap); reshade::register_event<reshade::addon_event::unmap_buffer_region>(onUnmap);
    reshade::register_event<reshade::addon_event::update_buffer_region>(onUpdate);
    reshade::register_event<reshade::addon_event::destroy_resource>(onDestroyResource);
}

void tweaks::attach(consta::App &app, const std::filesystem::path &folder) {
#ifdef CONSTA_DEV
    file = folder / L"consta-tweaks.txt"; { std::lock_guard<std::mutex> l(mtx); load(); rebuild(); } app.devValues = panel; // shaderele jocului exista deja: refacem lista
#else
    (void)app; (void)folder;
#endif
}

void tweaks::frame(consta::App &app) {
    const consta::Settings &s = app.set;
    float fog = s.on && s.fx[consta::FX_Fog] ? consta::fogLeft(s) : 1.0f, heat = s.on && s.fx[consta::FX_HeatHaze] ? 0.0f : 1.0f;
#ifdef CONSTA_DEV
    bool dev = s.on && layer::localServer(); // modificarile din „Valorile jocului” merg doar cu serverul local pornit
#else
    bool dev = false;
#endif
    bool sky = s.on && consta::skyChanged(s);
    float sr = 1, sg = 1, sb = 1;
    if (sky && s.skyTint >= 0) { unsigned c = consta::kSkyTints[s.skyTint]; float r = (c & 255) / 255.0f, g = ((c >> 8) & 255) / 255.0f, b = ((c >> 16) & 255) / 255.0f, mx = std::max(r, std::max(g, b)), k = s.skyTintStrength;
        sr = 1 + (r / mx - 1) * k; sg = 1 + (g / mx - 1) * k; sb = 1 + (b / mx - 1) * k; }
    float br = sky ? s.skyBright : 1;
    LightSet ls; ls.on = s.on && consta::lightsChanged(s);
    if (ls.on) { ls.bright = s.lampBright; ls.emergency = s.emergency; ls.scope = s.lampScope; ls.strength = s.lampTint >= 0 ? s.lampTintStrength : 0;
        if (s.lampTint >= 0) { unsigned c = consta::kLampTints[s.lampTint]; ls.tr = (c & 255) / 255.0f; ls.tg = ((c >> 8) & 255) / 255.0f; ls.tb = ((c >> 16) & 255) / 255.0f; } }
    float amb = s.on ? 1 + 2 * consta::shadowLiftAmount(s) : 1;
    bool need = !broken && (dev || fog != 1.0f || heat != 1.0f || sky || ls.on || amb != 1.0f || (s.on && (std::fabs(s.wetRoads - 1) > 0.001f || std::fabs(s.ao - 1) > 0.001f || s.adaptLock || s.fx[consta::FX_Puddles]))); // fara nicio reglare nu ne atingem deloc de buffere
#ifdef CONSTA_DEV
    need = need || (!broken && layer::localServer()); // panoul „Valorile jocului” arata valorile si fara modificari
#endif
    std::lock_guard<std::mutex> l(mtx);
    if (!need && tracking) { mapped.clear(); bufToCb.clear(); }
    tracking = need;
    bool ch = setRule(R_Fog, fog, 1, 1, 1) | setRule(R_Heat, heat, 1, 1, 1);
    for (int i = R_Sky0; i <= R_Sky4; i++) ch |= setRule(i, br * sr, br * sg, br * sb, 1);
    float g = sky ? s.sunGlow : 1, dsc = sky ? s.sunDisc : 1;
    ch |= setRule(R_Sun, g, g, g, 1) | setRule(R_Disc, dsc, dsc, dsc, 1) | setRule(R_Moon, sky ? s.moon : 1, 1, 1, 1) | setRule(R_Stars, sky ? s.stars : 1, 1, 1, 1);
    lights = ls;
    if (ambMult != amb) { ambMult = amb; ch = true; }
    auto setO = [&](int i, float m, bool on) { if (orules[i].m != m || orules[i].on != on) { orules[i].m = m; orules[i].on = on; ch = true; } };
    setO(O_Fog0, fog, fog != 1.0f); setO(O_Fog1, fog, fog != 1.0f);
    setO(O_Wet, s.on ? s.wetRoads : 1, s.on && std::fabs(s.wetRoads - 1) > 0.001f);
    setO(O_Ao, s.on ? s.ao : 1, s.on && std::fabs(s.ao - 1) > 0.001f);
    bool heatOff = s.on && s.fx[consta::FX_HeatHaze]; setO(O_Heat0, 0, heatOff); setO(O_Heat1, 0, heatOff);
    setO(O_Adapt, 0, s.on && s.adaptLock);
    setO(O_Puddle, 1, s.on && s.fx[consta::FX_Puddles]);
    if (ch || devActive != dev) { devActive = dev; rebuild(); }
    applying = !ovs.empty() || lights.on;
}
