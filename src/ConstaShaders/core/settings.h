// Setarile jucatorului: un singur fisier .ini langa add-on, scris atomic.
#pragma once
#include "looks.h"
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <map>

namespace consta {

struct KeyBind { // vk = cod Windows; 4 si 5/6 sunt butoanele mouse-ului
    int vk = 0; bool ctrl = false, shift = false, alt = false;
    bool operator==(const KeyBind &o) const { return vk == o.vk && ctrl == o.ctrl && shift == o.shift && alt == o.alt; }
};
enum Bind { B_Menu, B_Power, B_Next, B_Hold, B_COUNT };

enum Fx { FX_Clouds, FX_Rain, FX_Smoke, FX_Lightning, FX_Blood, FX_COUNT };
inline const char *const kFxKeys[FX_COUNT] = { "clouds", "rain", "smoke", "lightning", "blood" };

struct Settings {
    bool on = true, english = false, fair = true, left = false, welcome = true;
    float scale = 1.0f;
    State state;
    KeyBind binds[B_COUNT] = { { 0x2D }, { 0x2D, true }, { 0 }, { 0 } }; // Insert, Ctrl+Insert
    bool fx[FX_COUNT] = {};
    Params slots[kSlotCount]; bool slotUsed[kSlotCount] = {};
};

inline int lookTotal() { return kLookCount + kSlotCount; }
inline const Params &lookParams(const Settings &s, int i) { return i < kLookCount ? kLooks[i].p : s.slots[i - kLookCount]; }
inline bool lookValid(const Settings &s, int i) { return i >= 0 && i < lookTotal() && (i < kLookCount || s.slotUsed[i - kLookCount]); }
inline Params finalParams(const Settings &s) { return compose(lookParams(s, s.state.look), s.state.intensity, s.state.adjust, s.fair); }

inline std::string fmtParams(const Params &p) { std::string r; for (int i = 0; i < P_COUNT; i++) r += (i ? "," : "") + std::to_string((int)std::lround(p[i] * 100)); return r; }
inline Params parseParams(const std::string &t) {
    Params p; size_t at = 0;
    for (int i = 0; i < P_COUNT && at < t.size(); i++) { p[i] = clampParam(i, (float)std::atoi(t.c_str() + at) / 100.0f); size_t n = t.find(',', at); if (n == std::string::npos) break; at = n + 1; }
    return p;
}

inline bool save(const Settings &s, const std::filesystem::path &file) {
    std::error_code ec; auto tmp = file; tmp += ".tmp";
    {
        std::ofstream f(tmp, std::ios::trunc); if (!f) return false;
        f << "[consta-shaders]\non=" << s.on << "\nenglish=" << s.english << "\nfair=" << s.fair << "\nleft=" << s.left << "\nwelcome=" << s.welcome << "\nscale=" << (int)std::lround(s.scale * 100)
          << "\nlook=" << s.state.look << "\nintensity=" << (int)std::lround(s.state.intensity * 100) << "\nadjust=" << fmtParams(s.state.adjust) << "\n";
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
    s.scale = std::clamp(num("scale", 100), 80, 140) / 100.0f;
    for (int i = 0; i < kSlotCount; i++) if (auto it = kv.find("slot" + std::to_string(i)); it != kv.end()) { s.slots[i] = parseParams(it->second); s.slotUsed[i] = true; }
    s.state.look = num("look", 0); if (!lookValid(s, s.state.look)) s.state.look = 0;
    s.state.intensity = std::clamp(num("intensity", 100), 0, 100) / 100.0f;
    if (kv.count("adjust")) s.state.adjust = parseParams(kv["adjust"]);
    for (int i = 0; i < B_COUNT; i++) if (auto it = kv.find("bind" + std::to_string(i)); it != kv.end()) {
        int v[4] = {}; std::sscanf(it->second.c_str(), "%d,%d,%d,%d", v, v + 1, v + 2, v + 3);
        if (v[0] >= 0 && v[0] < 256) s.binds[i] = { v[0], v[1] != 0, v[2] != 0, v[3] != 0 };
    }
    if (!s.binds[B_Menu].vk) s.binds[B_Menu] = { 0x2D }; // fara tasta de meniu n-ai mai putea ajunge la setari
    for (int i = 0; i < FX_COUNT; i++) s.fx[i] = num(std::string("fx.") + kFxKeys[i], 0);
}

} // namespace consta
