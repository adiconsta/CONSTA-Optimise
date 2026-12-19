#include "menu.h"
#include "fonts.h"
#include <imgui.h>
#include <backends/imgui_impl_dx11.h>
#include <cstdarg>

namespace consta {

// ---------------- culorile CONSTA (aceleasi ca in aplicatie) ----------------
static ImU32 rgba(int r, int g, int b, float a) { return IM_COL32(r, g, b, (int)(std::clamp(a, 0.0f, 1.0f) * 255.0f + 0.5f)); }
static ImU32 white(float a) { return rgba(255, 255, 255, a); }
static ImU32 blue(float a = 1) { return rgba(10, 132, 255, a); }
static ImU32 indigo(float a = 1) { return rgba(94, 92, 230, a); }
static const ImU32 TXT = IM_COL32(245, 245, 247, 255), TXT2 = IM_COL32(190, 192, 203, 255), TXT3 = IM_COL32(146, 149, 164, 255);
static const ImU32 OK_C = IM_COL32(48, 209, 88, 255), WARN_C = IM_COL32(255, 190, 60, 255);
static ImU32 mix(ImU32 a, ImU32 b, float t) {
    ImVec4 x = ImGui::ColorConvertU32ToFloat4(a), y = ImGui::ColorConvertU32ToFloat4(b);
    return ImGui::ColorConvertFloat4ToU32(ImVec4(x.x + (y.x - x.x) * t, x.y + (y.y - x.y) * t, x.z + (y.z - x.z) * t, x.w + (y.w - x.w) * t));
}
static ImVec2 operator+(ImVec2 a, ImVec2 b) { return { a.x + b.x, a.y + b.y }; }

static void text(ImDrawList *d, ImFont *f, float size, ImVec2 p, ImU32 c, const char *t) { d->AddText(f, size, ImVec2(std::floor(p.x), std::floor(p.y)), c, t); }
static ImVec2 measure(ImFont *f, float size, const char *t) { return f->CalcTextSizeA(size, FLT_MAX, 0, t); }
static void textC(ImDrawList *d, ImFont *f, float size, ImVec2 c, ImU32 col, const char *t) { ImVec2 m = measure(f, size, t); text(d, f, size, { c.x - m.x / 2, c.y - m.y / 2 }, col, t); }
static void gradientH(ImDrawList *d, ImVec2 a, ImVec2 b, ImU32 l, ImU32 r, float round) { // dreptunghi rotunjit cu degrade orizontal
    int v0 = d->VtxBuffer.Size; d->AddRectFilled(a, b, IM_COL32_WHITE, round); ImDrawVert *v = d->VtxBuffer.Data;
    ImVec4 L = ImGui::ColorConvertU32ToFloat4(l), R = ImGui::ColorConvertU32ToFloat4(r);
    for (int i = v0; i < d->VtxBuffer.Size; i++) {
        float t = std::clamp((v[i].pos.x - a.x) / std::max(1.0f, b.x - a.x), 0.0f, 1.0f); float al = (float)(v[i].col >> IM_COL32_A_SHIFT) / 255.0f;
        v[i].col = ImGui::ColorConvertFloat4ToU32(ImVec4(L.x + (R.x - L.x) * t, L.y + (R.y - L.y) * t, L.z + (R.z - L.z) * t, (L.w + (R.w - L.w) * t) * al));
    }
}

// ---------------- pornire ----------------
bool App::init(ID3D11Device *device, const std::filesystem::path &settingsFile) {
    shutdown(); file = settingsFile; load(set, file);
    if (!render.init(device)) return false;
    IMGUI_CHECKVERSION(); ig = ImGui::CreateContext(); ImGui::SetCurrentContext(ig);
    ImGuiIO &io = ImGui::GetIO(); io.IniFilename = nullptr; io.LogFilename = nullptr; io.ConfigFlags |= ImGuiConfigFlags_NoMouseCursorChange;
    ImFontConfig c; c.FontDataOwnedByAtlas = false;
    auto add = [&](const unsigned char *d, unsigned n) { return io.Fonts->AddFontFromMemoryTTF(const_cast<unsigned char *>(d), (int)n, 16.0f, &c); };
    fText = add(font_text, font_text_size); fTitle = add(font_title, font_title_size); fIcon = add(font_icons, font_icons_size);
    ImGuiStyle &st = ImGui::GetStyle(); st.WindowPadding = st.FramePadding = st.ItemSpacing = { 0, 0 }; st.WindowBorderSize = st.ChildBorderSize = 0; st.ScrollbarSize = 6; st.ScrollbarRounding = 3;
    st.Colors[ImGuiCol_ScrollbarBg] = { 0, 0, 0, 0 }; st.Colors[ImGuiCol_ScrollbarGrab] = { 1, 1, 1, 0.20f }; st.Colors[ImGuiCol_ScrollbarGrabHovered] = { 1, 1, 1, 0.34f }; st.Colors[ImGuiCol_ScrollbarGrabActive] = { 1, 1, 1, 0.45f };
    st.Colors[ImGuiCol_ChildBg] = st.Colors[ImGuiCol_WindowBg] = { 0, 0, 0, 0 };
    if (!ImGui_ImplDX11_Init(device, render.context())) { render.error = "interfata nu a pornit"; return false; }
    return true;
}

void App::shutdown() {
    if (saveIn >= 0 && !file.empty()) { save(set, file); saveIn = -1; }
    if (ig) { ImGui::SetCurrentContext(ig); if (ImGui::GetIO().BackendRendererUserData) ImGui_ImplDX11_Shutdown(); ImGui::DestroyContext(ig); ig = nullptr; }
    render.shutdown(); shownInit = false;
}

// ---------------- taste ----------------
static bool mods(const KeyBind &k, const bool *d) { return k.ctrl == d[0x11] && k.shift == d[0x10] && k.alt == d[0x12]; }
bool App::hit(const KeyBind &k) const { return k.vk && in.pressed[k.vk & 255] && mods(k, in.down); }
bool App::held(const KeyBind &k) const { return k.vk && in.down[k.vk & 255] && mods(k, in.down); }

std::string App::keyName(const KeyBind &k) const {
    if (!k.vk) return T("Nesetată", "Not set");
    std::string r; if (k.ctrl) r += "Ctrl + "; if (k.shift) r += "Shift + "; if (k.alt) r += "Alt + ";
    int v = k.vk;
    if (v >= 0x70 && v <= 0x87) return r + "F" + std::to_string(v - 0x6F);
    if ((v >= '0' && v <= '9') || (v >= 'A' && v <= 'Z')) return r + (char)v;
    if (v >= 0x60 && v <= 0x69) return r + "Num " + std::to_string(v - 0x60);
    switch (v) {
    case 4: return r + "Mouse 3"; case 5: return r + "Mouse 4"; case 6: return r + "Mouse 5"; case 0x08: return r + "Backspace"; case 0x09: return r + "Tab"; case 0x0D: return r + "Enter"; case 0x13: return r + "Pause";
    case 0x14: return r + "Caps Lock"; case 0x20: return r + "Space"; case 0x21: return r + "Page Up"; case 0x22: return r + "Page Down"; case 0x23: return r + "End"; case 0x24: return r + "Home";
    case 0x25: return r + "Left"; case 0x26: return r + "Up"; case 0x27: return r + "Right"; case 0x28: return r + "Down"; case 0x2C: return r + "Print Screen"; case 0x2D: return r + "Insert"; case 0x2E: return r + "Delete";
    case 0x6A: return r + "Num *"; case 0x6B: return r + "Num +"; case 0x6D: return r + "Num -"; case 0x6E: return r + "Num ."; case 0x6F: return r + "Num /"; case 0x91: return r + "Scroll Lock"; case 0xC0: return r + "`";
    }
    return r + T("Tasta ", "Key ") + std::to_string(v);
}

void App::toast(const std::string &t, const std::string &sub) { toastText = t; toastSub = sub; toastT = 1.8f; }
void App::selectLook(int i) {
    if (!lookValid(set, i)) return;
    set.state.look = i; if (set.state.intensity < 0.05f) set.state.intensity = 1; set.on = true; dirty();
}

// ---------------- piese ----------------
float App::anim(const void *id, float target, float speed) {
    ImGuiStorage *st = ImGui::GetStateStorage(); ImGuiID k = ImGui::GetID(id); float *v = st->GetFloatRef(k, target);
    *v += (target - *v) * (1.0f - std::exp(-speed * in.dt)); if (std::fabs(target - *v) < 0.002f) *v = target;
    return *v;
}
void App::gap(float px) { ImGui::Dummy({ 1, px * S }); }

static void glassCard(ImDrawList *d, ImVec2 a, ImVec2 b, float r, float fill, float rim) {
    d->AddRectFilled(a, b, white(fill), r);
    d->AddRect(a, b, white(rim), r, 0, 1.0f);
}

void App::caption(const char *t, const char *right) {
    ImVec2 p = ImGui::GetCursorScreenPos(); ImDrawList *d = ImGui::GetWindowDrawList();
    text(d, fTitle, 15 * S, p + ImVec2(2 * S, 0), TXT, t);
    if (right) { ImVec2 m = measure(fText, 13 * S, right); text(d, fText, 13 * S, p + ImVec2(innerW - m.x - 2 * S, 2 * S), TXT2, right); }
    ImGui::Dummy({ innerW, 27 * S });
}

void App::note(const char *icon, const char *t, unsigned color) {
    ImVec2 p = ImGui::GetCursorScreenPos(); ImDrawList *d = ImGui::GetWindowDrawList(); float wrap = innerW - 52 * S;
    ImVec2 m = fText->CalcTextSizeA(13 * S, FLT_MAX, wrap, t); float h = m.y + 24 * S;
    d->AddRectFilled(p, p + ImVec2(innerW, h), white(0.05f), 14 * S);
    text(d, fIcon, 17 * S, p + ImVec2(14 * S, 11 * S), color, icon);
    d->AddText(fText, 13 * S, p + ImVec2(40 * S, 12 * S), TXT2, t, nullptr, wrap);
    ImGui::Dummy({ innerW, h });
}

bool App::button(const char *id, const char *icon, const char *label, float w, bool primary, bool enabled) {
    float h = 40 * S; ImVec2 p = ImGui::GetCursorScreenPos(); ImDrawList *d = ImGui::GetWindowDrawList();
    bool r = ImGui::InvisibleButton(id, { w, h }) && enabled; bool hov = ImGui::IsItemHovered() && enabled, act = ImGui::IsItemActive() && enabled;
    float a = anim(id, hov ? 1.0f : 0.0f), k = enabled ? 1.0f : 0.4f; if (act) { p.y += S; }
    if (primary) gradientH(d, p, p + ImVec2(w, h), mix(blue(k), rgba(30, 146, 255, k), a), mix(indigo(k), rgba(108, 106, 240, k), a), 12 * S);
    else glassCard(d, p, p + ImVec2(w, h), 12 * S, (0.08f + 0.07f * a) * k, 0.10f * k);
    ImVec2 m = measure(fText, 14 * S, label); float iw = icon ? 17 * S : 0, g = icon && *label ? 8 * S : 0, x = p.x + (w - m.x - iw - g) / 2;
    ImU32 c = enabled ? TXT : TXT3;
    if (icon) text(d, fIcon, 17 * S, { x, p.y + (h - 17 * S) / 2 }, c, icon);
    text(d, fText, 14 * S, { x + iw + g, p.y + (h - m.y) / 2 }, c, label);
    return r;
}

static void drawSwitch(ImDrawList *d, ImVec2 p, float S, float t, float k) {
    ImVec2 q = p + ImVec2(44 * S, 26 * S); float r = 13 * S;
    d->AddRectFilled(p, q, white(0.16f * k), r);
    if (t > 0.01f) gradientH(d, p, q, blue(t * k), indigo(t * k), r);
    float cx = p.x + r + t * 18 * S; d->AddCircleFilled({ cx, p.y + r + S }, 10.5f * S, rgba(0, 0, 0, 0.18f * k), 24); d->AddCircleFilled({ cx, p.y + r }, 10 * S, white(k), 24);
}

bool App::toggleRow(const char *id, const char *icon, const char *label, const char *sub, bool *v, bool enabled, const char *pill) {
    float h = (sub ? 60 : 50) * S; ImVec2 p = ImGui::GetCursorScreenPos(); ImDrawList *d = ImGui::GetWindowDrawList();
    bool r = ImGui::InvisibleButton(id, { innerW, h }) && enabled; if (r) { *v = !*v; dirty(); }
    float ho = anim(id, ImGui::IsItemHovered() && enabled ? 1.0f : 0.0f), t; { ImGui::PushID(id); t = anim("t", *v && enabled ? 1.0f : 0.0f, 14); ImGui::PopID(); }
    glassCard(d, p, p + ImVec2(innerW, h), 14 * S, 0.055f + 0.04f * ho + 0.03f * t, 0.07f + 0.08f * t);
    float k = enabled ? 1.0f : 0.5f;
    text(d, fIcon, 19 * S, p + ImVec2(16 * S, (h - 19 * S) / 2), mix(enabled ? TXT2 : TXT3, IM_COL32(100, 175, 255, 255), t), icon);
    text(d, fText, 14.5f * S, p + ImVec2(48 * S, sub ? 11 * S : (h - 18 * S) / 2), enabled ? TXT : TXT2, label);
    if (sub) text(d, fText, 12.5f * S, p + ImVec2(48 * S, 32 * S), TXT3, sub);
    if (pill) { ImVec2 m = measure(fText, 12 * S, pill); ImVec2 a = p + ImVec2(innerW - m.x - 34 * S, (h - 24 * S) / 2); d->AddRectFilled(a, a + ImVec2(m.x + 20 * S, 24 * S), white(0.09f), 12 * S); text(d, fText, 12 * S, a + ImVec2(10 * S, (24 * S - m.y) / 2), TXT2, pill); }
    else drawSwitch(d, p + ImVec2(innerW - 58 * S, (h - 26 * S) / 2), S, t, k);
    gap(8);
    return r;
}

bool App::slider(const char *id, const char *label, float *v, float lo, float hi, float def, bool percent) {
    float h = 46 * S; ImVec2 p = ImGui::GetCursorScreenPos(); ImDrawList *d = ImGui::GetWindowDrawList();
    ImGui::InvisibleButton(id, { innerW, h }); bool act = ImGui::IsItemActive(), hov = ImGui::IsItemHovered(); bool ch = false;
    float x0 = p.x + 12 * S, x1 = p.x + innerW - 12 * S, ty = p.y + 33 * S;
    if (hov && ImGui::IsMouseDoubleClicked(0)) { *v = def; ch = true; ImGui::ResetMouseDragDelta(); anim("dbl", 0); dirty(); }
    else if (act && !ImGui::IsMouseDoubleClicked(0) && (ImGui::GetIO().MouseDelta.x != 0 || ImGui::IsItemActivated())) {
        float n;
        if (in.down[0x10]) n = *v + ImGui::GetIO().MouseDelta.x / (x1 - x0) * (hi - lo) * 0.2f; // Shift = reglaj fin
        else n = lo + (hi - lo) * (in.mx - x0) / (x1 - x0);
        n = std::clamp(n, lo, hi); if (!in.down[0x10] && std::fabs(n - def) < (hi - lo) * 0.012f) n = def; // se prinde usor de valoarea initiala
        if (n != *v) { *v = n; ch = true; dirty(); }
    } else if (hov && in.down[0x11] && in.wheel != 0) { *v = std::clamp(*v + in.wheel * (hi - lo) * 0.01f, lo, hi); ch = true; dirty(); }
    float a = anim(id, act ? 1.0f : hov ? 0.5f : 0.0f), t = (*v - lo) / (hi - lo), o = lo < 0 ? (0 - lo) / (hi - lo) : 0, x = x0 + (x1 - x0) * t, xo = x0 + (x1 - x0) * o;
    bool changed = std::fabs(*v - def) > 0.004f;
    text(d, fText, 14 * S, p + ImVec2(12 * S, 5 * S), changed || percent ? TXT : TXT2, label);
    char b[16]; int n = (int)std::lround(*v * 100); if (percent) snprintf(b, sizeof b, "%d%%", n); else snprintf(b, sizeof b, n > 0 && lo < 0 ? "+%d" : "%d", n);
    ImVec2 m = measure(fText, 13.5f * S, b); text(d, fText, 13.5f * S, { x1 - m.x, p.y + 5 * S }, changed || percent ? TXT : TXT3, b);
    float th = (2.0f + a * 0.8f) * S;
    d->AddRectFilled({ x0, ty - th }, { x1, ty + th }, white(0.14f), th);
    if (std::fabs(x - xo) > 1) gradientH(d, { std::min(x, xo), ty - th }, { std::max(x, xo), ty + th }, blue(), indigo(), th);
    if (lo < 0) d->AddRectFilled({ xo - 0.75f * S, ty - 5 * S }, { xo + 0.75f * S, ty + 5 * S }, white(0.35f), 1);
    d->AddCircleFilled({ x, ty }, (11 + 4 * a) * S, blue(0.22f * a), 32);
    d->AddCircleFilled({ x, ty + S }, (7.5f + a) * S, rgba(0, 0, 0, 0.3f), 28); d->AddCircleFilled({ x, ty }, (7.5f + a) * S, IM_COL32_WHITE, 28);
    return ch;
}

int App::segmented(const char *id, const char *const *items, const char *const *icons, int n, int cur, float h) {
    ImVec2 p = ImGui::GetCursorScreenPos(); ImDrawList *d = ImGui::GetWindowDrawList(); float w = innerW / n; int r = cur; h *= S;
    d->AddRectFilled(p, p + ImVec2(innerW, h), rgba(0, 0, 0, 0.24f), 14 * S);
    float pos = anim(id, (float)cur, 18); ImVec2 a = p + ImVec2(pos * w + 4 * S, 4 * S);
    d->AddRectFilled(a, a + ImVec2(w - 8 * S, h - 8 * S), white(0.15f), 11 * S); d->AddRect(a, a + ImVec2(w - 8 * S, h - 8 * S), white(0.12f), 11 * S);
    ImGui::PushID(id);
    for (int i = 0; i < n; i++) {
        ImGui::SetCursorScreenPos(p + ImVec2(i * w, 0)); ImGui::PushID(i);
        if (ImGui::InvisibleButton("s", { w, h })) r = i;
        float hov = anim("h", ImGui::IsItemHovered() || i == cur ? 1.0f : 0.0f); ImGui::PopID();
        ImU32 c = mix(TXT2, TXT, hov); ImVec2 c0 = p + ImVec2((i + 0.5f) * w, h / 2);
        if (icons) { textC(d, fIcon, 18 * S, c0 + ImVec2(0, -10 * S), i == cur ? IM_COL32(100, 175, 255, 255) : c, icons[i]); textC(d, fText, 12.5f * S, c0 + ImVec2(0, 12 * S), c, items[i]); }
        else textC(d, fText, 13.5f * S, c0, c, items[i]);
    }
    ImGui::PopID(); ImGui::SetCursorScreenPos(p); ImGui::Dummy({ innerW, h });
    return r;
}

void App::keyRow(int b, const char *label, const char *sub) {
    ImGui::PushID(b); float h = 60 * S; ImVec2 p = ImGui::GetCursorScreenPos(); ImDrawList *d = ImGui::GetWindowDrawList();
    glassCard(d, p, p + ImVec2(innerW, h), 14 * S, 0.055f, 0.07f);
    text(d, fText, 14.5f * S, p + ImVec2(16 * S, 11 * S), TXT, label); text(d, fText, 12.5f * S, p + ImVec2(16 * S, 32 * S), TXT3, sub);
    std::string k = capture == b ? T("Apasă o tastă…", "Press a key…") : keyName(set.binds[b]);
    ImVec2 m = measure(fText, 13.5f * S, k.c_str()); float w = std::max(m.x + 26 * S, 64 * S); ImVec2 a = p + ImVec2(innerW - w - 12 * S, 13 * S);
    ImGui::SetCursorScreenPos(a); if (ImGui::InvisibleButton("k", { w, 34 * S })) capture = capture == b ? -1 : b;
    float hov = anim("k", ImGui::IsItemHovered() ? 1.0f : 0.0f);
    if (capture == b) d->AddRectFilled(a, a + ImVec2(w, 34 * S), blue(0.35f + 0.25f * std::sin(time * 6)), 10 * S);
    else { d->AddRectFilled(a, a + ImVec2(w, 34 * S), white(0.10f + 0.07f * hov), 10 * S); d->AddRect(a, a + ImVec2(w, 34 * S), white(0.14f), 10 * S); }
    textC(d, fText, 13.5f * S, a + ImVec2(w / 2, 17 * S), set.binds[b].vk || capture == b ? TXT : TXT2, k.c_str());
    ImGui::SetCursorScreenPos(p); ImGui::Dummy({ innerW, h }); gap(8); ImGui::PopID();
}

void App::logo(float x, float y, float z) { // C-ul cu fulger din iconita aplicatiei
    ImDrawList *d = ImGui::GetWindowDrawList(); ImVec2 c = { x + z / 2, y + z / 2 };
    d->AddRectFilled({ x, y }, { x + z, y + z }, rgba(14, 18, 34, 0.9f), z * 0.26f); d->AddRect({ x, y }, { x + z, y + z }, white(0.22f), z * 0.26f);
    d->PathArcTo(c, z * 0.265f, 0.72f, 6.2832f - 0.72f, 32); d->PathStroke(IM_COL32(240, 241, 246, 255), 0, z * 0.105f);
    auto P = [&](float u, float v) { return ImVec2(x + u * z, y + v * z); };
    d->AddTriangleFilled(P(0.58f, 0.24f), P(0.395f, 0.532f), P(0.545f, 0.532f), blue()); d->AddTriangleFilled(P(0.58f, 0.24f), P(0.50f, 0.532f), P(0.545f, 0.462f), blue());
    d->AddTriangleFilled(P(0.47f, 0.757f), P(0.665f, 0.462f), P(0.515f, 0.462f), blue());
}

// ---------------- pagini ----------------
void App::header() {
    ImVec2 p = ImGui::GetCursorScreenPos(); ImDrawList *d = ImGui::GetWindowDrawList();
    logo(p.x, p.y, 42 * S);
    text(d, fTitle, 20 * S, p + ImVec2(54 * S, 1 * S), TXT, "CONSTA Shaders");
    text(d, fText, 12.5f * S, p + ImVec2(54 * S, 25 * S), set.on ? IM_COL32(110, 222, 140, 255) : TXT3, set.on ? T("Pornit", "On") : T("Oprit: jocul arată ca la început", "Off: the game looks untouched"));
    ImGui::SetCursorScreenPos(p + ImVec2(innerW - 46 * S, 6 * S)); if (ImGui::InvisibleButton("pw", { 46 * S, 30 * S })) { set.on = !set.on; dirty(); }
    drawSwitch(d, p + ImVec2(innerW - 45 * S, 8 * S), S, anim("pw", set.on ? 1.0f : 0.0f, 14), 1);
    ImGui::SetCursorScreenPos(p); ImGui::Dummy({ innerW, 58 * S });
}

void App::lookCard(int i, float x, float y, float w, float h) {
    ImGui::PushID(i); ImDrawList *d = ImGui::GetWindowDrawList(); bool slot = i >= kLookCount, used = lookValid(set, i), sel = set.state.look == i && used; int s = i - kLookCount;
    ImGui::SetCursorScreenPos({ x, y }); bool click = ImGui::InvisibleButton("c", { w, h }), hov = ImGui::IsItemHovered();
    float a = anim("h", hov ? 1.0f : 0.0f), q = anim("s", sel ? 1.0f : 0.0f, 14), th = h - 32 * S; ImVec2 A = { x, y }, B = { x + w, y + h };
    d->AddRectFilled(A, B, white(0.055f + 0.05f * a + 0.05f * q), 14 * S);
    if (used) {
        int col = i % Renderer::kThumbCols, row = i / Renderer::kThumbCols; float z = 0.035f * a; // zoom usor la hover
        float cw = 1.0f / Renderer::kThumbCols, ch = 1.0f / Renderer::kThumbRows, e = 1.0f / (Renderer::kThumbW * Renderer::kThumbCols);
        d->AddImageRounded((ImTextureID)render.thumbView(), A, { x + w, y + th }, { (col + z) * cw + e, (row + z) * ch + e }, { (col + 1 - z) * cw - e, (row + 1 - z) * ch - e }, IM_COL32_WHITE, 14 * S, ImDrawFlags_RoundCornersTop);
    } else textC(d, fIcon, 22 * S, { x + w / 2, y + th / 2 + 4 * S }, TXT3, ICON_BOOK);
    char nm[48]; if (slot) snprintf(nm, sizeof nm, T("Al meu %d", "Mine %d"), s + 1); else snprintf(nm, sizeof nm, "%s", kLooks[i].name);
    text(d, fText, 13.5f * S, { x + 12 * S, y + th + 7.5f * S }, sel || hov ? TXT : TXT2, nm);
    if (q > 0.01f) { // conturul de selectie, cu degradeul CONSTA
        int v0 = d->VtxBuffer.Size; d->AddRect(A, B, IM_COL32_WHITE, 14 * S, 0, 2.2f * S); ImDrawVert *v = d->VtxBuffer.Data;
        for (int k = v0; k < d->VtxBuffer.Size; k++) { float t = std::clamp((v[k].pos.x - x) / w, 0.0f, 1.0f); ImU32 c = mix(IM_COL32(40, 150, 255, 255), IM_COL32(124, 122, 250, 255), t); v[k].col = (c & 0x00FFFFFF) | ((ImU32)((v[k].col >> 24) * q) << 24); }
        d->AddCircleFilled({ x + w - 16 * S, y + th + 15 * S }, 8 * S * q, blue(), 20); textC(d, fIcon, 11 * S, { x + w - 16 * S, y + th + 15 * S }, white(q), ICON_CHECK);
    } else if (slot && used && hov) textC(d, fIcon, 14 * S, { x + w - 16 * S, y + th + 15 * S }, confirmSlot == s ? IM_COL32(255, 105, 97, 255) : TXT2, ICON_TRASH);
    if (click) {
        bool trash = slot && used && !sel && in.mx > x + w - 32 * S && in.my > y + th;
        if (trash) { if (confirmSlot == s) { set.slotUsed[s] = false; confirmSlot = -1; dirty(); } else { confirmSlot = s; confirmT = 2.5f; } }
        else if (used) selectLook(i);
        else { // loc liber: salveaza ce se vede acum
            set.slots[s] = compose(lookParams(set, set.state.look), set.state.intensity, set.state.adjust, false); set.slotUsed[s] = true;
            set.state = { i, 1.0f, {} }; dirty(); toast(T("Look salvat", "Look saved"), nm);
        }
    }
    ImGui::PopID();
}

void App::tabLooks() {
    caption(T("Alege un look", "Choose a look"), T("Imagini din jocul tău, live", "Live from your game"));
    ImVec2 p = ImGui::GetCursorScreenPos(); float g = 10 * S, w = (innerW - g) / 2, h = w * 9 / 16 + 32 * S;
    for (int i = 0; i < kLookCount; i++) lookCard(i, p.x + (i % 2) * (w + g), p.y + (i / 2) * (h + g), w, h);
    ImGui::SetCursorScreenPos(p); ImGui::Dummy({ innerW, ((kLookCount + 1) / 2) * (h + g) }); gap(8);
    caption(T("Look-urile mele", "My looks"), T("Loc liber = salvezi ce vezi acum", "Empty slot saves what you see"));
    p = ImGui::GetCursorScreenPos(); w = (innerW - 2 * g) / 3; h = w * 9 / 16 + 32 * S;
    for (int i = 0; i < kSlotCount; i++) lookCard(kLookCount + i, p.x + i * (w + g), p.y, w, h);
    ImGui::SetCursorScreenPos(p); ImGui::Dummy({ innerW, h }); gap(16);
    caption(T("Trimite-l prietenilor", "Share with friends"));
    float bw = (innerW - g) / 2; p = ImGui::GetCursorScreenPos();
    if (button("cp", ICON_COPY, T("Copiază codul", "Copy code"), bw)) { if (clipboardSet) clipboardSet(encodeShare(compose(lookParams(set, set.state.look), set.state.intensity, set.state.adjust, false))); toast(T("Cod copiat", "Code copied"), T("Trimite-l pe Discord", "Paste it on Discord")); }
    ImGui::SetCursorScreenPos(p + ImVec2(bw + g, 0));
    if (button("ps", ICON_PASTE, T("Lipește un cod", "Paste a code"), bw)) {
        Params q; if (clipboardGet && decodeShare(clipboardGet(), q)) { set.state = { 0, 1.0f, q }; set.on = true; dirty(); toast(T("Look primit", "Look applied"), T("Îl poți salva la „Look-urile mele”", "Save it under My looks")); }
        else toast(T("Codul nu e valid", "That code is not valid"), T("Copiază tot codul, de la CS1", "Copy the whole code, from CS1"));
    }
}

void App::tabImage() {
    ImVec2 p = ImGui::GetCursorScreenPos(); ImDrawList *d = ImGui::GetWindowDrawList(); const char *nm = set.state.look < kLookCount ? kLooks[set.state.look].name : T("Al meu", "Mine");
    if (set.state.look > 0) { d->AddRectFilled(p, p + ImVec2(innerW, 56 * S), white(0.055f), 14 * S); gap(5); std::string l = std::string(T("Intensitate ", "Intensity ")) + nm; slider("int", l.c_str(), &set.state.intensity, 0, 1, 1, true); gap(5 + 14); }
    struct G { const char *ro, *en; int a, b; }; static const G gs[] = { { "Lumină", "Light", P_Exposure, P_Fade }, { "Culoare", "Colour", P_Temperature, P_Split }, { "Detaliu și film", "Detail and film", P_Clarity, P_Grain } };
    for (const G &g : gs) {
        int ch = 0; for (int i = g.a; i <= g.b; i++) ch += std::fabs(set.state.adjust[i]) > 0.004f;
        char r[40]; snprintf(r, sizeof r, set.english ? "%d changed" : ch == 1 ? "%d modificat" : "%d modificate", ch); caption(T(g.ro, g.en), ch ? r : nullptr);
        p = ImGui::GetCursorScreenPos(); float h = ((g.b - g.a + 1) * 46 + 10) * S; d->AddRectFilled(p, p + ImVec2(innerW, h), white(0.055f), 14 * S); gap(4);
        for (int i = g.a; i <= g.b; i++) slider(kParams[i].key, set.english ? kParams[i].en : kParams[i].ro, &set.state.adjust[i], kParams[i].min < 0 ? -1.0f : 0.0f, 1, 0);
        gap(6 + 16);
    }
    if (button("rs", ICON_RESET, T("Resetează reglajele", "Reset adjustments"), innerW, false, !set.state.adjust.neutral())) { set.state.adjust = {}; dirty(); }
    gap(10); text(ImGui::GetWindowDrawList(), fText, 12.5f * S, ImGui::GetCursorScreenPos() + ImVec2(2 * S, 0), TXT3, T("Dublu click: valoarea inițială. Shift: reglaj fin.", "Double-click to reset. Hold Shift for fine control.")); gap(18);
}

void App::tabEffects() {
    struct F { const char *icon, *ro, *en, *sro, *sen; }; static const F fs[FX_COUNT] = {
        { ICON_CLOUD, "Fără nori", "No clouds", "Cer complet senin", "Completely clear sky" }, { ICON_RAIN, "Fără ploaie și zăpadă", "No rain or snow", "Vremea rămâne, picăturile dispar", "Weather stays, drops are gone" },
        { ICON_SMOKE, "Fără fum", "No smoke", "Unele servere îl interzic", "Some servers forbid it" }, { ICON_BOLT, "Fără fulgere", "No lightning", "Fără flash-uri noaptea", "No flashes at night" }, { ICON_BLOOD, "Fără sânge", "No blood", "Ascunde stropii și petele", "Hides splashes and stains" } };
    int av = 0; for (auto &f : fx) av += f.available;
    caption(T("Cer și vreme", "Sky and weather"));
    for (int i = 0; i < FX_COUNT; i++) { const F &f = fs[i]; toggleRow(f.icon + 0, f.icon, T(f.ro, f.en), T(f.sro, f.sen), &set.fx[i], fx[i].available, fx[i].available ? nullptr : T("În pregătire", "Coming soon")); }
    if (!av) { gap(4); note(ICON_SEARCH, T("Aceste opțiuni cer identificarea efectelor direct în joc. Se activează singure, pe rând, după ce sunt testate.", "These need each effect identified in the game first. They unlock one by one as they are tested."), IM_COL32(100, 175, 255, 255)); }
    if (devPanel) { gap(16); devPanel(*this); }
}

void App::tabSettings() {
    caption(T("Taste", "Keys"));
    keyRow(B_Menu, T("Deschide meniul", "Open the menu"), T("Oricând, în joc", "Any time in game"));
    keyRow(B_Power, T("Pornit / oprit", "On / off"), T("Oprește tot dintr-o apăsare", "Turns everything off at once"));
    keyRow(B_Next, T("Look-ul următor", "Next look"), T("Fără să deschizi meniul", "Without opening the menu"));
    keyRow(B_Hold, T("Ține apăsat pentru original", "Hold for original"), T("Vezi imaginea fără shadere", "See the picture without shaders"));
    text(ImGui::GetWindowDrawList(), fText, 12.5f * S, ImGui::GetCursorScreenPos() + ImVec2(2 * S, 0), TXT3, T("Esc anulează. Backspace șterge tasta.", "Esc cancels. Backspace clears the key.")); gap(34);
    caption(T("Meniu", "Menu"));
    const char *lang[] = { "Română", "English" }; int l = segmented("lang", lang, nullptr, 2, set.english, 42); if (l != (int)set.english) { set.english = l; dirty(); } gap(8);
    const char *side[] = { T("În stânga", "Left side"), T("În dreapta", "Right side") }; int sd = segmented("side", side, nullptr, 2, set.left ? 0 : 1, 42); if ((sd == 0) != set.left) { set.left = sd == 0; dirty(); } gap(8);
    const char *sz[] = { T("Mic", "Small"), T("Normal", "Normal"), T("Mare", "Large") }; int cur = set.scale < 0.95f ? 0 : set.scale > 1.1f ? 2 : 1, z = segmented("size", sz, nullptr, 3, cur, 42); if (z != cur) { set.scale = z == 0 ? 0.85f : z == 1 ? 1.0f : 1.2f; dirty(); } gap(22);
    caption(T("Pe servere", "On servers"));
    toggleRow("fair", ICON_SHIELD, T("Limită fair-play", "Fair-play limit"), T("Nu luminează excesiv zonele întunecate", "Keeps dark areas from being over-lit"), &set.fair); gap(4);
    note(ICON_WARN, T("Fiecare server își face regulile lui. Dacă unul nu permite shadere, oprește-le înainte să intri.", "Every server sets its own rules. If one does not allow shaders, turn them off before you join."), WARN_C); gap(14);
    char v[96]; snprintf(v, sizeof v, "CONSTA Shaders %s", version); text(ImGui::GetWindowDrawList(), fText, 12.5f * S, ImGui::GetCursorScreenPos() + ImVec2(2 * S, 0), TXT3, v); gap(20);
}

void App::footer() {
    ImVec2 p = ImGui::GetCursorScreenPos(); ImDrawList *d = ImGui::GetWindowDrawList(); d->AddLine(p, p + ImVec2(innerW, 0), white(0.10f));
    char b[64]; snprintf(b, sizeof b, "%.0f FPS", fps); text(d, fTitle, 14 * S, p + ImVec2(2 * S, 19 * S), TXT, b); float x = measure(fTitle, 14 * S, b).x + 12 * S;
    if (render.gpuMs() > 0) { snprintf(b, sizeof b, T("cost %.2f ms", "cost %.2f ms"), render.gpuMs()); text(d, fText, 13 * S, p + ImVec2(x, 20 * S), TXT2, b); }
    float w = 148 * S; ImGui::SetCursorScreenPos(p + ImVec2(innerW - w, 10 * S)); if (button("cmp", ICON_COMPARE, T("Compară", "Compare"), w, compare)) { compare = !compare; splitX = set.left ? 0.64f : 0.36f; }
}

void App::drawMenu(float a) {
    ImGuiIO &io = ImGui::GetIO(); float W = io.DisplaySize.x, H = io.DisplaySize.y, pw = std::min(452 * S, W * 0.94f), m = std::min(24 * S, W * 0.03f), ph = std::min(H - 2 * m, 1000 * S), pad = 20 * S;
    float e = 1 - std::pow(1 - a, 3.0f), x = set.left ? m - (1 - e) * 60 * S : W - m - pw + (1 - e) * 60 * S, y = (H - ph) / 2; innerW = pw - 2 * pad;
    ImGui::SetNextWindowPos({ x, y }); ImGui::SetNextWindowSize({ pw, ph }); ImGui::PushStyleVar(ImGuiStyleVar_Alpha, e);
    ImGui::Begin("##consta", nullptr, ImGuiWindowFlags_NoDecoration | ImGuiWindowFlags_NoMove | ImGuiWindowFlags_NoSavedSettings | ImGuiWindowFlags_NoBackground | ImGuiWindowFlags_NoScrollWithMouse);
    ImDrawList *d = ImGui::GetWindowDrawList(); ImVec2 A = { x, y }, B = { x + pw, y + ph }; float R = 26 * S;
    for (int i = 8; i > 0; i--) d->AddRect({ A.x - i * 2 * S, A.y - i * 2 * S + 6 * S }, { B.x + i * 2 * S, B.y + i * 2 * S + 6 * S }, rgba(0, 0, 0, 0.030f * e), R + i * 2 * S, 0, 4 * S);
    d->AddImageRounded((ImTextureID)render.glassView(), A, B, { A.x / W, A.y / H }, { B.x / W, B.y / H }, white(e), R);
    d->AddRectFilled(A, B, rgba(13, 15, 26, 0.74f * e), R);
    { int v0 = d->VtxBuffer.Size; d->AddRectFilled(A, B, IM_COL32_WHITE, R); ImDrawVert *v = d->VtxBuffer.Data; // lumina rece in coltul de sus
      for (int i = v0; i < d->VtxBuffer.Size; i++) { float u = (v[i].pos.x - x) / pw, w = (v[i].pos.y - y) / ph; float k = std::max(0.0f, 1 - w * 2.2f) * (0.5f + 0.5f * u); v[i].col = rgba(60, 110, 255, 0.13f * k * e * (float)(v[i].col >> 24) / 255.0f); } }
    { int v0 = d->VtxBuffer.Size; d->AddRect({ A.x + 0.5f, A.y + 0.5f }, { B.x - 0.5f, B.y - 0.5f }, IM_COL32_WHITE, R, 0, 1.2f * S); ImDrawVert *v = d->VtxBuffer.Data;
      for (int i = v0; i < d->VtxBuffer.Size; i++) { float w = (v[i].pos.y - y) / ph; v[i].col = white((0.38f - 0.28f * std::min(1.0f, w * 2.5f)) * e * (float)(v[i].col >> 24) / 255.0f); } }
    ImGui::SetCursorScreenPos({ x + pad, y + pad }); ImGui::BeginGroup(); header();
    const char *tn[] = { T("Look-uri", "Looks"), T("Imagine", "Image"), T("Efecte", "Effects"), T("Setări", "Settings") }, *ti[] = { ICON_LOOKS, ICON_IMAGE, ICON_EFFECTS, ICON_SETTINGS };
    int nt = segmented("tabs", tn, ti, 4, tab, 60); gap(16); ImGui::EndGroup();
    if (nt != tab) { tab = nt; capture = -1; }
    float top = ImGui::GetCursorScreenPos().y, bot = y + ph - 72 * S; ImGui::SetCursorScreenPos({ x + pad, top });
    ImGui::PushStyleVar(ImGuiStyleVar_ScrollbarSize, 5 * S); ImGui::PushID(tab); ImGui::BeginChild("body", { innerW + 14 * S, bot - top }, 0, 0);
    switch (tab) { case 0: tabLooks(); break; case 1: tabImage(); break; case 2: tabEffects(); break; default: tabSettings(); }
    gap(10); ImGui::EndChild(); ImGui::PopID(); ImGui::PopStyleVar();
    ImGui::SetCursorScreenPos({ x + pad, bot }); footer();
    ImGui::End(); ImGui::PopStyleVar();
}

void App::drawCompare(float a) {
    ImGuiIO &io = ImGui::GetIO(); float W = io.DisplaySize.x, H = io.DisplaySize.y, x = splitX * W, pw = 500 * S;
    ImGui::SetNextWindowPos({ x - 26 * S, 0 }); ImGui::SetNextWindowSize({ 52 * S, H }); ImGui::Begin("##split", nullptr, ImGuiWindowFlags_NoDecoration | ImGuiWindowFlags_NoMove | ImGuiWindowFlags_NoBackground | ImGuiWindowFlags_NoSavedSettings);
    ImGui::SetCursorScreenPos({ x - 22 * S, 0 }); ImGui::InvisibleButton("drag", { 44 * S, H });
    if (ImGui::IsItemActive()) splitX = std::clamp(in.mx / W, set.left ? (pw + 30 * S) / W : 0.04f, set.left ? 0.96f : 1 - (pw + 30 * S) / W);
    ImGui::End(); ImDrawList *d = ImGui::GetBackgroundDrawList(); float cy = H / 2;
    d->AddRectFilled({ x - 1.5f * S, 0 }, { x + 1.5f * S, H }, white(0.95f * a)); d->AddCircleFilled({ x, cy + 2 * S }, 23 * S, rgba(0, 0, 0, 0.25f * a), 40); d->AddCircleFilled({ x, cy }, 22 * S, white(a), 40);
    textC(d, fIcon, 18 * S, { x - 8 * S, cy }, rgba(20, 24, 40, a), ICON_LEFT); textC(d, fIcon, 18 * S, { x + 8 * S, cy }, rgba(20, 24, 40, a), ICON_RIGHT);
    for (int i = 0; i < 2; i++) { const char *t = i ? T("După", "After") : T("Înainte", "Before"); ImVec2 m = measure(fTitle, 15 * S, t); float bx = i ? x + 18 * S : x - 18 * S - m.x - 24 * S, by = H - 74 * S; d->AddRectFilled({ bx, by }, { bx + m.x + 24 * S, by + 34 * S }, rgba(10, 12, 20, 0.72f * a), 17 * S); text(d, fTitle, 15 * S, { bx + 12 * S, by + (34 * S - m.y) / 2 }, white(a), t); }
}

void App::drawToast() {
    if (toastA <= 0.01f) return;
    ImDrawList *d = ImGui::GetForegroundDrawList(); float W = ImGui::GetIO().DisplaySize.x, a = toastA; ImVec2 m = measure(fTitle, 16 * S, toastText.c_str()), n = measure(fText, 13 * S, toastSub.c_str());
    float w = std::max(m.x, n.x) + 44 * S, h = (toastSub.empty() ? 44 : 62) * S, x = (W - w) / 2, y = 28 * S - (1 - a) * 18 * S;
    d->AddRectFilled({ x, y }, { x + w, y + h }, rgba(13, 15, 26, 0.88f * a), 18 * S); d->AddRect({ x, y }, { x + w, y + h }, white(0.18f * a), 18 * S);
    text(d, fTitle, 16 * S, { x + (w - m.x) / 2, y + (toastSub.empty() ? (h - m.y) / 2 : 11 * S) }, white(a), toastText.c_str()); if (!toastSub.empty()) text(d, fText, 13 * S, { x + (w - n.x) / 2, y + 35 * S }, rgba(200, 202, 214, a), toastSub.c_str());
}

// ---------------- un cadru ----------------
bool App::frame(ID3D11Texture2D *backbuffer, const Input &input) {
    if (!ig) return false;
    in = input; in.dt = std::clamp(in.dt, 0.0005f, 0.1f); time += in.dt; fps = fps > 0 ? fps + (1 / in.dt - fps) * std::min(1.0f, in.dt * 3) : 1 / in.dt;
    if (capture >= 0) { // asteptam o tasta noua
        for (int k = 4; k < 256; k++) if (in.pressed[k]) {
            if (k >= 0x10 && k <= 0x12) continue; if (k >= 0xA0 && k <= 0xA5) continue; if (k == 0x5B || k == 0x5C) continue; // doar modificatori
            if (k == 0x1B) { capture = -1; break; }
            if (k == 0x08) { if (capture != B_Menu) set.binds[capture] = {}; capture = -1; dirty(); break; }
            KeyBind n = { k, in.down[0x11], in.down[0x10], in.down[0x12] };
            for (int b = 0; b < B_COUNT; b++) if (b != capture && set.binds[b] == n) { if (b == B_Menu) { n.vk = 0; toast(T("Tasta deschide deja meniul", "That key already opens the menu")); } else set.binds[b] = {}; }
            if (n.vk) { set.binds[capture] = n; dirty(); } capture = -1; break;
        }
    } else {
        if (hit(set.binds[B_Menu])) { setOpen(!open); set.welcome = false; dirty(); } else if (open && in.pressed[0x1B]) setOpen(false);
        if (hit(set.binds[B_Power])) { set.on = !set.on; dirty(); toast(set.on ? T("Shadere pornite", "Shaders on") : T("Shadere oprite", "Shaders off"), set.on ? kLooks[std::min(set.state.look, kLookCount - 1)].name : ""); }
        if (hit(set.binds[B_Next])) { int i = set.state.look; do i = (i + 1) % lookTotal(); while (!lookValid(set, i)); selectLook(i); char b[32]; snprintf(b, sizeof b, T("Al meu %d", "Mine %d"), i - kLookCount + 1); toast(i < kLookCount ? kLooks[i].name : b, i ? "" : T("Fără look", "No look")); }
    }
    if (set.welcome && time > 2 && time < 2.2f && toastT <= 0) { toast("CONSTA Shaders", std::string(T("Apasă ", "Press ")) + keyName(set.binds[B_Menu]) + T(" pentru meniu", " for the menu")); toastT = 6; }
    if (confirmT > 0 && (confirmT -= in.dt) <= 0) confirmSlot = -1;
    toastT -= in.dt; toastA += ((toastT > 0 ? 1.0f : 0.0f) - toastA) * (1 - std::exp(-12 * in.dt)); if (toastT <= 0 && toastA < 0.01f) toastA = 0;
    openA += ((open ? 1.0f : 0.0f) - openA) * (1 - std::exp(-14 * in.dt)); if (!open && openA < 0.01f) openA = 0; if (open && openA > 0.995f) openA = 1;
    if (saveIn >= 0 && (saveIn -= in.dt) < 0) { save(set, file); saveIn = -1; }

    bool show = set.on && !held(set.binds[B_Hold]); Params want = show ? finalParams(set) : Params{}; // trecere lina intre look-uri
    if (!shownInit) { shown = want; shownInit = true; }
    for (int i = 0; i < P_COUNT; i++) { shown[i] += (want[i] - shown[i]) * (1 - std::exp(-13 * in.dt)); if (std::fabs(want[i] - shown[i]) < 0.002f) shown[i] = want[i]; }
    bool active = !shown.neutral(), ui = openA > 0 || toastA > 0;
    if (!active && !ui) return false; // nimic de desenat = cost zero
    if (!render.begin(backbuffer)) { if (open) setOpen(false); return false; }
    render.grade(shown, compare && open ? splitX : -1.0f, time, active);
    if (ui) {
        if (openA > 0 && tab == 0) { Params all[kLookCount + kSlotCount]; for (int i = 0; i < lookTotal(); i++) all[i] = compose(lookParams(set, i), 1, {}, set.fair); render.prepareThumbs(all, lookTotal()); }
        if (openA > 0) render.glass();
        ImGui::SetCurrentContext(ig); ImGuiIO &io = ImGui::GetIO(); io.DisplaySize = { (float)render.width(), (float)render.height() }; io.DeltaTime = in.dt;
        S = std::max(0.62f, io.DisplaySize.y / 1080.0f) * set.scale;
        if (open) { io.AddMousePosEvent(in.mx, in.my); io.AddMouseButtonEvent(0, in.down[1]); if (in.wheel != 0 && !in.down[0x11]) io.AddMouseWheelEvent(0, in.wheel); } else { io.AddMousePosEvent(-FLT_MAX, -FLT_MAX); io.AddMouseButtonEvent(0, false); }
        io.MouseDrawCursor = open; ImGui::GetStyle().MouseCursorScale = std::max(1.0f, S);
        render.bindOutput(); ImGui_ImplDX11_NewFrame(); ImGui::NewFrame();
        if (compare && open) drawCompare(openA); if (openA > 0) drawMenu(openA); drawToast();
        ImGui::Render(); render.bindOutput(); ImGui_ImplDX11_RenderDrawData(ImGui::GetDrawData());
    }
    render.end();
    return open;
}

} // namespace consta
