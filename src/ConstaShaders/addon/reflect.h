// Citeste din codul unui shader DirectX (DXBC) ce constante primeste: numele bufferelor, slotul si variabilele (nume, pozitie, marime).
// Daca jocul a scos aceste informatii, intoarce doar sloturile, iar variabilele apar ca c0, c1, ...
#pragma once
#include <cstdint>
#include <cstring>
#include <string>
#include <vector>

namespace reflect {

struct Var { std::string name; uint32_t offset = 0, size = 0; };
struct Buffer { std::string name; uint32_t slot = 0, size = 0; std::vector<Var> vars; };

inline bool rd(const uint8_t *p, size_t n, size_t at, uint32_t &v) { if (at + 4 > n) return false; memcpy(&v, p + at, 4); return true; }
inline std::string str(const uint8_t *p, size_t n, size_t at) { std::string s; while (at < n && p[at] && s.size() < 96) s += (char)p[at++]; return s; }

inline std::vector<Buffer> parse(const void *code, size_t size) {
    std::vector<Buffer> out; const uint8_t *b = (const uint8_t *)code; uint32_t chunks = 0;
    if (!b || size < 32 || memcmp(b, "DXBC", 4) || !rd(b, size, 28, chunks) || chunks > 64) return out;
    for (uint32_t i = 0; i < chunks; i++) {
        uint32_t off = 0, len = 0; if (!rd(b, size, 32 + i * 4, off) || off + 8 > size) return out;
        if (memcmp(b + off, "RDEF", 4)) continue;
        rd(b, size, off + 4, len); const uint8_t *c = b + off + 8; size_t n = std::min<size_t>(len, size - off - 8);
        uint32_t cbCount, cbOff, bindCount, bindOff, ver; if (!rd(c, n, 0, cbCount) || !rd(c, n, 4, cbOff) || !rd(c, n, 8, bindCount) || !rd(c, n, 12, bindOff) || !rd(c, n, 16, ver)) return out;
        uint32_t varStride = ((ver >> 8) & 0xFF) >= 5 ? 40 : 24;
        for (uint32_t k = 0; k < cbCount && k < 32; k++) {
            uint32_t nameOff, varCount, varOff, cbSize, type; size_t at = cbOff + k * 24;
            if (!rd(c, n, at, nameOff) || !rd(c, n, at + 4, varCount) || !rd(c, n, at + 8, varOff) || !rd(c, n, at + 12, cbSize) || !rd(c, n, at + 20, type) || type != 0) continue;
            Buffer cb; cb.name = str(c, n, nameOff); cb.size = cbSize;
            for (uint32_t v = 0; v < varCount && v < 256; v++) { uint32_t vn, vo, vs; size_t va = varOff + v * varStride; if (rd(c, n, va, vn) && rd(c, n, va + 4, vo) && rd(c, n, va + 8, vs)) cb.vars.push_back({ str(c, n, vn), vo, vs }); }
            for (uint32_t j = 0; j < bindCount && j < 128; j++) { uint32_t bn, bt, bp; size_t ba = bindOff + j * 32; if (rd(c, n, ba, bn) && rd(c, n, ba + 4, bt) && rd(c, n, ba + 20, bp) && bt == 0 && str(c, n, bn) == cb.name) { cb.slot = bp; out.push_back(cb); break; } }
        }
        return out;
    }
    return out;
}

} // namespace reflect
