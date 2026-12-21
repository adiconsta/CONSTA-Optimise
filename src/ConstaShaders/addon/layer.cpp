#include "layer.h"
#include "../core/menu.h"
#include "../core/fonts_icons.h"
#include <reshade.hpp>
#include <atomic>
#include <mutex>
#include <shared_mutex>
#include <unordered_map>
#ifdef CONSTA_DEV
#include <tlhelp32.h>
#endif

using namespace reshade::api;
using namespace consta;

namespace {
constexpr int kMax = 8192;
struct Entry { uint64_t hash = 0; int8_t cat = -1; std::atomic<uint32_t> draws{ 0 }; uint32_t last = 0; std::atomic<bool> hide{ false }; };
Entry entries[kMax]; std::atomic<int> count{ 1 }; // 0 = necunoscut
std::shared_mutex mtx; std::unordered_map<uint64_t, int> byPipeline, byHash; std::unordered_map<uint64_t, int> known;
std::atomic<bool> track{ false };

struct FxEntry { uint64_t hash; int cat; };
const FxEntry kMap[] = {
#include "fxmap.inc"
    { 0, -1 }
};

uint64_t signature(const shader_desc &s) {
    const uint8_t *p = (const uint8_t *)s.code; if (!p || s.code_size < 24) return 0;
    uint64_t h; if (!memcmp(p, "DXBC", 4)) { memcpy(&h, p + 4, 8); return h; } // DXBC are deja propria suma de control
    h = 1469598103934665603ull; for (size_t i = 0; i < s.code_size; i++) h = (h ^ p[i]) * 1099511628211ull; return h;
}

void onInit(device *dev, pipeline_layout, uint32_t n, const pipeline_subobject *sub, pipeline p) {
    if (dev->get_api() != device_api::d3d11) return;
    for (uint32_t i = 0; i < n; i++) if (sub[i].type == pipeline_subobject_type::pixel_shader && sub[i].data) {
        uint64_t h = signature(*(const shader_desc *)sub[i].data); if (!h) return;
        std::unique_lock<std::shared_mutex> l(mtx); int idx; auto it = byHash.find(h);
        if (it != byHash.end()) idx = it->second;
        else { idx = count.load(); if (idx >= kMax) return; entries[idx].hash = h; auto k = known.find(h); entries[idx].cat = k == known.end() ? -1 : (int8_t)k->second; byHash[h] = idx; count = idx + 1; }
        byPipeline[p.handle] = idx; return;
    }
}
void onDestroy(device *, pipeline p) { std::unique_lock<std::shared_mutex> l(mtx); byPipeline.erase(p.handle); }

struct Slot { command_list *c = nullptr; int idx = 0; }; thread_local Slot slots[4]; thread_local int nextSlot = 0;
Slot *slot(command_list *c, bool make) { for (Slot &s : slots) if (s.c == c) return &s; if (!make) return nullptr; Slot *s = &slots[nextSlot++ & 3]; *s = { c, 0 }; return s; }

void onBind(command_list *c, pipeline_stage st, pipeline p) {
    if (!track.load(std::memory_order_relaxed) || !(uint32_t(st) & uint32_t(pipeline_stage::pixel_shader))) return;
    int idx = 0; if (p.handle) { std::shared_lock<std::shared_mutex> l(mtx); auto it = byPipeline.find(p.handle); if (it != byPipeline.end()) idx = it->second; }
    slot(c, true)->idx = idx;
}
bool skip(command_list *c) {
    if (!track.load(std::memory_order_relaxed)) return false;
    Slot *s = slot(c, false); if (!s || !s->idx) return false;
    Entry &e = entries[s->idx];
#ifdef CONSTA_DEV
    e.draws.fetch_add(1, std::memory_order_relaxed);
#endif
    return e.hide.load(std::memory_order_relaxed);
}
bool onDraw(command_list *c, uint32_t, uint32_t, uint32_t, uint32_t) { return skip(c); }
bool onDrawIndexed(command_list *c, uint32_t, uint32_t, uint32_t, int32_t, uint32_t) { return skip(c); }
bool onIndirect(command_list *c, indirect_command t, resource, uint64_t, uint32_t, uint32_t) { return t != indirect_command::dispatch && skip(c); }
void onReset(command_list *c) { if (Slot *s = slot(c, false)) s->idx = 0; }

#ifdef CONSTA_DEV
// ---------------- cautarea efectelor: doar in versiunea de dezvoltare si doar cu serverul local pornit ----------------
std::filesystem::path mapFile; std::vector<int> cand; int half = 0; bool hunting = false; bool mapLoaded = false;

bool localServerImpl() { // FXServer trebuie sa ruleze pe acest PC; pe serverele altora cautarea nu porneste
    static ULONGLONG next = 0; static bool ok = false; ULONGLONG now = GetTickCount64(); if (now < next) return ok; next = now + 2000; ok = false;
    HANDLE h = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0); if (h == INVALID_HANDLE_VALUE) return false;
    PROCESSENTRY32W pe = { sizeof pe }; for (BOOL b = Process32FirstW(h, &pe); b; b = Process32NextW(h, &pe)) if (!_wcsicmp(pe.szExeFile, L"FXServer.exe")) { ok = true; break; }
    CloseHandle(h); return ok;
}
bool localServer() { return localServerImpl(); }
void loadMap() { // serverul local poate porni si dupa joc: citim ce s-a gasit deja inainte sa salvam ceva nou
    if (mapLoaded) return; mapLoaded = true;
    std::ifstream f(mapFile); std::string cat, hex; std::unique_lock<std::shared_mutex> l(mtx);
    while (f >> cat >> hex) for (int i = 0; i < FX_COUNT; i++) if (cat == kFxKeys[i]) { uint64_t h = std::strtoull(hex.c_str(), nullptr, 16); known[h] = i; auto it = byHash.find(h); if (it != byHash.end()) entries[it->second].cat = (int8_t)i; }
}
void saveMap() { std::ofstream f(mapFile, std::ios::trunc); std::shared_lock<std::shared_mutex> l(mtx); for (auto &k : known) { char b[64]; snprintf(b, sizeof b, "%s %016llx\n", kFxKeys[k.second], (unsigned long long)k.first); f << b; } }
void start() { cand.clear(); int n = count; for (int i = 1; i < n; i++) if (entries[i].last && entries[i].cat < 0) cand.push_back(i); half = (int)(cand.size() + 1) / 2; hunting = !cand.empty(); }

void panel(App &a) {
    a.caption(a.T("CĂUTARE EFECTE", "EFFECT FINDER"), a.T("Doar pentru dezvoltare", "Development only"));
    if (!localServer()) { hunting = false; a.note(ICON_SHIELD, a.T("Pornește serverul local de test (FXServer) pe acest PC. Căutarea nu merge pe serverele altora.", "Start the local test server (FXServer) on this PC. The finder does not run on other servers."), 0xFF3CBEFF); return; }
    loadMap(); char b[256];
    if (!hunting) {
        a.note(ICON_SEARCH, a.T("Uită-te la efectul pe care îl cauți (nori, ploaie, fum), apoi pornește. La fiecare pas ascund jumătate din ce se desenează, iar tu spui dacă a dispărut.", "Look at the effect you want, then start. Each step hides half of what is drawn; say whether it disappeared."), 0xFFFFAF64); a.gap(10);
        if (a.button("hs", ICON_SEARCH, a.T("Începe căutarea", "Start"), a.innerW, true)) start();
    } else if (cand.size() > 1) {
        int steps = 0; for (size_t n = cand.size(); n > 1; n = (n + 1) / 2) steps++;
        snprintf(b, sizeof b, a.T("A dispărut efectul de pe ecran? Au rămas %d posibilități, cam %d pași.", "Did the effect disappear? %d candidates left, about %d steps."), (int)cand.size(), steps); a.note(ICON_EYE, b, 0xFFFFAF64); a.gap(10);
        if (a.button("hy", ICON_CHECK, a.T("Da, a dispărut", "Yes, it is gone"), a.innerW, true)) { cand.resize(half); half = (int)(cand.size() + 1) / 2; } a.gap(8);
        if (a.button("hn", ICON_CLOSE, a.T("Nu, se vede încă", "No, still visible"), a.innerW)) { cand.erase(cand.begin(), cand.begin() + half); half = (int)(cand.size() + 1) / 2; } a.gap(8);
        if (a.button("hc", ICON_RESET, a.T("Renunță", "Cancel"), a.innerW)) hunting = false;
    } else {
        Entry &e = entries[cand[0]]; snprintf(b, sizeof b, a.T("Găsit: %016llx. Ce este?", "Found: %016llx. What is it?"), (unsigned long long)e.hash); a.note(ICON_CHECK, b, 0xFF58D130); a.gap(10);
        static const char *ro[FX_COUNT] = { "Nori", "Ploaie / zăpadă", "Fum", "Fulgere", "Sânge", "Ceață", "Raze de lumină", "Bălți", "Aer tremurat", "Halouri", "Strălucirea luminilor", "Conuri de lumină" };
        static const char *en[FX_COUNT] = { "Clouds", "Rain / snow", "Smoke", "Lightning", "Blood", "Fog", "Light rays", "Puddles", "Heat haze", "Halos", "Light glow", "Light cones" };
        static const char *ic[FX_COUNT] = { ICON_CLOUD, ICON_RAIN, ICON_WIND, ICON_BOLT, ICON_BLOOD, ICON_SMOKE, ICON_RAYS, ICON_PUDDLE, ICON_HEAT, ICON_HALO, ICON_GLOW, ICON_RAYS };
        for (int i = 0; i < FX_COUNT; i++) { if (a.button(kFxKeys[i], ic[i], a.T(ro[i], en[i]), a.innerW)) { { std::unique_lock<std::shared_mutex> l(mtx); known[e.hash] = i; e.cat = (int8_t)i; } saveMap(); hunting = false; } a.gap(8); }
        if (a.button("hx", ICON_CLOSE, a.T("Altceva, ignoră", "Something else, ignore"), a.innerW)) hunting = false;
    }
}
#endif
} // namespace

#ifdef CONSTA_DEV
bool layer::localServer() { return localServerImpl(); }
#else
bool layer::localServer() { return false; }
#endif

void layer::registerEvents() {
    for (const FxEntry &e : kMap) if (e.hash) known[e.hash] = e.cat;
    reshade::register_event<reshade::addon_event::init_pipeline>(onInit); reshade::register_event<reshade::addon_event::destroy_pipeline>(onDestroy);
#ifndef CONSTA_DEV
    if (known.empty()) return; // nimic de oprit: nu ne legam deloc de desenare, deci costul e zero
#endif
    reshade::register_event<reshade::addon_event::bind_pipeline>(onBind); reshade::register_event<reshade::addon_event::draw>(onDraw); reshade::register_event<reshade::addon_event::draw_indexed>(onDrawIndexed);
    reshade::register_event<reshade::addon_event::draw_or_dispatch_indirect>(onIndirect); reshade::register_event<reshade::addon_event::reset_command_list>(onReset);
}

void layer::attach(App &app, const std::filesystem::path &folder) {
#ifdef CONSTA_DEV
    mapFile = folder / L"consta-fxmap.txt"; if (localServer()) loadMap(); app.devPanel = panel;
#else
    (void)folder;
#endif
    (void)app;
}

void layer::frame(App &app) {
    bool want = false; for (auto &f : app.fx) f.available = false;
    { std::shared_lock<std::shared_mutex> l(mtx); for (auto &k : known) if (k.second >= 0 && k.second < FX_COUNT) app.fx[k.second].available = true; }
    for (int i = 0; i < FX_COUNT; i++) want |= app.set.on && app.set.fx[i] && app.fx[i].available;
    int n = count;
#ifdef CONSTA_DEV
    bool menu = app.menuOpen() && app.tab == 2; if (!menu) hunting = false; want |= menu;
    for (int i = 1; i < n; i++) entries[i].last = entries[i].draws.exchange(0, std::memory_order_relaxed);
#endif
    if (want || track) for (int i = 1; i < n; i++) { int c = entries[i].cat; entries[i].hide.store(c >= 0 && app.set.on && app.set.fx[c], std::memory_order_relaxed); }
#ifdef CONSTA_DEV
    if (hunting) for (int i = 0; i < (cand.size() > 1 ? half : 1) && i < (int)cand.size(); i++) entries[cand[i]].hide.store(true, std::memory_order_relaxed);
#endif
    track = want;
}
