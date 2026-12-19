// CONSTA Shaders: add-on ReShade. Legatura dintre joc si meniu; tot desenul e in core/.
#include "../core/menu.h"
#include "layer.h"
#include <reshade.hpp>

using namespace reshade::api;

extern "C" __declspec(dllexport) const char *NAME = "CONSTA Shaders";
extern "C" __declspec(dllexport) const char *DESCRIPTION = "Look-uri si reglaje de imagine pentru FiveM, cu meniu in joc.";

static HMODULE self; static consta::App *app; static effect_runtime *owner; static bool failed; static LARGE_INTEGER freq, lastT;

static std::filesystem::path folder() { wchar_t b[MAX_PATH * 4] = L""; GetModuleFileNameW(self, b, ARRAYSIZE(b)); return std::filesystem::path(b).parent_path(); }
static void log(const std::string &s, reshade::log::level l = reshade::log::level::info) { reshade::log::message(l, ("CONSTA Shaders: " + s).c_str()); }

static std::string clipGet(HWND w) {
    std::string r; if (!OpenClipboard(w)) return r;
    if (HANDLE h = GetClipboardData(CF_UNICODETEXT)) if (auto *p = (const wchar_t *)GlobalLock(h)) { for (size_t i = 0; i < 4096 && p[i]; i++) r += p[i] < 128 ? (char)p[i] : ' '; GlobalUnlock(h); }
    CloseClipboard(); return r;
}
static void clipSet(HWND w, const std::string &s) {
    HGLOBAL h = GlobalAlloc(GMEM_MOVEABLE, (s.size() + 1) * 2); if (!h) return;
    if (auto *p = (wchar_t *)GlobalLock(h)) { for (size_t i = 0; i <= s.size(); i++) p[i] = (wchar_t)(unsigned char)s.c_str()[i]; GlobalUnlock(h); }
    if (OpenClipboard(w)) { EmptyClipboard(); if (SetClipboardData(CF_UNICODETEXT, h)) h = nullptr; CloseClipboard(); }
    if (h) GlobalFree(h);
}

static void stop() { if (app) { app->shutdown(); delete app; app = nullptr; } owner = nullptr; }

static void onPresent(effect_runtime *rt) {
    device *dev = rt->get_device(); if (dev->get_api() != device_api::d3d11 || failed) return;
    if (owner && owner != rt) return; // un singur ecran: fereastra jocului
    auto *bb = reinterpret_cast<ID3D11Texture2D *>(rt->get_back_buffer(rt->get_current_back_buffer_index()).handle); if (!bb) return;
    if (!app) {
        D3D11_TEXTURE2D_DESC d; bb->GetDesc(&d); if (d.Width < 640 || d.Height < 360) return; // ferestrele mici (lansator, splash) nu ne intereseaza
        app = new consta::App(); owner = rt; HWND w = (HWND)rt->get_hwnd();
        app->clipboardGet = [w] { return clipGet(w); }; app->clipboardSet = [w](const std::string &s) { clipSet(w, s); };
        layer::attach(*app, folder());
        if (!app->init(reinterpret_cast<ID3D11Device *>(dev->get_native()), folder() / L"consta-shaders.ini")) { log("nu a pornit: " + app->render.error, reshade::log::level::error); failed = true; stop(); return; }
        log("pornit, " + std::to_string(d.Width) + "x" + std::to_string(d.Height) + ", format " + std::to_string((int)d.Format)); QueryPerformanceCounter(&lastT);
    }
    consta::Input in; LARGE_INTEGER t; QueryPerformanceCounter(&t); in.dt = (float)((double)(t.QuadPart - lastT.QuadPart) / (double)freq.QuadPart); lastT = t;
    auto key = [&](int k) { in.down[k] = rt->is_key_down(k); in.pressed[k] = rt->is_key_pressed(k); };
    for (int k : { 0x10, 0x11, 0x12 }) in.down[k] = rt->is_key_down(k);
    if (app->menuOpen()) for (int k = 8; k < 256; k++) key(k); else for (auto &b : app->set.binds) if (b.vk) key(b.vk);
    static const int mb[5] = { 1, 2, 4, 5, 6 }; for (int i = 0; i < 5; i++) { in.down[mb[i]] = rt->is_mouse_button_down(i); in.pressed[mb[i]] = rt->is_mouse_button_pressed(i); }
    uint32_t x = 0, y = 0; int16_t wheel = 0; rt->get_mouse_cursor_position(&x, &y, &wheel); in.mx = (float)(int32_t)x; in.my = (float)(int32_t)y; in.wheel = wheel;
    if (app->frame(bb, in)) rt->block_input_next_frame();
    layer::frame(*app);
}
static void onDestroy(effect_runtime *rt) { if (rt == owner) stop(); }

BOOL APIENTRY DllMain(HMODULE m, DWORD reason, LPVOID) {
    if (reason == DLL_PROCESS_ATTACH) {
        self = m; QueryPerformanceFrequency(&freq); if (!reshade::register_addon(m)) return FALSE;
        layer::registerEvents(); reshade::register_event<reshade::addon_event::reshade_present>(onPresent); reshade::register_event<reshade::addon_event::destroy_effect_runtime>(onDestroy);
    } else if (reason == DLL_PROCESS_DETACH) reshade::unregister_addon(m);
    return TRUE;
}
