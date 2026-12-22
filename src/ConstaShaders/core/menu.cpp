#include "menu.h"
#include "fonts.h"
#include <imgui.h>
#include <imgui_internal.h>
#include <backends/imgui_impl_dx11.h>
#include <algorithm>

namespace consta {

// ---------------- culorile CONSTA (aceleasi ca in aplicatie) ----------------
static ImU32 rgba(int r, int g, int b, float a) { return IM_COL32(r, g, b, (int)(std::clamp(a, 0.0f, 1.0f) * 255.0f + 0.5f)); }
static ImU32 white(float a) { return rgba(255, 255, 255, a); }
static ImU32 blue(float a = 1) { return rgba(10, 132, 255, a); }
static ImU32 indigo(float a = 1) { return rgba(94, 92, 230, a); }
static const ImU32 TXT = IM_COL32(245, 245, 247, 255), TXT2 = IM_COL32(190, 192, 203, 255), TXT3 = IM_COL32(146, 149, 164, 255), ACC = IM_COL32(100, 175, 255, 255);
static const ImU32 OK_C = IM_COL32(48, 209, 88, 255), WARN_C = IM_COL32(255, 190, 60, 255), RED_C = IM_COL32(255, 105, 97, 255);
static ImU32 mix(ImU32 a, ImU32 b, float t) {
    ImVec4 x = ImGui::ColorConvertU32ToFloat4(a), y = ImGui::ColorConvertU32ToFloat4(b);
    return ImGui::ColorConvertFloat4ToU32(ImVec4(x.x + (y.x - x.x) * t, x.y + (y.y - x.y) * t, x.z + (y.z - x.z) * t, x.w + (y.w - x.w) * t));
}
static ImVec2 operator+(ImVec2 a, ImVec2 b) { return { a.x + b.x, a.y + b.y }; }
static void text(ImDrawList *d, ImFont *f, float size, ImVec2 p, ImU32 c, const char *t) { d->AddText(f, size, ImVec2(std::floor(p.x), std::floor(p.y)), c, t); }
static ImVec2 measure(ImFont *f, float size, const char *t) { return f->CalcTextSizeA(size, FLT_MAX, 0, t); }
static void textC(ImDrawList *d, ImFont *f, float size, ImVec2 c, ImU32 col, const char *t) { ImVec2 m = measure(f, size, t); text(d, f, size, { c.x - m.x / 2, c.y - m.y / 2 }, col, t); }
static void recolor(ImDrawList *d, int v0, const std::function<ImU32(ImVec2, float)> &f) { ImDrawVert *v = d->VtxBuffer.Data; for (int i = v0; i < d->VtxBuffer.Size; i++) v[i].col = f(v[i].pos, (float)(v[i].col >> IM_COL32_A_SHIFT) / 255.0f); }
static void gradientH(ImDrawList *d, ImVec2 a, ImVec2 b, ImU32 l, ImU32 r, float round) {
    int v0 = d->VtxBuffer.Size; d->AddRectFilled(a, b, IM_COL32_WHITE, round);
    ImVec4 L = ImGui::ColorConvertU32ToFloat4(l), R = ImGui::ColorConvertU32ToFloat4(r);
    recolor(d, v0, [&](ImVec2 p, float al) { float t = std::clamp((p.x - a.x) / std::max(1.0f, b.x - a.x), 0.0f, 1.0f); return ImGui::ColorConvertFloat4ToU32(ImVec4(L.x + (R.x - L.x) * t, L.y + (R.y - L.y) * t, L.z + (R.z - L.z) * t, (L.w + (R.w - L.w) * t) * al)); });
}
static void glassCard(ImDrawList *d, ImVec2 a, ImVec2 b, float r, float fill, float rim) { d->AddRectFilled(a, b, white(fill), r); d->AddRect(a, b, white(rim), r, 0, 1.0f); }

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

void App::toast(const std::string &t, const std::string &sub, float secs) { toastText = t; toastSub = sub; toastT = secs; }
void App::selectLook(int i) { if (!lookValid(set, i)) return; set.state.look = i; if (set.state.intensity < 0.05f) set.state.intensity = 1; set.on = true; dirty(); }

// ---------------- piese ----------------
float App::anim(const void *id, float target, float speed) {
    ImGuiStorage *st = ImGui::GetStateStorage(); ImGuiID k = ImGui::GetID(id); float *v = st->GetFloatRef(k, target);
    *v += (target - *v) * (1.0f - std::exp(-speed * in.dt)); if (std::fabs(target - *v) < 0.002f) *v = target;
    return *v;
}
void App::gap(float px) { ImGui::Dummy({ 1, px * S }); }

// grupuri: continutul se deseneaza intai, fundalul se pune dedesubt la final (canale ImGui)
void App::card(float) { ImDrawList *d = ImGui::GetWindowDrawList(); d->ChannelsSplit(2); d->ChannelsSetCurrent(1); cardY0 = ImGui::GetCursorScreenPos().y; gap(6); }
void App::endCard() {
    gap(6); ImDrawList *d = ImGui::GetWindowDrawList(); float y1 = ImGui::GetCursorScreenPos().y, x = ImGui::GetCursorScreenPos().x;
    d->ChannelsSetCurrent(0); d->AddRectFilled({ x, cardY0 }, { x + innerW, y1 }, white(0.05f), 14 * S); d->AddRect({ x, cardY0 }, { x + innerW, y1 }, white(0.06f), 14 * S); d->ChannelsMerge(); gap(16);
}

void App::caption(const char *t, const char *right) {
    ImVec2 p = ImGui::GetCursorScreenPos(); ImDrawList *d = ImGui::GetWindowDrawList();
    text(d, fTitle, 11.5f * S, p + ImVec2(4 * S, 2 * S), mix(TXT2, ACC, 0.25f), t);
    if (right) { ImVec2 m = measure(fText, 12.5f * S, right); text(d, fText, 12.5f * S, p + ImVec2(innerW - m.x - 4 * S, 1 * S), TXT3, right); }
    ImGui::Dummy({ innerW, 24 * S });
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
    float h = (sub ? 58 : 48) * S; ImVec2 p = ImGui::GetCursorScreenPos(); ImDrawList *d = ImGui::GetWindowDrawList();
    bool r = ImGui::InvisibleButton(id, { innerW, h }) && enabled; if (r) { *v = !*v; dirty(); }
    float ho = anim(id, ImGui::IsItemHovered() && enabled ? 1.0f : 0.0f), t; { ImGui::PushID(id); t = anim("t", *v && enabled ? 1.0f : 0.0f, 14); ImGui::PopID(); }
    glassCard(d, p, p + ImVec2(innerW, h), 14 * S, 0.055f + 0.04f * ho + 0.035f * t, 0.07f + 0.10f * t);
    float k = enabled ? 1.0f : 0.5f;
    text(d, fIcon, 18 * S, p + ImVec2(15 * S, (h - 18 * S) / 2), mix(enabled ? TXT2 : TXT3, ACC, t), icon);
    text(d, fText, 14.5f * S, p + ImVec2(46 * S, sub ? 10 * S : (h - 18 * S) / 2), enabled ? TXT : TXT2, label);
    if (sub) text(d, fText, 12.5f * S, p + ImVec2(46 * S, 31 * S), TXT3, sub);
    if (pill) { ImVec2 m = measure(fText, 12 * S, pill); ImVec2 a = p + ImVec2(innerW - m.x - 34 * S, (h - 24 * S) / 2); d->AddRectFilled(a, a + ImVec2(m.x + 20 * S, 24 * S), white(0.09f), 12 * S); text(d, fText, 12 * S, a + ImVec2(10 * S, (24 * S - m.y) / 2), TXT2, pill); }
    else drawSwitch(d, p + ImVec2(innerW - 58 * S, (h - 26 * S) / 2), S, t, k);
    gap(8);
    return r;
}

bool App::slider(const char *id, const char *label, float *v, float lo, float hi, float def, Fmt fm, bool enabled) {
    float h = 46 * S; ImVec2 p = ImGui::GetCursorScreenPos(); ImDrawList *d = ImGui::GetWindowDrawList();
    ImGui::InvisibleButton(id, { innerW, h }); bool act = ImGui::IsItemActive() && enabled, hov = ImGui::IsItemHovered() && enabled; bool ch = false;
    float x0 = p.x + 12 * S, x1 = p.x + innerW - 12 * S, ty = p.y + 33 * S;
    if (hov && ImGui::IsMouseDoubleClicked(0)) { *v = def; ch = true; dirty(); }
    else if (act && !ImGui::IsMouseDoubleClicked(0) && (ImGui::GetIO().MouseDelta.x != 0 || ImGui::IsItemActivated())) {
        float n;
        if (in.down[0x10]) n = *v + ImGui::GetIO().MouseDelta.x / (x1 - x0) * (hi - lo) * 0.2f; // Shift = reglaj fin
        else n = lo + (hi - lo) * (in.mx - x0) / (x1 - x0);
        n = std::clamp(n, lo, hi); if (!in.down[0x10] && std::fabs(n - def) < (hi - lo) * 0.012f) n = def;
        if (n != *v) { *v = n; ch = true; dirty(); }
    } else if (hov && in.down[0x11] && in.wheel != 0) { *v = std::clamp(*v + in.wheel * (hi - lo) * 0.01f, lo, hi); ch = true; dirty(); }
    float a = anim(id, act ? 1.0f : hov ? 0.5f : 0.0f), t = (*v - lo) / (hi - lo), o = lo < 0 ? (0 - lo) / (hi - lo) : 0, x = x0 + (x1 - x0) * t, xo = x0 + (x1 - x0) * o, k = enabled ? 1.0f : 0.45f;
    bool changed = std::fabs(*v - def) > 0.004f, strong = changed || fm != F_Signed;
    text(d, fText, 14 * S, p + ImVec2(12 * S, 5 * S), enabled ? (strong ? TXT : TXT2) : TXT3, label);
    char b[24]; int n = (int)std::lround(*v * 100);
    switch (fm) { case F_Percent: snprintf(b, sizeof b, "%d%%", n); break; case F_Px: snprintf(b, sizeof b, "%.0f px", *v); break; case F_Px1: snprintf(b, sizeof b, "%.1f px", *v); break; default: snprintf(b, sizeof b, n > 0 && lo < 0 ? "+%d" : "%d", n); }
    ImVec2 m = measure(fText, 13.5f * S, b); text(d, fText, 13.5f * S, { x1 - m.x, p.y + 5 * S }, enabled && strong ? TXT : TXT3, b);
    float th = (2.0f + a * 0.8f) * S;
    d->AddRectFilled({ x0, ty - th }, { x1, ty + th }, white(0.14f * k), th);
    if (std::fabs(x - xo) > 1) gradientH(d, { std::min(x, xo), ty - th }, { std::max(x, xo), ty + th }, blue(k), indigo(k), th);
    if (lo < 0) d->AddRectFilled({ xo - 0.75f * S, ty - 5 * S }, { xo + 0.75f * S, ty + 5 * S }, white(0.35f * k), 1);
    d->AddCircleFilled({ x, ty }, (11 + 4 * a) * S, blue(0.22f * a), 32);
    d->AddCircleFilled({ x, ty + S }, (7.5f + a) * S, rgba(0, 0, 0, 0.3f * k), 28); d->AddCircleFilled({ x, ty }, (7.5f + a) * S, white(k), 28);
    return ch;
}

int App::segmented(const char *id, const char *const *items, const char *const *icons, int n, int cur, float h) {
    ImVec2 p = ImGui::GetCursorScreenPos(); ImDrawList *d = ImGui::GetWindowDrawList(); float w = innerW / n; int r = cur; h *= S;
    d->AddRectFilled(p, p + ImVec2(innerW, h), rgba(0, 0, 0, 0.24f), 13 * S);
    float pos = anim(id, (float)cur, 18); ImVec2 a = p + ImVec2(pos * w + 4 * S, 4 * S);
    d->AddRectFilled(a, a + ImVec2(w - 8 * S, h - 8 * S), white(0.15f), 10 * S); d->AddRect(a, a + ImVec2(w - 8 * S, h - 8 * S), white(0.12f), 10 * S);
    ImGui::PushID(id);
    for (int i = 0; i < n; i++) {
        ImGui::SetCursorScreenPos(p + ImVec2(i * w, 0)); ImGui::PushID(i);
        if (ImGui::InvisibleButton("s", { w, h })) r = i;
        float hov = anim("h", ImGui::IsItemHovered() || i == cur ? 1.0f : 0.0f); ImGui::PopID();
        ImU32 c = mix(TXT2, TXT, hov); ImVec2 c0 = p + ImVec2((i + 0.5f) * w, h / 2);
        if (icons) { textC(d, fIcon, 18 * S, c0 + ImVec2(0, -10 * S), i == cur ? ACC : c, icons[i]); textC(d, fText, 12.5f * S, c0 + ImVec2(0, 12 * S), c, items[i]); }
        else textC(d, fText, 13.5f * S, c0, c, items[i]);
    }
    ImGui::PopID(); ImGui::SetCursorScreenPos(p); ImGui::Dummy({ innerW, h });
    return r;
}

bool App::swatches(const char *id, const unsigned *cols, int n, int *cur) {
    ImVec2 p = ImGui::GetCursorScreenPos(); ImDrawList *d = ImGui::GetWindowDrawList(); bool ch = false; float r = 12 * S, g = 10 * S, x = p.x + innerW - 12 * S - n * (2 * r + g) + g;
    ImGui::PushID(id);
    for (int i = 0; i < n; i++) {
        ImVec2 c = { x + r + i * (2 * r + g), p.y + 20 * S }; ImGui::SetCursorScreenPos({ c.x - r - 2 * S, c.y - r - 2 * S }); ImGui::PushID(i);
        if (ImGui::InvisibleButton("c", { 2 * r + 4 * S, 2 * r + 4 * S })) { *cur = i; ch = true; dirty(); }
        float hv = anim("h", ImGui::IsItemHovered() ? 1.0f : 0.0f); ImGui::PopID();
        if (i == *cur) d->AddCircle(c, r + 4 * S, white(0.9f), 32, 2 * S);
        d->AddCircleFilled(c, r - (1 - hv) * S, cols[i], 32); d->AddCircle(c, r, rgba(0, 0, 0, 0.35f), 32, 1);
    }
    ImGui::PopID(); ImGui::SetCursorScreenPos(p); ImGui::Dummy({ innerW, 40 * S });
    return ch;
}

void App::keyRow(int b, const char *label, const char *sub) {
    ImGui::PushID(b); float h = 58 * S; ImVec2 p = ImGui::GetCursorScreenPos(); ImDrawList *d = ImGui::GetWindowDrawList();
    glassCard(d, p, p + ImVec2(innerW, h), 14 * S, 0.055f, 0.07f);
    text(d, fText, 14.5f * S, p + ImVec2(16 * S, 10 * S), TXT, label); text(d, fText, 12.5f * S, p + ImVec2(16 * S, 31 * S), TXT3, sub);
    std::string k = capture == b ? T("Apasă o tastă…", "Press a key…") : keyName(set.binds[b]);
    ImVec2 m = measure(fText, 13.5f * S, k.c_str()); float w = std::max(m.x + 26 * S, 64 * S); ImVec2 a = p + ImVec2(innerW - w - 12 * S, 12 * S);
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

void App::glassRect(float x0, float y0, float x1, float y1, float R, float e) {
    ImDrawList *d = ImGui::GetWindowDrawList(); ImGuiIO &io = ImGui::GetIO(); float W = io.DisplaySize.x, H = io.DisplaySize.y; ImVec2 A = { x0, y0 }, B = { x1, y1 }; float op = set.panelOpacity;
    for (int i = 6; i > 0; i--) d->AddRect({ A.x - i * 2 * S, A.y - i * 2 * S + 5 * S }, { B.x + i * 2 * S, B.y + i * 2 * S + 5 * S }, rgba(0, 0, 0, 0.026f * e * op), R + i * 2 * S, 0, 4 * S);
    d->AddImageRounded((ImTextureID)render.glassView(), A, B, { A.x / W, A.y / H }, { B.x / W, B.y / H }, white(e * (0.35f + 0.65f * op)), R);
    d->AddRectFilled(A, B, rgba(13, 15, 26, 0.80f * e * op), R);
    int v0 = d->VtxBuffer.Size; d->AddRectFilled(A, B, IM_COL32_WHITE, R); // lumina rece sus
    recolor(d, v0, [&](ImVec2 p, float al) { float u = (p.x - x0) / (x1 - x0), w = (p.y - y0) / std::max(1.0f, std::min(y1 - y0, 400 * S)); float k = std::max(0.0f, 1 - w * 1.6f) * (0.5f + 0.5f * u); return rgba(60, 110, 255, 0.13f * k * e * al); });
    v0 = d->VtxBuffer.Size; d->AddRect({ A.x + 0.5f, A.y + 0.5f }, { B.x - 0.5f, B.y - 0.5f }, IM_COL32_WHITE, R, 0, 1.2f * S);
    recolor(d, v0, [&](ImVec2 p, float al) { float w = (p.y - y0) / std::max(1.0f, std::min(y1 - y0, 300 * S)); return white((0.36f - 0.26f * std::min(1.0f, w)) * e * al); });
}

// ---------------- cadrul meniului ----------------
void App::header(const Layout &L, float e) {
    ImDrawList *d = ImGui::GetWindowDrawList(); glassRect(L.x, L.y, L.x + L.w, L.y + L.headH, 20 * S, e);
    logo(L.x + 13 * S, L.y + 11 * S, 42 * S);
    text(d, fTitle, 19 * S, { L.x + 66 * S, L.y + 12 * S }, TXT, "CONSTA Shaders");
    text(d, fText, 12.5f * S, { L.x + 66 * S, L.y + 35 * S }, set.on ? IM_COL32(110, 222, 140, 255) : TXT3, set.on ? T("Pornit", "On") : T("Oprit: jocul arată ca la început", "Off: the game looks untouched"));
    float rx = L.x + L.w - 14 * S; // de la dreapta: inchide, pornit/oprit, eticheta licentei
    ImGui::SetCursorScreenPos({ rx - 30 * S, L.y + 17 * S }); if (ImGui::InvisibleButton("close", { 30 * S, 30 * S })) setOpen(false);
    float hc = anim("close", ImGui::IsItemHovered() ? 1.0f : 0.0f); d->AddCircleFilled({ rx - 15 * S, L.y + 32 * S }, 15 * S, white(0.06f + 0.10f * hc), 24); textC(d, fIcon, 15 * S, { rx - 15 * S, L.y + 32 * S }, TXT2, ICON_CLOSE);
    rx -= 30 * S + 12 * S;
    ImGui::SetCursorScreenPos({ rx - 46 * S, L.y + 17 * S }); if (ImGui::InvisibleButton("pw", { 46 * S, 30 * S })) { set.on = !set.on; dirty(); }
    drawSwitch(d, { rx - 45 * S, L.y + 19 * S }, S, anim("pw", set.on ? 1.0f : 0.0f, 14), 1);
    rx -= 46 * S + 12 * S;
    const char *pl = T("Licență activă", "Licence active"); ImVec2 m = measure(fText, 12 * S, pl); float pw = m.x + 34 * S; ImVec2 a = { rx - pw, L.y + 19 * S };
    if (a.x > L.x + 230 * S) { d->AddRectFilled(a, a + ImVec2(pw, 26 * S), rgba(48, 209, 88, 0.12f), 13 * S); d->AddRect(a, a + ImVec2(pw, 26 * S), rgba(48, 209, 88, 0.35f), 13 * S); d->AddCircleFilled(a + ImVec2(13 * S, 13 * S), 3.5f * S, OK_C, 12); text(d, fText, 12 * S, a + ImVec2(23 * S, (26 * S - m.y) / 2), TXT, pl); }
}

static const char *const kTabIcon[T_COUNT] = { ICON_HOME, ICON_LOOKS, ICON_IMAGE, ICON_WORLD, ICON_CROSS, ICON_SETTINGS };
void App::nav(const Layout &L, float e) {
    ImDrawList *d = ImGui::GetWindowDrawList(); glassRect(L.x, L.bodyY, L.x + L.navW, L.y + L.h, 20 * S, e);
    const char *names[T_COUNT] = { T("Acasă", "Home"), T("Look-uri", "Looks"), T("Imagine", "Image"), T("Lume", "World"), "Crosshair", T("Setări", "Settings") };
    float sel = anim("navsel", L.navItemY(tab), 20);
    ImVec2 a = { L.x + 9 * S, sel }; d->AddRectFilled(a, a + ImVec2(L.navW - 18 * S, 62 * S), white(0.14f), 14 * S); d->AddRect(a, a + ImVec2(L.navW - 18 * S, 62 * S), white(0.16f), 14 * S);
    d->AddLine({ L.x + 16 * S, L.navItemY(T_Settings) - 8 * S }, { L.x + L.navW - 16 * S, L.navItemY(T_Settings) - 8 * S }, white(0.08f));
    for (int i = 0; i < T_COUNT; i++) {
        float y = L.navItemY(i); ImGui::SetCursorScreenPos({ L.x + 9 * S, y }); ImGui::PushID(i);
        if (ImGui::InvisibleButton("nav", { L.navW - 18 * S, 62 * S }) && tab != i) { tab = i; capture = -1; ImGui::SetScrollY(0); }
        float h = anim("h", ImGui::IsItemHovered() || tab == i ? 1.0f : 0.0f); ImGui::PopID();
        if (tab != i && h > 0) d->AddRectFilled({ L.x + 9 * S, y }, { L.x + L.navW - 9 * S, y + 62 * S }, white(0.05f * h), 14 * S);
        textC(d, fIcon, 20 * S, { L.navCenterX(), y + 22 * S }, tab == i ? ACC : mix(TXT2, TXT, h), kTabIcon[i]);
        textC(d, fText, 11.5f * S, { L.navCenterX(), y + 45 * S }, mix(TXT2, TXT, h), names[i]);
    }
}

void App::footer() {
    ImVec2 p = ImGui::GetCursorScreenPos(); ImDrawList *d = ImGui::GetWindowDrawList(); d->AddLine(p, p + ImVec2(innerW, 0), white(0.10f));
    char b[64]; snprintf(b, sizeof b, "%.0f FPS", fps); text(d, fTitle, 14 * S, p + ImVec2(2 * S, 21 * S), TXT, b); float x = measure(fTitle, 14 * S, b).x + 12 * S;
    if (render.gpuMs() > 0) { snprintf(b, sizeof b, T("cost %.2f ms", "cost %.2f ms"), render.gpuMs()); text(d, fText, 13 * S, p + ImVec2(x, 22 * S), TXT2, b); }
    float w = 140 * S; ImGui::SetCursorScreenPos(p + ImVec2(innerW - w, 12 * S)); if (button("cmp", ICON_COMPARE, T("Compară", "Compare"), w, compare)) { compare = !compare; splitX = set.left ? 0.66f : 0.34f; }
}

void App::drawMenu(float a) {
    ImGuiIO &io = ImGui::GetIO(); Layout L = layout(io.DisplaySize.x, io.DisplaySize.y, set.scale, set.left); S = L.S;
    float e = 1 - std::pow(1 - a, 3.0f), dx = (set.left ? -1.0f : 1.0f) * (1 - e) * 60 * S; L.x += dx; L.contentX += dx; L.innerX += dx; innerW = L.innerW;
    ImGui::SetNextWindowPos({ L.x - 30 * S, L.y - 30 * S }); ImGui::SetNextWindowSize({ L.w + 60 * S, L.h + 60 * S }); ImGui::PushStyleVar(ImGuiStyleVar_Alpha, e);
    ImGui::Begin("##consta", nullptr, ImGuiWindowFlags_NoDecoration | ImGuiWindowFlags_NoMove | ImGuiWindowFlags_NoSavedSettings | ImGuiWindowFlags_NoBackground | ImGuiWindowFlags_NoScrollWithMouse);
    header(L, e); nav(L, e);
    float cy0 = L.bodyY, cy1 = L.y + L.h; glassRect(L.contentX, cy0, L.x + L.w, cy1, 20 * S, e);
    ImDrawList *d = ImGui::GetWindowDrawList();
    static const char *const ro[T_COUNT][2] = { { "Acasă", "Interfață, înainte / după, captură și benchmark" }, { "Look-uri", "Stiluri gata făcute și look-urile tale" }, { "Imagine", "Lumină, culoare, detaliu și nopți" },
        { "Lume", "Nori, ploaie, ceață, fum și lumini" }, { "Crosshair", "Stil, mărime, contur și culoare" }, { "Setări", "Taste, meniu, contor FPS și fair-play" } };
    static const char *const en[T_COUNT][2] = { { "Home", "Interface, before / after, screenshot and benchmark" }, { "Looks", "Ready-made styles and your own looks" }, { "Image", "Light, colour, detail and nights" },
        { "World", "Clouds, rain, fog, smoke and lights" }, { "Crosshair", "Style, size, outline and colour" }, { "Settings", "Keys, menu, FPS counter and fair-play" } };
    const char *const *tt = set.english ? en[tab] : ro[tab]; ImVec2 h0 = { L.innerX, cy0 + 16 * S };
    d->AddRectFilled(h0, h0 + ImVec2(40 * S, 40 * S), white(0.10f), 12 * S); d->AddRect(h0, h0 + ImVec2(40 * S, 40 * S), white(0.14f), 12 * S); textC(d, fIcon, 19 * S, h0 + ImVec2(20 * S, 20 * S), TXT, kTabIcon[tab]);
    text(d, fTitle, 19 * S, h0 + ImVec2(52 * S, 0), TXT, tt[0]); text(d, fText, 12.5f * S, h0 + ImVec2(52 * S, 24 * S), TXT3, tt[1]);
    float top = cy0 + 72 * S, bot = cy1 - 74 * S; ImGui::SetCursorScreenPos({ L.innerX, top });
    ImGui::PushStyleVar(ImGuiStyleVar_ScrollbarSize, 5 * S); ImGui::PushID(tab); ImGui::BeginChild("body", { L.innerW + 14 * S, bot - top }, 0, 0);
    switch (tab) { case T_Home: tabHome(); break; case T_Looks: tabLooks(); break; case T_Image: tabImage(); break; case T_World: tabWorld(); break; case T_Cross: tabCross(); break; default: tabSettings(); }
    gap(10); ImGui::EndChild(); ImGui::PopID(); ImGui::PopStyleVar();
    ImGui::SetCursorScreenPos({ L.innerX, bot + 4 * S }); footer();
    ImGui::End(); ImGui::PopStyleVar();
}

void App::drawLocked(float a) {
    ImGuiIO &io = ImGui::GetIO(); Layout L = layout(io.DisplaySize.x, io.DisplaySize.y, set.scale, set.left); S = L.S; innerW = L.w - 48 * S;
    float e = 1 - std::pow(1 - a, 3.0f), h = 206 * S, y = (io.DisplaySize.y - h) / 2;
    ImGui::SetNextWindowPos({ L.x, y }); ImGui::SetNextWindowSize({ L.w, h }); ImGui::PushStyleVar(ImGuiStyleVar_Alpha, e);
    ImGui::Begin("##locked", nullptr, ImGuiWindowFlags_NoDecoration | ImGuiWindowFlags_NoMove | ImGuiWindowFlags_NoSavedSettings | ImGuiWindowFlags_NoBackground);
    glassRect(L.x, y, L.x + L.w, y + h, 22 * S, e); ImDrawList *d = ImGui::GetWindowDrawList();
    logo(L.x + 24 * S, y + 24 * S, 42 * S); text(d, fTitle, 19 * S, { L.x + 78 * S, y + 25 * S }, TXT, "CONSTA Shaders"); text(d, fText, 12.5f * S, { L.x + 78 * S, y + 48 * S }, WARN_C, T("Blocat", "Locked"));
    textC(d, fIcon, 22 * S, { L.x + L.w - 40 * S, y + 45 * S }, WARN_C, ICON_LOCK);
    ImGui::SetCursorScreenPos({ L.x + 24 * S, y + 88 * S }); note(ICON_SHIELD, locked.c_str(), WARN_C);
    ImGui::SetCursorScreenPos({ L.x + 24 * S, y + h - 64 * S }); if (button("lk", nullptr, T("Închide", "Close"), innerW)) setOpen(false);
    ImGui::End(); ImGui::PopStyleVar();
}

// ---------------- pagini ----------------
void App::tabHome() {
    caption(T("INTERFAȚĂ", "INTERFACE"));
    toggleRow("fpsov", ICON_GAUGE, T("Contor FPS", "FPS counter"), T("Mic, în colțul ecranului. Poziția din Setări.", "Small, in a screen corner. Position in Settings."), &set.fps);
    toggleRow("crs", ICON_CROSS, "Crosshair", T("Reglajele sunt în pagina Crosshair", "Adjust it on the Crosshair page"), &set.cross.on);
    gap(12); caption(T("UNELTE", "TOOLS"));
    float g = 10 * S, bw = (innerW - g) / 2; ImVec2 p = ImGui::GetCursorScreenPos();
    if (button("cmp2", ICON_COMPARE, T("Înainte / după", "Before / after"), bw, compare)) { compare = !compare; splitX = set.left ? 0.66f : 0.34f; }
    ImGui::SetCursorScreenPos(p + ImVec2(bw + g, 0)); if (button("shot", ICON_CAMERA, T("Captură curată", "Clean screenshot"), bw)) shotPending = true;
    gap(8); text(ImGui::GetWindowDrawList(), fText, 12.5f * S, ImGui::GetCursorScreenPos() + ImVec2(4 * S, 0), TXT3, T("Captura nu include meniul. Se salvează în Imagini › CONSTA Shaders.", "Screenshots never include the menu. Saved to Pictures › CONSTA Shaders.")); gap(30);
    char r[48]; snprintf(r, sizeof r, "%d s + %d s", set.benchSeconds, set.benchSeconds); caption("BENCHMARK", r);
    card(0);
    ImGui::SetCursorScreenPos(ImGui::GetCursorScreenPos() + ImVec2(12 * S, 0)); float iw = innerW; innerW -= 24 * S;
    ImGui::PushTextWrapPos(); ImDrawList *d = ImGui::GetWindowDrawList(); ImVec2 q = ImGui::GetCursorScreenPos();
    const char *desc = T("Stai pe loc într-un loc obișnuit. Rulează întâi cu shaderele tale, apoi fără, și îți arată cât costă.", "Stand still somewhere typical. It runs with your shaders, then without, and shows what they cost.");
    ImVec2 m = fText->CalcTextSizeA(13 * S, FLT_MAX, innerW, desc); d->AddText(fText, 13 * S, q, TXT2, desc, nullptr, innerW); ImGui::Dummy({ innerW, m.y + 12 * S }); ImGui::PopTextWrapPos();
    const char *len[] = { "15 s", "30 s", "60 s" }; int cur = set.benchSeconds == 15 ? 0 : set.benchSeconds == 60 ? 2 : 1;
    ImGui::SetCursorScreenPos(ImGui::GetCursorScreenPos() + ImVec2(12 * S, 0)); int nl = segmented("blen", len, nullptr, 3, cur, 38); if (nl != cur) { set.benchSeconds = nl == 0 ? 15 : nl == 1 ? 30 : 60; dirty(); }
    gap(10); ImGui::SetCursorScreenPos(ImGui::GetCursorScreenPos() + ImVec2(12 * S, 0));
    if (button("bench", benchPhase ? ICON_CLOSE : ICON_PLAY, benchPhase ? T("Oprește benchmark-ul", "Stop the benchmark") : T("Pornește benchmark-ul", "Start the benchmark"), innerW, !benchPhase)) { if (benchPhase) { benchPhase = 0; toast(T("Benchmark oprit", "Benchmark stopped")); } else startBench(); }
    if (bench.done) {
        gap(12); ImVec2 o = ImGui::GetCursorScreenPos() + ImVec2(12 * S, 0); d = ImGui::GetWindowDrawList(); float c2 = innerW / 3;
        const char *lab[3] = { T("Cu shadere", "With shaders"), T("Fără", "Without"), T("Diferență", "Difference") }; char v[3][32], s2[3][40];
        snprintf(v[0], 32, "%.0f FPS", bench.fpsOn); snprintf(v[1], 32, "%.0f FPS", bench.fpsOff); float dp = bench.fpsOff > 0 ? (bench.fpsOn / bench.fpsOff - 1) * 100 : 0; snprintf(v[2], 32, "%+.1f%%", dp);
        snprintf(s2[0], 40, "1%% low %.0f", bench.lowOn); snprintf(s2[1], 40, "1%% low %.0f", bench.lowOff); snprintf(s2[2], 40, "%s", std::fabs(dp) < 2 ? T("în marja de eroare", "within noise") : "");
        for (int i = 0; i < 3; i++) { text(d, fText, 12 * S, o + ImVec2(i * c2, 0), TXT3, lab[i]); text(d, fTitle, 20 * S, o + ImVec2(i * c2, 17 * S), i == 2 ? (dp < -5 ? WARN_C : OK_C) : TXT, v[i]); text(d, fText, 12 * S, o + ImVec2(i * c2, 44 * S), TXT3, s2[i]); }
        ImGui::Dummy({ innerW, 62 * S });
    }
    innerW = iw; endCard();
}

void App::lookCard(int i, float x, float y, float w, float h) {
    ImGui::PushID(i); ImDrawList *d = ImGui::GetWindowDrawList(); bool slot = i >= kLookCount, used = lookValid(set, i), sel = set.state.look == i && used; int s = i - kLookCount;
    ImGui::SetCursorScreenPos({ x, y }); bool click = ImGui::InvisibleButton("c", { w, h }), hov = ImGui::IsItemHovered();
    float a = anim("h", hov ? 1.0f : 0.0f), q = anim("s", sel ? 1.0f : 0.0f, 14), th = h - 32 * S; ImVec2 A = { x, y }, B = { x + w, y + h };
    d->AddRectFilled(A, B, white(0.055f + 0.05f * a + 0.05f * q), 14 * S);
    if (used) {
        int col = i % Renderer::kThumbCols, row = i / Renderer::kThumbCols; float z = 0.035f * a;
        float cw = 1.0f / Renderer::kThumbCols, ch = 1.0f / Renderer::kThumbRows, e = 1.0f / (Renderer::kThumbW * Renderer::kThumbCols);
        d->AddImageRounded((ImTextureID)render.thumbView(), A, { x + w, y + th }, { (col + z) * cw + e, (row + z) * ch + e }, { (col + 1 - z) * cw - e, (row + 1 - z) * ch - e }, IM_COL32_WHITE, 14 * S, ImDrawFlags_RoundCornersTop);
    } else textC(d, fIcon, 22 * S, { x + w / 2, y + th / 2 + 4 * S }, TXT3, ICON_BOOK);
    char nm[48]; if (slot) snprintf(nm, sizeof nm, T("Al meu %d", "Mine %d"), s + 1); else snprintf(nm, sizeof nm, "%s", kLooks[i].name);
    text(d, fText, 13.5f * S, { x + 12 * S, y + th + 7.5f * S }, sel || hov ? TXT : TXT2, nm);
    if (q > 0.01f) {
        int v0 = d->VtxBuffer.Size; d->AddRect(A, B, IM_COL32_WHITE, 14 * S, 0, 2.2f * S);
        recolor(d, v0, [&](ImVec2 p, float al) { float t = std::clamp((p.x - x) / w, 0.0f, 1.0f); ImU32 c = mix(IM_COL32(40, 150, 255, 255), IM_COL32(124, 122, 250, 255), t); return (c & 0x00FFFFFF) | ((ImU32)(255 * al * q) << 24); });
        d->AddCircleFilled({ x + w - 16 * S, y + th + 15 * S }, 8 * S * q, blue(), 20); textC(d, fIcon, 11 * S, { x + w - 16 * S, y + th + 15 * S }, white(q), ICON_CHECK);
    } else if (slot && used && hov) textC(d, fIcon, 14 * S, { x + w - 16 * S, y + th + 15 * S }, confirmSlot == s ? RED_C : TXT2, ICON_TRASH);
    if (click) {
        bool trash = slot && used && !sel && in.mx > x + w - 32 * S && in.my > y + th;
        if (trash) { if (confirmSlot == s) { set.slotUsed[s] = false; confirmSlot = -1; dirty(); } else { confirmSlot = s; confirmT = 2.5f; } }
        else if (used) selectLook(i);
        else { set.slots[s] = compose(lookParams(set, set.state.look), set.state.intensity, set.state.adjust, false); set.slotUsed[s] = true; set.state = { i, 1.0f, {} }; dirty(); toast(T("Look salvat", "Look saved"), nm); }
    }
    ImGui::PopID();
}

void App::tabLooks() {
    char r[40]; snprintf(r, sizeof r, set.english ? "%d looks · live preview" : "%d look-uri · imagini live", kLookCount - 1); caption(T("LOOK-URI", "LOOKS"), r);
    ImVec2 p = ImGui::GetCursorScreenPos(); float g = 10 * S, w = (innerW - g) / 2, h = w * 9 / 16 + 32 * S;
    for (int i = 0; i < kLookCount; i++) lookCard(i, p.x + (i % 2) * (w + g), p.y + (i / 2) * (h + g), w, h);
    ImGui::SetCursorScreenPos(p); ImGui::Dummy({ innerW, ((kLookCount + 1) / 2) * (h + g) }); gap(8);
    caption(T("LOOK-URILE MELE", "MY LOOKS"), T("Loc liber = salvezi ce vezi acum", "Empty slot saves what you see"));
    p = ImGui::GetCursorScreenPos(); w = (innerW - 2 * g) / 3; h = w * 9 / 16 + 32 * S;
    for (int i = 0; i < kSlotCount; i++) lookCard(kLookCount + i, p.x + i * (w + g), p.y, w, h);
    ImGui::SetCursorScreenPos(p); ImGui::Dummy({ innerW, h }); gap(16);
    caption(T("TRIMITE-L PRIETENILOR", "SHARE WITH FRIENDS"));
    float bw = (innerW - g) / 2; p = ImGui::GetCursorScreenPos();
    if (button("cp", ICON_COPY, T("Copiază codul", "Copy code"), bw)) { if (clipboardSet) clipboardSet(encodeShare(compose(lookParams(set, set.state.look), set.state.intensity, set.state.adjust, false))); toast(T("Cod copiat", "Code copied"), T("Trimite-l pe Discord", "Paste it on Discord")); }
    ImGui::SetCursorScreenPos(p + ImVec2(bw + g, 0));
    if (button("ps", ICON_PASTE, T("Lipește un cod", "Paste a code"), bw)) {
        Params q; if (clipboardGet && decodeShare(clipboardGet(), q)) { set.state = { 0, 1.0f, q }; set.on = true; dirty(); toast(T("Look primit", "Look applied"), T("Îl poți salva la „Look-urile mele”", "Save it under My looks")); }
        else toast(T("Codul nu e valid", "That code is not valid"), T("Copiază tot codul, de la CS1", "Copy the whole code, from CS1"));
    }
}

void App::tabImage() {
    const char *nm = set.state.look < kLookCount ? kLooks[set.state.look].name : T("Al meu", "Mine");
    if (set.state.look > 0) { card(0); std::string l = std::string(T("Intensitate ", "Intensity ")) + nm; slider("int", l.c_str(), &set.state.intensity, 0, 1, 1, F_Percent); endCard(); }
    struct G { const char *ro, *en; int a, b; }; static const G gs[] = { { "LUMINĂ", "LIGHT", P_Exposure, P_Fade }, { "CULOARE", "COLOUR", P_Temperature, P_Split }, { "DETALIU ȘI FILM", "DETAIL AND FILM", P_Clarity, P_Grain } };
    for (const G &g : gs) {
        int ch = 0; for (int i = g.a; i <= g.b; i++) ch += std::fabs(set.state.adjust[i]) > 0.004f;
        char r[40]; snprintf(r, sizeof r, set.english ? "%d changed" : ch == 1 ? "%d modificat" : "%d modificate", ch); caption(T(g.ro, g.en), ch ? r : nullptr);
        card(0); for (int i = g.a; i <= g.b; i++) slider(kParams[i].key, set.english ? kParams[i].en : kParams[i].ro, &set.state.adjust[i], kParams[i].min < 0 ? -1.0f : 0.0f, 1, 0); endCard();
    }
    caption(T("NOPȚI", "NIGHTS"));
    toggleRow("night", ICON_MOON, T("Nopți mai luminoase", "Brighter nights"), T("Doar când e întuneric; ziua nu schimbă nimic", "Only when it is dark; daytime stays the same"), &set.night, !set.fair, set.fair ? T("Limită fair-play", "Fair-play limit") : nullptr);
    if (set.fair) note(ICON_SHIELD, T("Oprite cât e pornită „Limită fair-play” (Setări). Pe multe servere, nopțile luminate sunt considerate avantaj în PvP.", "Off while “Fair-play limit” is on (Settings). Many servers treat brighter nights as a PvP advantage."), WARN_C);
    else { card(0); slider("nstr", T("Cât de mult", "How much"), &set.nightStrength, 0, 1, 0.6f, F_Percent, set.night); endCard(); }
    gap(set.fair ? 16 : 0);
    if (button("rs", ICON_RESET, T("Resetează reglajele", "Reset adjustments"), innerW, false, !set.state.adjust.neutral())) { set.state.adjust = {}; dirty(); }
    gap(10); text(ImGui::GetWindowDrawList(), fText, 12.5f * S, ImGui::GetCursorScreenPos() + ImVec2(4 * S, 0), TXT3, T("Dublu click: valoarea inițială. Shift: reglaj fin.", "Double-click to reset. Hold Shift for fine control.")); gap(18);
}

void App::tabWorld() {
    struct F { int fx; const char *icon, *ro, *en, *sro, *sen; };
    struct G { const char *ro, *en; F f[5]; int n; };
    static const G gs[] = {
        { "CER ȘI VREME", "SKY AND WEATHER", { { FX_Clouds, ICON_CLOUD, "Fără nori", "No clouds", "Cer complet senin", "Completely clear sky" }, { FX_Rain, ICON_RAIN, "Fără ploaie", "No rain", "Vremea rămâne, picăturile dispar", "Weather stays, drops are gone" },
            { FX_Lightning, ICON_BOLT, "Fără fulgere", "No lightning", "Fără flash-uri noaptea", "No flashes at night" } }, 3 },
        { "ATMOSFERĂ", "ATMOSPHERE", { { FX_Fog, ICON_SMOKE, "Fără ceață", "No fog", "Din joc: ceața din depărtare și negura", "In-game: distance fog and mist" }, { FX_Rays, ICON_RAYS, "Fără raze de lumină", "No light rays", "Razele soarelui prin aer", "Sun rays through the air" },
            { FX_Puddles, ICON_PUDDLE, "Fără bălți", "No puddles", "Asfaltul ud rămâne, bălțile nu", "Wet roads stay, puddles go" }, { FX_HeatHaze, ICON_HEAT, "Fără aer tremurat", "No heat haze", "Tremurul de căldură de pe asfalt", "Heat shimmer over roads" },
            { FX_Smoke, ICON_WIND, "Fără fum", "No smoke", "Unele servere îl interzic", "Some servers forbid it" } }, 5 },
        { "LUMINI", "LIGHTS", { { FX_Halos, ICON_HALO, "Fără halouri", "No halos", "Cercurile din jurul felinarelor", "Rings around street lamps" }, { FX_Glow, ICON_GLOW, "Fără strălucirile din joc", "No game glows", "Strălucirea becurilor și a obiectelor", "Glow of lamps and objects" },
            { FX_Cones, ICON_RAYS, "Fără conuri de lumină", "No light cones", "Conurile felinarelor și ale farurilor prin aer", "Lamp and headlight beams in the air" } }, 3 },
        { "LUPTĂ", "COMBAT", { { FX_Blood, ICON_BLOOD, "Fără sânge", "No blood", "Ascunde stropii și petele", "Hides splashes and stains" } }, 1 },
    };
    caption(T("ANTI-CEAȚĂ", "FOG FILTER"), T("Merge acum, pe orice server", "Works now, on any server"));
    card(0); slider("haze", T("Scoate ceața și voalul", "Remove fog and haze"), &set.dehaze, 0, 1, 0, F_Percent); endCard();
    if (set.fair && set.dehaze > 0.5f) { note(ICON_SHIELD, T("„Limită fair-play” îl ține la 50%. O poți opri din Setări.", "“Fair-play limit” holds it at 50%. You can turn it off in Settings."), WARN_C); gap(14); }
    int av = 0; for (auto &f : fx) av += f.available;
    if (!av) { note(ICON_SEARCH, T("Aceste opțiuni se activează pe rând, după ce fiecare efect e găsit și testat în GTA. Până atunci apar „În pregătire”.", "These unlock one by one, once each effect is found and tested in GTA. Until then they show “Coming soon”."), ACC); gap(14); }
    for (const G &g : gs) {
        int on = 0; for (int i = 0; i < g.n; i++) on += set.fx[g.f[i].fx] && fx[g.f[i].fx].available;
        char r[40]; snprintf(r, sizeof r, set.english ? "%d of %d on" : "%d din %d pornite", on, g.n); caption(T(g.ro, g.en), r);
        for (int i = 0; i < g.n; i++) {
            const F &f = g.f[i]; toggleRow(kFxKeys[f.fx], f.icon, T(f.ro, f.en), T(f.sro, f.sen), &set.fx[f.fx], fx[f.fx].available, fx[f.fx].available ? nullptr : T("În pregătire", "Coming soon"));
            if (f.fx == FX_Fog && set.fx[FX_Fog] && fx[FX_Fog].available) {
                card(0); slider("fogleft", T("Ceață rămasă", "Fog left"), &set.fog, 0, 1, 0, F_Percent); endCard();
                if (set.fair && set.fog < 0.5f) { note(ICON_SHIELD, T("„Limită fair-play” lasă cel puțin 50% din ceață. O poți opri din Setări.", "“Fair-play limit” keeps at least 50% of the fog. You can turn it off in Settings."), WARN_C); gap(10); }
            }
        }
        gap(10);
    }
    caption(T("LUMINILE STRĂZII", "STREET LIGHTS"), T("Valorile fiecărei lumini din joc", "Each game light's own values"));
    card(0);
    slider("lampb", T("Puterea felinarelor", "Street lamp strength"), &set.lampBright, 0, 2, 1, F_Percent);
    { ImVec2 p = ImGui::GetCursorScreenPos(); text(ImGui::GetWindowDrawList(), fText, 14 * S, p + ImVec2(12 * S, 11 * S), TXT, T("Culoarea felinarelor", "Street lamp colour"));
      unsigned cols[7] = { kLampTints[0], kLampTints[1], kLampTints[2], kLampTints[3], kLampTints[4], kLampTints[5], 0xFF2A8CFF }; int cur = set.lampTint < 0 ? 6 : set.lampTint;
      if (swatches("lampt", cols, 7, &cur)) set.lampTint = cur == 6 ? -1 : cur; }
    if (set.lampTint >= 0) slider("lampts", T("Cât de puternică", "Colour strength"), &set.lampTintStrength, 0, 1, 0.8f, F_Percent);
    slider("emerg", T("Girofaruri (poliție, ambulanță)", "Emergency lights"), &set.emergency, 0, 3, 1, F_Percent);
    endCard();
    { bool all = set.lampScope == 1; if (toggleRow("lampall", ICON_LIGHT, T("Toate luminile", "All lights"), T("Puterea și culoarea se aplică și la mașini și clădiri", "Strength and colour also apply to cars and buildings"), &all)) set.lampScope = all ? 1 : 0; }
    card(0); slider("shlift", T("Umbre mai deschise", "Lighter shadows"), &set.shadowLift, 0, 1, 0, F_Percent, !set.fair); endCard();
    if (set.fair && set.shadowLift > 0) { note(ICON_SHIELD, T("„Limită fair-play” oprește umbrele mai deschise. O poți opri din Setări.", "“Fair-play limit” blocks lighter shadows. You can turn it off in Settings."), WARN_C); gap(10); }
    if (lightsChanged(set) && button("lampr", ICON_RESET, T("Luminile ca în joc", "Reset the lights"), innerW)) { set.lampBright = set.emergency = 1; set.lampTint = -1; set.lampScope = 0; dirty(); }
    gap(16);
    caption(T("DRUMURI ȘI IMAGINE", "ROADS AND IMAGE"), T("Valorile jocului", "The game's own values"));
    card(0);
    slider("wet", T("Drumuri ude", "Wet roads"), &set.wetRoads, 0, 2, 1, F_Percent);
    slider("ao", T("Umbre de contact (AO)", "Contact shadows (AO)"), &set.ao, 0, 2, 1, F_Percent);
    endCard();
    toggleRow("adapt", ICON_SUN, T("Fără adaptarea ochiului", "No eye adaptation"), T("Lumina nu se mai schimbă la ieșirea din tunel", "Brightness stops shifting when leaving tunnels"), &set.adaptLock);
    gap(16);
    caption(T("CERUL", "SKY"), T("Valorile cerului din joc", "The game's own sky values"));
    card(0);
    slider("skyb", T("Luminozitatea cerului", "Sky brightness"), &set.skyBright, 0, 2, 1, F_Percent);
    { ImVec2 p = ImGui::GetCursorScreenPos(); text(ImGui::GetWindowDrawList(), fText, 14 * S, p + ImVec2(12 * S, 11 * S), TXT, T("Nuanța cerului", "Sky tint"));
      unsigned cols[6] = { kSkyTints[0], kSkyTints[1], kSkyTints[2], kSkyTints[3], kSkyTints[4], 0xFF808080 }; int cur = set.skyTint < 0 ? 5 : set.skyTint;
      if (swatches("skyt", cols, 6, &cur)) set.skyTint = cur == 5 ? -1 : cur; }
    if (set.skyTint >= 0) slider("skyts", T("Cât de puternică", "Tint strength"), &set.skyTintStrength, 0, 1, 0.35f, F_Percent);
    slider("sung", T("Strălucirea soarelui", "Sun glow"), &set.sunGlow, 0, 3, 1, F_Percent);
    slider("sund", T("Discul soarelui", "Sun disc"), &set.sunDisc, 0, 3, 1, F_Percent);
    slider("moon", T("Luna", "Moon"), &set.moon, 0, 3, 1, F_Percent);
    slider("stars", T("Stelele", "Stars"), &set.stars, 0, 4, 1, F_Percent);
    endCard();
    if (skyChanged(set) && button("skyr", ICON_RESET, T("Cerul ca în joc", "Reset the sky"), innerW)) { set.skyBright = set.sunGlow = set.sunDisc = set.moon = set.stars = 1; set.skyTint = -1; dirty(); }
    if (devPanel) { gap(6); devPanel(*this); }
    if (devValues) { gap(16); devValues(*this); }
}

void App::tabCross() {
    Crosshair &c = set.cross;
    toggleRow("con", ICON_CROSS, T("Crosshair", "Crosshair"), T("Desenat peste joc, în centrul ecranului", "Drawn over the game, in the screen centre"), &c.on);
    note(ICON_WARN, T("Pe unele servere, crosshair-ul e considerat avantaj. Verifică regulile înainte să-l folosești.", "Some servers treat a crosshair as an advantage. Check the rules before using it."), WARN_C); gap(16);
    caption(T("STIL", "STYLE"));
    const char *st[] = { T("Punct", "Dot"), T("Cruce", "Cross"), T("Cerc", "Circle"), T("Cruce + punct", "Cross + dot") };
    int ns = segmented("cst", st, nullptr, 4, c.style, 40); if (ns != c.style) { c.style = ns; dirty(); } gap(10);
    toggleRow("cout", ICON_LAYERS, T("Contur", "Outline"), T("Margine închisă, se vede și pe fundal deschis", "Dark edge, stays visible on bright backgrounds"), &c.outline); gap(6);
    caption(T("MĂRIME", "SIZE"));
    card(0);
    slider("csz", T("Mărime", "Size"), &c.size, 1, 30, 8, F_Px); slider("cth", T("Grosime", "Thickness"), &c.thick, 0.5f, 8, 2, F_Px1);
    slider("cgp", T("Spațiu în centru", "Centre gap"), &c.gap, 0, 20, 3, F_Px); slider("cop", T("Opacitate", "Opacity"), &c.opacity, 0.1f, 1, 1, F_Percent);
    endCard();
    caption(T("CULOARE", "COLOUR")); card(0); ImVec2 p = ImGui::GetCursorScreenPos(); text(ImGui::GetWindowDrawList(), fText, 14 * S, p + ImVec2(12 * S, 11 * S), TXT, T("Culoare", "Colour")); swatches("ccol", kCrossColors, 6, &c.color); endCard();
}

void App::tabSettings() {
    caption(T("TASTE", "KEYS"));
    keyRow(B_Menu, T("Deschide meniul", "Open the menu"), T("Oricând, în joc", "Any time in game"));
    keyRow(B_Power, T("Pornit / oprit", "On / off"), T("Oprește tot dintr-o apăsare", "Turns everything off at once"));
    keyRow(B_Next, T("Look-ul următor", "Next look"), T("Fără să deschizi meniul", "Without opening the menu"));
    keyRow(B_Hold, T("Ține apăsat pentru original", "Hold for original"), T("Vezi imaginea fără shadere", "See the picture without shaders"));
    keyRow(B_Shot, T("Captură curată", "Clean screenshot"), T("Fără meniu, în Imagini › CONSTA Shaders", "No menu, saved to Pictures › CONSTA Shaders"));
    keyRow(B_Cross, T("Crosshair pornit / oprit", "Crosshair on / off"), T("Îl arăți doar când ai nevoie", "Show it only when you need it"));
    text(ImGui::GetWindowDrawList(), fText, 12.5f * S, ImGui::GetCursorScreenPos() + ImVec2(4 * S, 0), TXT3, T("Esc anulează. Backspace șterge tasta.", "Esc cancels. Backspace clears the key.")); gap(30);
    caption(T("MENIU", "MENU"));
    const char *lang[] = { "Română", "English" }; int l = segmented("lang", lang, nullptr, 2, set.english, 40); if (l != (int)set.english) { set.english = l; dirty(); } gap(8);
    const char *side[] = { T("În stânga", "Left side"), T("În dreapta", "Right side") }; int sd = segmented("side", side, nullptr, 2, set.left ? 0 : 1, 40); if ((sd == 0) != set.left) { set.left = sd == 0; dirty(); } gap(8);
    const char *sz[] = { T("Mic", "Small"), T("Normal", "Normal"), T("Mare", "Large") }; int cur = set.scale < 0.95f ? 0 : set.scale > 1.1f ? 2 : 1, z = segmented("size", sz, nullptr, 3, cur, 40); if (z != cur) { set.scale = z == 0 ? 0.85f : z == 1 ? 1.0f : 1.2f; dirty(); } gap(8);
    card(0); slider("pop", T("Opacitatea meniului", "Menu opacity"), &set.panelOpacity, 0.4f, 1, 0.9f, F_Percent); endCard();
    caption(T("CONTOR FPS", "FPS COUNTER"));
    toggleRow("fpsov2", ICON_GAUGE, T("Contor FPS", "FPS counter"), T("FPS, 1% low și timpul unui cadru", "FPS, 1% low and frame time"), &set.fps);
    const char *pos[] = { T("Stânga sus", "Top left"), T("Dreapta sus", "Top right"), T("Stânga jos", "Bottom left"), T("Dreapta jos", "Bottom right") };
    int np = segmented("fpos", pos, nullptr, 4, set.fpsPos, 40); if (np != set.fpsPos) { set.fpsPos = np; dirty(); } gap(8);
    card(0); slider("fop", T("Opacitatea fundalului", "Background opacity"), &set.fpsOpacity, 0, 1, 0.55f, F_Percent); endCard();
    caption(T("PE SERVERE", "ON SERVERS"));
    toggleRow("fair", ICON_SHIELD, T("Limită fair-play", "Fair-play limit"), T("Nu luminează excesiv zonele întunecate", "Keeps dark areas from being over-lit"), &set.fair); gap(4);
    note(ICON_WARN, T("Fiecare server își face regulile lui. Dacă unul nu permite shadere, oprește-le înainte să intri.", "Every server sets its own rules. If one does not allow shaders, turn them off before you join."), WARN_C); gap(14);
    char v[96]; snprintf(v, sizeof v, "CONSTA Shaders %s", version); text(ImGui::GetWindowDrawList(), fText, 12.5f * S, ImGui::GetCursorScreenPos() + ImVec2(4 * S, 0), TXT3, v); gap(20);
}

// ---------------- straturi peste joc ----------------
void App::drawCompare(float a) {
    ImGuiIO &io = ImGui::GetIO(); float W = io.DisplaySize.x, H = io.DisplaySize.y, x = splitX * W; Layout L = layout(W, H, set.scale, set.left);
    ImGui::SetNextWindowPos({ x - 26 * S, 0 }); ImGui::SetNextWindowSize({ 52 * S, H }); ImGui::Begin("##split", nullptr, ImGuiWindowFlags_NoDecoration | ImGuiWindowFlags_NoMove | ImGuiWindowFlags_NoBackground | ImGuiWindowFlags_NoSavedSettings);
    ImGui::SetCursorScreenPos({ x - 22 * S, 0 }); ImGui::InvisibleButton("drag", { 44 * S, H });
    if (ImGui::IsItemActive()) splitX = std::clamp(in.mx / W, set.left ? (L.x + L.w + 30 * S) / W : 0.04f, set.left ? 0.96f : (L.x - 30 * S) / W);
    ImGui::End(); ImDrawList *d = ImGui::GetBackgroundDrawList(); float cy = H / 2;
    d->AddRectFilled({ x - 1.5f * S, 0 }, { x + 1.5f * S, H }, white(0.95f * a)); d->AddCircleFilled({ x, cy + 2 * S }, 23 * S, rgba(0, 0, 0, 0.25f * a), 40); d->AddCircleFilled({ x, cy }, 22 * S, white(a), 40);
    textC(d, fIcon, 18 * S, { x - 8 * S, cy }, rgba(20, 24, 40, a), ICON_LEFT); textC(d, fIcon, 18 * S, { x + 8 * S, cy }, rgba(20, 24, 40, a), ICON_RIGHT);
    for (int i = 0; i < 2; i++) { const char *t = i ? T("După", "After") : T("Înainte", "Before"); ImVec2 m = measure(fTitle, 15 * S, t); float bx = i ? x + 18 * S : x - 18 * S - m.x - 24 * S, by = H - 74 * S; d->AddRectFilled({ bx, by }, { bx + m.x + 24 * S, by + 34 * S }, rgba(10, 12, 20, 0.72f * a), 17 * S); text(d, fTitle, 15 * S, { bx + 12 * S, by + (34 * S - m.y) / 2 }, white(a), t); }
}

void App::drawToast() {
    if (toastA <= 0.01f) return;
    ImDrawList *d = ImGui::GetForegroundDrawList(); float W = ImGui::GetIO().DisplaySize.x, a = toastA; ImVec2 m = measure(fTitle, 16 * S, toastText.c_str()), n = measure(fText, 13 * S, toastSub.c_str());
    float w = std::max(m.x, n.x) + 44 * S, h = (toastSub.empty() ? 44 : 62) * S, x = (W - w) / 2, y = (benchPhase ? 92 : 28) * S - (1 - a) * 18 * S;
    d->AddRectFilled({ x, y }, { x + w, y + h }, rgba(13, 15, 26, 0.88f * a), 18 * S); d->AddRect({ x, y }, { x + w, y + h }, white(0.18f * a), 18 * S);
    text(d, fTitle, 16 * S, { x + (w - m.x) / 2, y + (toastSub.empty() ? (h - m.y) / 2 : 11 * S) }, white(a), toastText.c_str()); if (!toastSub.empty()) text(d, fText, 13 * S, { x + (w - n.x) / 2, y + 35 * S }, rgba(200, 202, 214, a), toastSub.c_str());
}

void App::drawCrosshair() {
    const Crosshair &c = set.cross; ImGuiIO &io = ImGui::GetIO(); ImDrawList *d = ImGui::GetBackgroundDrawList();
    float k = std::max(0.5f, io.DisplaySize.y / 1080.0f), cx = std::floor(io.DisplaySize.x / 2), cy = std::floor(io.DisplaySize.y / 2);
    float t = std::max(1.0f, c.thick * k), sz = c.size * k, g = c.gap * k, o = std::max(1.0f, k);
    ImU32 col = (kCrossColors[c.color] & 0x00FFFFFF) | ((ImU32)(c.opacity * 255) << 24), out = rgba(0, 0, 0, 0.75f * c.opacity);
    auto rect = [&](float x0, float y0, float x1, float y1) { if (c.outline) d->AddRectFilled({ x0 - o, y0 - o }, { x1 + o, y1 + o }, out); d->AddRectFilled({ x0, y0 }, { x1, y1 }, col); };
    auto dot = [&](float r) { if (c.outline) d->AddCircleFilled({ cx + 0.5f, cy + 0.5f }, r + o, out, 20); d->AddCircleFilled({ cx + 0.5f, cy + 0.5f }, r, col, 20); };
    if (c.style == 1 || c.style == 3) { float h = t / 2; rect(cx - h + 0.5f, cy - g - sz, cx + h + 0.5f, cy - g); rect(cx - h + 0.5f, cy + 1 + g, cx + h + 0.5f, cy + 1 + g + sz); rect(cx - g - sz, cy - h + 0.5f, cx - g, cy + h + 0.5f); rect(cx + 1 + g, cy - h + 0.5f, cx + 1 + g + sz, cy + h + 0.5f); }
    if (c.style == 3) dot(std::max(1.0f, t * 0.75f));
    if (c.style == 0) dot(std::max(t, sz * 0.25f));
    if (c.style == 2) { float r = g + sz * 0.5f + t; if (c.outline) { d->AddCircle({ cx + 0.5f, cy + 0.5f }, r, out, 48, t + 2 * o); } d->AddCircle({ cx + 0.5f, cy + 0.5f }, r, col, 48, t); }
}

void App::drawFps() {
    ImGuiIO &io = ImGui::GetIO(); ImDrawList *d = ImGui::GetForegroundDrawList(); float W = io.DisplaySize.x, H = io.DisplaySize.y, m = 16 * S;
    char a[24], b[64]; snprintf(a, sizeof a, "%.0f", fps); snprintf(b, sizeof b, "1%% low %.0f  ·  %.1f ms", low1, fps > 0 ? 1000 / fps : 0);
    ImVec2 ma = measure(fTitle, 22 * S, a), mf = measure(fText, 12 * S, "FPS"), mb = measure(fText, 12 * S, b); float w = std::max(ma.x + mf.x + 6 * S, mb.x) + 28 * S, h = 60 * S;
    float x = set.fpsPos & 1 ? W - m - w : m, y = set.fpsPos & 2 ? H - m - h : m;
    if (set.fpsOpacity > 0.01f) { d->AddRectFilled({ x, y }, { x + w, y + h }, rgba(13, 15, 26, set.fpsOpacity * 0.9f), 14 * S); d->AddRect({ x, y }, { x + w, y + h }, white(0.16f * set.fpsOpacity), 14 * S); }
    ImU32 c = fps >= 60 ? IM_COL32(110, 222, 140, 255) : fps >= 30 ? WARN_C : RED_C;
    text(d, fTitle, 22 * S, { x + 14 * S, y + 7 * S }, c, a); text(d, fText, 12 * S, { x + 14 * S + ma.x + 5 * S, y + 17 * S }, TXT2, "FPS"); text(d, fText, 12 * S, { x + 14 * S, y + 36 * S }, TXT2, b);
}

void App::drawBench() {
    ImDrawList *d = ImGui::GetForegroundDrawList(); float W = ImGui::GetIO().DisplaySize.x, w = 360 * S, h = 56 * S, x = (W - w) / 2, y = 24 * S, total = (float)set.benchSeconds;
    d->AddRectFilled({ x, y }, { x + w, y + h }, rgba(13, 15, 26, 0.9f), 16 * S); d->AddRect({ x, y }, { x + w, y + h }, white(0.18f), 16 * S);
    char t[96]; snprintf(t, sizeof t, "%s  ·  %.0f s", benchPhase == 1 ? T("Benchmark: cu shadere", "Benchmark: with shaders") : T("Benchmark: fără shadere", "Benchmark: without shaders"), std::max(0.0f, total - benchT));
    text(d, fTitle, 14.5f * S, { x + 16 * S, y + 10 * S }, TXT, t);
    float p = std::clamp(((benchPhase - 1) * total + benchT) / (2 * total), 0.0f, 1.0f); d->AddRectFilled({ x + 16 * S, y + 38 * S }, { x + w - 16 * S, y + 43 * S }, white(0.14f), 3 * S);
    gradientH(d, { x + 16 * S, y + 38 * S }, { x + 16 * S + (w - 32 * S) * p, y + 43 * S }, blue(), indigo(), 3 * S);
}

// ---------------- benchmark ----------------
static void summarize(std::vector<float> &dt, float &avg, float &low) {
    avg = low = 0; if (dt.size() < 10) return; double s = 0; for (float v : dt) s += v; avg = (float)(dt.size() / s);
    std::sort(dt.begin(), dt.end()); size_t n = std::max<size_t>(1, dt.size() / 100); double w = 0; for (size_t i = dt.size() - n; i < dt.size(); i++) w += dt[i]; low = (float)(n / w); // media celor mai lente 1% cadre
}
void App::startBench() { benchPhase = 1; benchT = 0; benchDt.clear(); setOpen(false); toast(T("Benchmark pornit", "Benchmark started"), T("Stai pe loc până se termină", "Stay still until it finishes"), 2.5f); }
void App::stepBench() {
    if (!benchPhase) return;
    benchT += in.dt; if (benchT > 2.0f) benchDt.push_back(in.dt); // primele 2 secunde: trecerea de la o stare la alta
    if (benchT < set.benchSeconds) return;
    float a, l; summarize(benchDt, a, l); benchDt.clear(); benchT = 0;
    if (benchPhase == 1) { bench.fpsOn = a; bench.lowOn = l; benchPhase = 2; return; }
    bench.fpsOff = a; bench.lowOff = l; bench.done = true; benchPhase = 0;
    char b[96]; float dp = bench.fpsOff > 0 ? (bench.fpsOn / bench.fpsOff - 1) * 100 : 0; snprintf(b, sizeof b, set.english ? "%.0f FPS with, %.0f without (%+.1f%%)" : "%.0f FPS cu, %.0f fără (%+.1f%%)", bench.fpsOn, bench.fpsOff, dp);
    toast(T("Benchmark gata", "Benchmark done"), b, 6);
}

// ---------------- un cadru ----------------
bool App::frame(ID3D11Texture2D *backbuffer, const Input &input) {
    if (!ig) return false;
    in = input; in.dt = std::clamp(in.dt, 0.0005f, 0.25f); time += in.dt; float dt = std::min(in.dt, 0.1f); in.dt = dt;
    fps = fps > 0 ? fps + (1 / input.dt - fps) * std::min(1.0f, dt * 3) : 1 / input.dt;
    dts[dtN++ & 511] = input.dt; if ((lowT -= dt) <= 0) { lowT = 0.5f; int n = std::min(dtN, 512); std::vector<float> v(dts, dts + n); std::sort(v.begin(), v.end()); int k = std::max(1, n / 100); double w = 0; for (int i = n - k; i < n; i++) w += v[i]; low1 = (float)(k / w); }
    if (!locked.empty()) { // fara licenta: doar mesajul, jocul ramane neatins
        if (hit(set.binds[B_Menu])) setOpen(!open); else if (open && in.pressed[0x1B]) setOpen(false);
        openA += ((open ? 1.0f : 0.0f) - openA) * (1 - std::exp(-14 * dt)); if (!open && openA < 0.01f) openA = 0;
        if (openA <= 0) return false;
        if (!render.begin(backbuffer)) return false;
        render.grade({}, -1, time, false); render.glass();
        ImGui::SetCurrentContext(ig); ImGuiIO &io = ImGui::GetIO(); io.DisplaySize = { (float)render.width(), (float)render.height() }; io.DeltaTime = dt;
        io.AddMousePosEvent(in.mx, in.my); io.AddMouseButtonEvent(0, in.down[1]); io.MouseDrawCursor = open;
        render.bindOutput(); ImGui_ImplDX11_NewFrame(); ImGui::NewFrame(); drawLocked(openA); ImGui::Render(); render.bindOutput(); ImGui_ImplDX11_RenderDrawData(ImGui::GetDrawData()); render.end();
        return open;
    }
    if (capture >= 0) { // asteptam o tasta noua
        for (int k = 4; k < 256; k++) if (in.pressed[k]) {
            if (k >= 0x10 && k <= 0x12) continue; if (k >= 0xA0 && k <= 0xA5) continue; if (k == 0x5B || k == 0x5C) continue;
            if (k == 0x1B) { capture = -1; break; }
            if (k == 0x08) { if (capture != B_Menu) set.binds[capture] = {}; capture = -1; dirty(); break; }
            KeyBind n = { k, in.down[0x11], in.down[0x10], in.down[0x12] };
            for (int b = 0; b < B_COUNT; b++) if (b != capture && set.binds[b] == n) { if (b == B_Menu) { n.vk = 0; toast(T("Tasta deschide deja meniul", "That key already opens the menu")); } else set.binds[b] = {}; }
            if (n.vk) { set.binds[capture] = n; dirty(); } capture = -1; break;
        }
    } else {
        if (hit(set.binds[B_Menu])) { if (benchPhase) { benchPhase = 0; toast(T("Benchmark oprit", "Benchmark stopped")); } setOpen(!open); set.welcome = false; dirty(); } else if (open && in.pressed[0x1B]) setOpen(false);
        if (hit(set.binds[B_Power])) { set.on = !set.on; dirty(); toast(set.on ? T("Shadere pornite", "Shaders on") : T("Shadere oprite", "Shaders off"), set.on && set.state.look < kLookCount ? kLooks[set.state.look].name : ""); }
        if (hit(set.binds[B_Next])) { int i = set.state.look; do i = (i + 1) % lookTotal(); while (!lookValid(set, i)); selectLook(i); char b[32]; snprintf(b, sizeof b, T("Al meu %d", "Mine %d"), i - kLookCount + 1); toast(i < kLookCount ? kLooks[i].name : b, i ? "" : T("Fără look", "No look")); }
        if (hit(set.binds[B_Shot])) shotPending = true;
        if (hit(set.binds[B_Cross])) { set.cross.on = !set.cross.on; dirty(); }
    }
    if (set.welcome && time > 2 && time < 2.3f && toastT <= 0) toast("CONSTA Shaders", std::string(T("Apasă ", "Press ")) + keyName(set.binds[B_Menu]) + T(" pentru meniu", " for the menu"), 6);
    if (confirmT > 0 && (confirmT -= dt) <= 0) confirmSlot = -1;
    toastT -= dt; toastA += ((toastT > 0 ? 1.0f : 0.0f) - toastA) * (1 - std::exp(-12 * dt)); if (toastT <= 0 && toastA < 0.01f) toastA = 0;
    openA += ((open ? 1.0f : 0.0f) - openA) * (1 - std::exp(-14 * dt)); if (!open && openA < 0.01f) openA = 0; if (open && openA > 0.995f) openA = 1;
    if (saveIn >= 0 && (saveIn -= dt) < 0) { save(set, file); saveIn = -1; }
    stepBench();

    bool show = set.on && !held(set.binds[B_Hold]) && benchPhase != 2; Params want = show ? finalParams(set) : Params{}; float wantNight = show ? nightLift(set) : 0, wantHaze = show ? dehazeAmount(set) : 0;
    if (!shownInit) { shown = want; shownNight = wantNight; shownHaze = wantHaze; shownInit = true; }
    float kf = benchPhase ? 1.0f : 1 - std::exp(-13 * dt); // in benchmark trecem instant
    for (int i = 0; i < P_COUNT; i++) { shown[i] += (want[i] - shown[i]) * kf; if (std::fabs(want[i] - shown[i]) < 0.002f) shown[i] = want[i]; }
    shownNight += (wantNight - shownNight) * kf; if (std::fabs(wantNight - shownNight) < 0.002f) shownNight = wantNight;
    shownHaze += (wantHaze - shownHaze) * kf; if (std::fabs(wantHaze - shownHaze) < 0.002f) shownHaze = wantHaze;
    bool active = !shown.neutral() || shownNight > 0 || shownHaze > 0, overlays = set.cross.on || set.fps || benchPhase, ui = openA > 0 || toastA > 0 || overlays;
    if (!active && !ui && !shotPending) return false; // nimic de desenat = cost zero
    if (!render.begin(backbuffer)) { if (open) setOpen(false); shotPending = false; return false; }
    render.grade(shown, compare && open ? splitX : -1.0f, time, active, shownNight, shownHaze);
    if (shotPending) {
        shotPending = false; std::vector<unsigned char> px; UINT w = 0, h = 0;
        if (saveShot && render.capture(px, w, h)) { std::string where = saveShot(std::move(px), w, h); toast(where.empty() ? T("Captura nu s-a salvat", "Screenshot not saved") : T("Captură salvată", "Screenshot saved"), where); }
        if (!ui) ui = toastA > 0 || toastT > 0;
    }
    if (ui || toastT > 0) {
        if (openA > 0 && tab == T_Looks) { Params all[kLookCount + kSlotCount]; for (int i = 0; i < lookTotal(); i++) all[i] = compose(lookParams(set, i), 1, {}, set.fair); render.prepareThumbs(all, lookTotal()); }
        if (openA > 0) render.glass();
        ImGui::SetCurrentContext(ig); ImGuiIO &io = ImGui::GetIO(); io.DisplaySize = { (float)render.width(), (float)render.height() }; io.DeltaTime = dt;
        S = std::max(0.62f, io.DisplaySize.y / 1080.0f) * set.scale;
        if (open) { io.AddMousePosEvent(in.mx, in.my); io.AddMouseButtonEvent(0, in.down[1]); if (in.wheel != 0 && !in.down[0x11]) io.AddMouseWheelEvent(0, in.wheel); } else { io.AddMousePosEvent(-FLT_MAX, -FLT_MAX); io.AddMouseButtonEvent(0, false); }
        io.MouseDrawCursor = open; ImGui::GetStyle().MouseCursorScale = std::max(1.0f, S);
        render.bindOutput(); ImGui_ImplDX11_NewFrame(); ImGui::NewFrame();
        if (set.cross.on && !(open && compare)) drawCrosshair();
        if (compare && open) drawCompare(openA); if (openA > 0) drawMenu(openA);
        if (set.fps) drawFps(); if (benchPhase) drawBench(); drawToast();
        ImGui::Render(); render.bindOutput(); ImGui_ImplDX11_RenderDrawData(ImGui::GetDrawData());
    }
    render.end();
    return open;
}

} // namespace consta
