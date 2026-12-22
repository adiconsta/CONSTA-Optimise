// Setarile jucatorului: un singur fisier .ini langa add-on, scris atomic.
#pragma once
#include "looks.h"
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <map>

namespace consta {

struct KeyBind { // vk = cod Windows; 4, 5 si 6 sunt butoanele mouse-ului
    int vk = 0; bool ctrl = false, shift = false, alt = false;
    bool operator==(const KeyBind &o) const { return vk == o.vk && ctrl == o.ctrl && shift == o.shift && alt == o.alt; }
};
enum Bind { B_Menu, B_Power, B_Next, B_Hold, B_Shot, B_Cross, B_COUNT };

// Efectele jocului pe care le putem opri. Cheile sunt salvate: se adauga doar la final.
enum Fx { FX_Clouds, FX_Rain, FX_Smoke, FX_Lightning, FX_Blood, FX_Fog, FX_Rays, FX_Puddles, FX_HeatHaze, FX_Halos, FX_Glow, FX_Cones, FX_COUNT };
inline const char *const kFxKeys[FX_COUNT] = { "clouds", "rain", "smoke", "lightning", "blood", "fog", "rays", "puddles", "heat", "halos", "glow", "cones" };

struct Crosshair {
    bool on = false, outline = true; int style = 1; // 0 punct, 1 cruce, 2 cerc, 3 cruce cu punct
    float size = 8, thick = 2, gap = 3, opacity = 1; int color = 0;
};
inline const unsigned kCrossColors[6] = { 0xFFFFFFFF, 0xFF4A4AFF, 0xFF5AE05A, 0xFFFFE04A, 0xFF4AE6FF, 0xFFFF6AE0 }; // ABGR

struct Settings {
    bool on = true, english = false, fair = true, left = false, welcome = true;
    float scale = 1.0f, panelOpacity = 0.9f;
    State state;
    KeyBind binds[B_COUNT] = { { 0x2D }, { 0x2D, true }, { 0 }, { 0 }, { 0 }, { 0 } }; // Insert, Ctrl+Insert
    bool fx[FX_COUNT] = {};
    Params slots[kSlotCount]; bool slotUsed[kSlotCount] = {};
    bool night = false; float nightStrength = 0.6f; // nopti mai luminoase (oprite de limita fair-play)
    float dehaze = 0; // filtrul anti-ceata (limita fair-play il tine la jumatate)
    float fog = 0; // ceata ramasa cand „Fara ceata” e pornit (0 = deloc, 1 = ca in joc)
    // luminile jocului (valorile fiecarei lumini, ca la Barrio): 1 = ca in joc
    float wetRoads = 1, ao = 1; bool adaptLock = false; // drumuri ude, umbre de contact, fara adaptarea ochiului
    float lampBright = 1, lampTintStrength = 0.8f, emergency = 1, shadowLift = 0; int lampTint = -1, lampScope = 0; // scope: 0 = felinarele portocalii, 1 = toate luminile
    // cerul jocului (valorile din sky_system): 1 = ca in joc
    float skyBright = 1, skyTintStrength = 0.35f, sunGlow = 1, sunDisc = 1, moon = 1, stars = 1; int skyTint = -1;
    Crosshair cross;
    bool fps = false; int fpsPos = 1; float fpsOpacity = 0.55f; // 0 stanga sus, 1 dreapta sus, 2 stanga jos, 3 dreapta jos
    int benchSeconds = 30;
};

inline int lookTotal() { return kLookCount + kSlotCount; }
inline const Params &lookParams(const Settings &s, int i) { return i < kLookCount ? kLooks[i].p : s.slots[i - kLookCount]; }
inline bool lookValid(const Settings &s, int i) { return i >= 0 && i < lookTotal() && (i < kLookCount || s.slotUsed[i - kLookCount]); }
inline Params finalParams(const Settings &s) { return compose(lookParams(s, s.state.look), s.state.intensity, s.state.adjust, s.fair); }
inline const unsigned kSkyTints[5] = { 0xFF5AD2FF, 0xFFC88CFF, 0xFFFF8CD2, 0xFFFFE65A, 0xFFFF9B4A }; // ABGR: galben, roz, violet, cyan, albastru
inline bool skyChanged(const Settings &s) { return std::fabs(s.skyBright - 1) > 0.01f || s.skyTint >= 0 || std::fabs(s.sunGlow - 1) > 0.01f || std::fabs(s.sunDisc - 1) > 0.01f || std::fabs(s.moon - 1) > 0.01f || std::fabs(s.stars - 1) > 0.01f; }
inline float fogLeft(const Settings &s) { return std::clamp(s.fog, s.fair ? 0.5f : 0.0f, 1.0f); }
inline float dehazeAmount(const Settings &s) { return std::clamp(s.dehaze, 0.0f, s.fair ? 0.5f : 1.0f); }
inline const unsigned kLampTints[6] = { 0xFFFFFFFF, 0xFFFFD9B0, 0xFFFF8C3C, 0xFFFF5AE6, 0xFF5AFF8C, 0xFF3C3CFF }; // ABGR: alb, alb rece, albastru, roz, verde, rosu
inline bool lightsChanged(const Settings &s) { return std::fabs(s.lampBright - 1) > 0.01f || s.lampTint >= 0 || std::fabs(s.emergency - 1) > 0.01f; }
inline float shadowLiftAmount(const Settings &s) { return s.fair ? 0.0f : std::clamp(s.shadowLift, 0.0f, 1.0f); }
inline float nightLift(const Settings &s) { return s.night && !s.fair ? std::clamp(s.nightStrength, 0.0f, 1.0f) : 0.0f; }

inline std::string fmtParams(const Params &p) { std::string r; for (int i = 0; i < P_COUNT; i++) r += (i ? "," : "") + std::to_string((int)std::lround(p[i] * 100)); return r; }
inline Params parseParams(const std::string &t) {
    Params p; size_t at = 0;
    for (int i = 0; i < P_COUNT && at < t.size(); i++) { p[i] = clampParam(i, (float)std::atoi(t.c_str() + at) / 100.0f); size_t n = t.find(',', at); if (n == std::string::npos) break; at = n + 1; }
    return p;
}
inline int pct(float v) { return (int)std::lround(v * 100); }

inline bool save(const Settings &s, const std::filesystem::path &file) {
    std::error_code ec; auto tmp = file; tmp += ".tmp";
    {
        std::ofstream f(tmp, std::ios::trunc); if (!f) return false;
        const Crosshair &c = s.cross;
        f << "[consta-shaders]\non=" << s.on << "\nenglish=" << s.english << "\nfair=" << s.fair << "\nleft=" << s.left << "\nwelcome=" << s.welcome << "\nscale=" << pct(s.scale) << "\nopacity=" << pct(s.panelOpacity)
          << "\nlook=" << s.state.look << "\nlookname=" << (s.state.look < kLookCount ? kLooks[s.state.look].name : "") << "\nintensity=" << pct(s.state.intensity) << "\nadjust=" << fmtParams(s.state.adjust)
          << "\ndehaze=" << pct(s.dehaze) << "\nfogleft=" << pct(s.fog) << "\nroads=" << pct(s.wetRoads) << "," << pct(s.ao) << "," << (s.adaptLock ? 1 : 0) << "\nlights=" << pct(s.lampBright) << "," << s.lampTint << "," << pct(s.lampTintStrength) << "," << s.lampScope << "," << pct(s.emergency) << "," << pct(s.shadowLift) << "\nsky=" << pct(s.skyBright) << "," << s.skyTint << "," << pct(s.skyTintStrength) << "," << pct(s.sunGlow) << "," << pct(s.sunDisc) << "," << pct(s.moon) << "," << pct(s.stars) << "\nnight=" << s.night << "\nnightstrength=" << pct(s.nightStrength)
          << "\ncross=" << c.on << "," << c.style << "," << pct(c.size) << "," << pct(c.thick) << "," << pct(c.gap) << "," << pct(c.opacity) << "," << c.outline << "," << c.color
          << "\nfps=" << s.fps << "\nfpspos=" << s.fpsPos << "\nfpsopacity=" << pct(s.fpsOpacity) << "\nbench=" << s.benchSeconds << "\n";
        for (int i = 0; i < B_COUNT; i++) f << "bind" << i << "=" << s.binds[i].vk << "," << s.binds[i].ctrl << "," << s.binds[i].shift << "," << s.binds[i].alt << "\n";
        for (int i = 0; i < FX_COUNT; i++) f << "fx." << kFxKeys[i] << "=" << s.fx[i] << "\n";
        for (int i = 0; i < kSlotCount; i++) if (s.slotUsed[i]) f << "slot" << i << "=" << fmtParams(s.slots[i]) << "\n";
        if (!f.flush()) return false;
    }
    std::filesystem::rename(tmp, file, ec);
    return !ec;
}

inline void load(Settings &s, const std::filesystem::path &file) {
    std::ifstream f(file); std::map<std::string, std::string> kv; std::string line;
    while (std::getline(f, line)) { if (!line.empty() && line.back() == '\r') line.pop_back(); size_t e = line.find('='); if (e != std::string::npos) kv[line.substr(0, e)] = line.substr(e + 1); }
    auto num = [&](const std::string &k, int d) { auto it = kv.find(k); return it == kv.end() ? d : std::atoi(it->second.c_str()); };
    s.on = num("on", s.on); s.english = num("english", s.english); s.fair = num("fair", s.fair); s.left = num("left", s.left); s.welcome = num("welcome", s.welcome);
    s.scale = std::clamp(num("scale", 100), 80, 140) / 100.0f; s.panelOpacity = std::clamp(num("opacity", 90), 40, 100) / 100.0f;
    for (int i = 0; i < kSlotCount; i++) if (auto it = kv.find("slot" + std::to_string(i)); it != kv.end()) { s.slots[i] = parseParams(it->second); s.slotUsed[i] = true; }
    s.state.look = num("look", 0);
    if (auto it = kv.find("lookname"); it != kv.end() && !it->second.empty()) for (int i = 0; i < kLookCount; i++) if (it->second == kLooks[i].name) s.state.look = i; // supravietuieste reordonarii
    if (!lookValid(s, s.state.look)) s.state.look = 0;
    s.state.intensity = std::clamp(num("intensity", 100), 0, 100) / 100.0f;
    if (kv.count("adjust")) s.state.adjust = parseParams(kv["adjust"]);
    s.dehaze = std::clamp(num("dehaze", 0), 0, 100) / 100.0f; s.fog = std::clamp(num("fogleft", 0), 0, 100) / 100.0f;
    if (auto it = kv.find("roads"); it != kv.end()) {
        int v[3] = { 100, 100, 0 }; std::sscanf(it->second.c_str(), "%d,%d,%d", v, v + 1, v + 2);
        s.wetRoads = std::clamp(v[0], 0, 200) / 100.0f; s.ao = std::clamp(v[1], 0, 200) / 100.0f; s.adaptLock = v[2] != 0;
    }
    if (auto it = kv.find("lights"); it != kv.end()) {
        int v[6] = { 100, -1, 80, 0, 100, 0 }; std::sscanf(it->second.c_str(), "%d,%d,%d,%d,%d,%d", v, v + 1, v + 2, v + 3, v + 4, v + 5);
        s.lampBright = std::clamp(v[0], 0, 200) / 100.0f; s.lampTint = std::clamp(v[1], -1, 5); s.lampTintStrength = std::clamp(v[2], 0, 100) / 100.0f;
        s.lampScope = std::clamp(v[3], 0, 1); s.emergency = std::clamp(v[4], 0, 300) / 100.0f; s.shadowLift = std::clamp(v[5], 0, 100) / 100.0f;
    }
    if (auto it = kv.find("sky"); it != kv.end()) {
        int v[7] = { 100, -1, 35, 100, 100, 100, 100 }; std::sscanf(it->second.c_str(), "%d,%d,%d,%d,%d,%d,%d", v, v + 1, v + 2, v + 3, v + 4, v + 5, v + 6);
        s.skyBright = std::clamp(v[0], 0, 200) / 100.0f; s.skyTint = std::clamp(v[1], -1, 4); s.skyTintStrength = std::clamp(v[2], 0, 100) / 100.0f;
        s.sunGlow = std::clamp(v[3], 0, 300) / 100.0f; s.sunDisc = std::clamp(v[4], 0, 300) / 100.0f; s.moon = std::clamp(v[5], 0, 300) / 100.0f; s.stars = std::clamp(v[6], 0, 400) / 100.0f;
    }
    s.night = num("night", 0); s.nightStrength = std::clamp(num("nightstrength", 60), 0, 100) / 100.0f;
    if (auto it = kv.find("cross"); it != kv.end()) {
        int v[8] = { 0, 1, 800, 200, 300, 100, 1, 0 }; std::sscanf(it->second.c_str(), "%d,%d,%d,%d,%d,%d,%d,%d", v, v + 1, v + 2, v + 3, v + 4, v + 5, v + 6, v + 7);
        Crosshair &c = s.cross; c.on = v[0]; c.style = std::clamp(v[1], 0, 3); c.size = std::clamp(v[2], 100, 3000) / 100.0f; c.thick = std::clamp(v[3], 50, 800) / 100.0f; c.gap = std::clamp(v[4], 0, 2000) / 100.0f;
        c.opacity = std::clamp(v[5], 10, 100) / 100.0f; c.outline = v[6]; c.color = std::clamp(v[7], 0, 5);
    }
    s.fps = num("fps", 0); s.fpsPos = std::clamp(num("fpspos", 1), 0, 3); s.fpsOpacity = std::clamp(num("fpsopacity", 55), 0, 100) / 100.0f;
    int b = num("bench", 30); s.benchSeconds = b <= 15 ? 15 : b >= 60 ? 60 : 30;
    for (int i = 0; i < B_COUNT; i++) if (auto it = kv.find("bind" + std::to_string(i)); it != kv.end()) {
        int v[4] = {}; std::sscanf(it->second.c_str(), "%d,%d,%d,%d", v, v + 1, v + 2, v + 3);
        if (v[0] >= 0 && v[0] < 256) s.binds[i] = { v[0], v[1] != 0, v[2] != 0, v[3] != 0 };
    }
    if (!s.binds[B_Menu].vk) s.binds[B_Menu] = { 0x2D }; // fara tasta de meniu n-ai mai putea ajunge la setari
    for (int i = 0; i < FX_COUNT; i++) s.fx[i] = num(std::string("fx.") + kFxKeys[i], 0);
}

} // namespace consta
