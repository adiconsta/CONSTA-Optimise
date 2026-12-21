// Parametrii de imagine, look-urile CONSTA si codul de partajare. Fara dependinte de Windows sau DirectX.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <string>

namespace consta {

// Ordinea e folosita si in shader (grade_hlsl.h) si in codul de partajare: se adauga doar la final.
enum Param {
    P_Exposure, P_Contrast, P_Highlights, P_Shadows, P_Fade,
    P_Temperature, P_Tint, P_Saturation, P_Vibrance, P_Split,
    P_Clarity, P_Sharpen, P_Bloom, P_Vignette, P_Grain,
    P_COUNT
};

struct ParamInfo { const char *key, *ro, *en; float min, max; };
inline const ParamInfo kParams[P_COUNT] = {
    { "exposure",    "Expunere",        "Exposure",     -1, 1 },
    { "contrast",    "Contrast",        "Contrast",     -1, 1 },
    { "highlights",  "Zone luminoase",  "Highlights",   -1, 1 },
    { "shadows",     "Umbre",           "Shadows",      -1, 1 },
    { "fade",        "Negru estompat",  "Faded blacks",  0, 1 },
    { "temperature", "Temperatură",     "Temperature",  -1, 1 },
    { "tint",        "Nuanță",          "Tint",         -1, 1 },
    { "saturation",  "Saturație",       "Saturation",   -1, 1 },
    { "vibrance",    "Vibranță",        "Vibrance",     -1, 1 },
    { "split",       "Tonuri de film",  "Film tones",   -1, 1 },
    { "clarity",     "Claritate",       "Clarity",      -1, 1 },
    { "sharpen",     "Contururi clare", "Sharpness",     0, 1 },
    { "bloom",       "Strălucire",      "Glow",          0, 1 },
    { "vignette",    "Vignetă",         "Vignette",      0, 1 },
    { "grain",       "Granulație",      "Film grain",    0, 1 },
};

struct Params {
    float v[P_COUNT] = {};
    float &operator[](int i) { return v[i]; }
    float operator[](int i) const { return v[i]; }
    bool neutral() const { for (float f : v) if (std::fabs(f) > 0.004f) return false; return true; }
};

struct Look { const char *name; Params p; };
//                        exp    con    high   shad   fade   temp   tint   sat    vib    split  clar   sharp  bloom  vign   grain
inline const Look kLooks[] = {
    { "Original",    {{ 0,     0,     0,     0,     0,     0,     0,     0,     0,     0,     0,     0,     0,     0,     0    }} },
    { "PvP Clar",    {{ 0.03f, 0.12f,-0.20f, 0.10f, 0,     0,     0,     0.04f, 0.25f, 0,     0.35f, 0.55f, 0,     0,     0    }} },
    { "Clean",       {{ 0.04f, 0.10f,-0.12f, 0.05f, 0,     0,     0,     0.02f, 0.22f, 0,     0.22f, 0.28f, 0,     0,     0    }} },
    { "Natural",     {{ 0,     0.06f,-0.10f, 0.04f, 0,     0.02f, 0,    -0.04f, 0.08f, 0.10f, 0.10f, 0.15f, 0.08f, 0.10f, 0    }} },
    { "Crisp",       {{ 0.02f, 0.14f,-0.08f, 0,     0,    -0.04f, 0,     0.04f, 0.10f, 0,     0.38f, 0.62f, 0,     0,     0    }} },
    { "Cinematic",   {{ 0.05f, 0.26f,-0.14f, 0,     0.06f, 0.06f, 0,     0,     0.08f, 0.85f, 0.16f, 0.10f, 0.34f, 0.32f, 0.06f}} },
    { "Street",      {{-0.04f, 0.30f,-0.10f,-0.06f, 0.05f,-0.14f, 0,    -0.30f, 0,     0.22f, 0.45f, 0.22f, 0,     0.34f, 0.10f}} },
    { "Warm Film",   {{ 0.02f, 0.12f,-0.20f, 0.04f, 0.18f, 0.30f, 0.04f,-0.12f, 0.04f, 0.35f, 0.05f, 0,     0.22f, 0.30f, 0.22f}} },
    { "Golden Hour", {{ 0.05f, 0.08f,-0.16f, 0.06f, 0.04f, 0.46f, 0.05f, 0.10f, 0.08f, 0.15f, 0.06f, 0,     0.32f, 0.16f, 0    }} },
    { "Nordic",      {{ 0.02f, 0.10f,-0.10f, 0.02f, 0.08f,-0.38f,-0.04f,-0.30f, 0.05f,-0.15f, 0.20f, 0.15f, 0.10f, 0.22f, 0.04f}} },
    { "Night City",  {{ 0,     0.20f,-0.10f, 0,     0.04f,-0.34f, 0.30f, 0.20f, 0.10f,-0.45f, 0.15f, 0.10f, 0.55f, 0.28f, 0    }} },
    { "Vivid",       {{ 0.02f, 0.14f,-0.06f, 0,     0,     0,     0,     0.26f, 0.40f, 0,     0.12f, 0.20f, 0.06f, 0,     0    }} },
    { "Pastel",      {{ 0.08f,-0.18f,-0.22f, 0.10f, 0.22f, 0.06f, 0.10f,-0.10f, 0.20f,-0.20f,-0.10f, 0,     0.30f, 0.10f, 0    }} },
    { "Vintage",     {{ 0.03f,-0.06f,-0.18f, 0.04f, 0.40f, 0.24f, 0.06f,-0.34f, 0,     0.12f, 0,     0,     0.16f, 0.42f, 0.45f}} },
    { "Noir",        {{ 0,     0.42f,-0.10f,-0.05f, 0.04f, 0,     0,    -1.0f,  0,     0,     0.26f, 0.12f, 0.12f, 0.50f, 0.35f}} },
};
constexpr int kLookCount = (int)(sizeof(kLooks) / sizeof(kLooks[0]));
constexpr int kSlotCount = 3; // look-uri proprii, salvate de jucator

struct State { int look = 0; float intensity = 1.0f; Params adjust; };

inline float clampParam(int i, float x) { return std::isfinite(x) ? std::clamp(x, kParams[i].min, kParams[i].max) : 0.0f; }

/// Limita fair-play: imaginea nu poate fi luminata atat cat sa vezi in intuneric mai mult decat ceilalti jucatori.
inline Params fairPlay(Params p) {
    p[P_Exposure] = std::min(p[P_Exposure], 0.30f);
    p[P_Shadows] = std::min(p[P_Shadows], 0.25f);
    p[P_Fade] = std::min(p[P_Fade], 0.45f);
    return p;
}

inline Params compose(const Params &look, float intensity, const Params &adjust, bool fair) {
    Params r;
    for (int i = 0; i < P_COUNT; i++) r[i] = clampParam(i, look[i] * intensity + adjust[i]);
    return fair ? fairPlay(r) : r;
}

// ---------------- cod de partajare: CS1-XXXXX-... (valorile finale, deci merge si pentru look-urile proprii) ----------------
inline const char *kB32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

inline std::string encodeShare(const Params &p) {
    uint8_t b[P_COUNT + 1]; uint8_t sum = 0x5A;
    for (int i = 0; i < P_COUNT; i++) { b[i] = (uint8_t)(int8_t)std::lround(clampParam(i, p[i]) * 100); sum = (uint8_t)(sum * 31 + b[i]); }
    b[P_COUNT] = sum;
    std::string s = "CS1"; uint32_t acc = 0; int bits = 0, n = 0;
    auto put = [&](uint32_t v) { if (n++ % 5 == 0) s += '-'; s += kB32[v & 31]; };
    for (uint8_t x : b) { acc = (acc << 8) | x; bits += 8; while (bits >= 5) { bits -= 5; put(acc >> bits); } }
    if (bits) put(acc << (5 - bits));
    return s;
}

inline bool decodeShare(const std::string &text, Params &out) {
    size_t at = text.find("CS1");
    if (at == std::string::npos) at = text.find("cs1");
    if (at == std::string::npos) return false;
    uint8_t b[P_COUNT + 1]; int n = 0, bits = 0; uint32_t acc = 0;
    for (size_t i = at + 3; i < text.size() && n < P_COUNT + 1; i++) {
        char c = text[i];
        if (c == '-' || c == ' ') continue;
        if (c >= 'a' && c <= 'z') c = (char)(c - 32);
        if (c == 'O') c = '0'; if (c == 'I' || c == 'L') c = '1';
        const char *f = c ? std::strchr(kB32, c) : nullptr;
        if (!f) break;
        acc = (acc << 5) | (uint32_t)(f - kB32); bits += 5;
        if (bits >= 8) { bits -= 8; b[n++] = (uint8_t)(acc >> bits); }
    }
    if (n != P_COUNT + 1) return false;
    uint8_t sum = 0x5A;
    for (int i = 0; i < P_COUNT; i++) sum = (uint8_t)(sum * 31 + b[i]);
    if (sum != b[P_COUNT]) return false;
    for (int i = 0; i < P_COUNT; i++) out[i] = clampParam(i, (int8_t)b[i] / 100.0f);
    return true;
}

} // namespace consta
