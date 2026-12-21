// Verifica licenta: aplicatia CONSTA Optimise scrie langa add-on tokenul semnat al contului (consta-shaders.key).
// Semnatura (ECDSA P-256) e verificata cu cheia publica a serverului; fara token valid, add-on-ul nu schimba nimic in joc.
#pragma once
#include <windows.h>
#include <bcrypt.h>
#include <wincrypt.h>
#include <cstdint>
#include <filesystem>
#include <fstream>
#include <string>
#include <vector>

#ifndef CONSTA_PUBKEY // aceeasi cheie ca in ConstaOptimise/Core/AppConfig.cs
#define CONSTA_PUBKEY "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAETWQvObwlMx3y2uEaPXj4P0rqUQvMd2mlR8JwBXF9h8xe6rmAiev40E3Z9dVlotE5sq1J1M6LWmf0iKoYreDi7w=="
#endif

namespace license {

inline std::vector<unsigned char> b64(std::string s, bool url) {
    if (url) { for (char &c : s) c = c == '-' ? '+' : c == '_' ? '/' : c; while (s.size() % 4) s += '='; }
    DWORD n = 0; if (!CryptStringToBinaryA(s.c_str(), (DWORD)s.size(), CRYPT_STRING_BASE64, nullptr, &n, nullptr, nullptr)) return {};
    std::vector<unsigned char> v(n); if (!CryptStringToBinaryA(s.c_str(), (DWORD)s.size(), CRYPT_STRING_BASE64, v.data(), &n, nullptr, nullptr)) return {};
    v.resize(n); return v;
}

inline bool verify(const std::string &body, const std::vector<unsigned char> &sig) {
    std::vector<unsigned char> spki = b64(CONSTA_PUBKEY, false); if (spki.size() < 65 || sig.size() != 64) return false;
    struct { BCRYPT_ECCKEY_BLOB h; unsigned char xy[64]; } blob = { { BCRYPT_ECDSA_PUBLIC_P256_MAGIC, 32 }, {} };
    memcpy(blob.xy, spki.data() + spki.size() - 64, 64); // SPKI pentru P-256 se termina cu 04 || X || Y
    BCRYPT_ALG_HANDLE ec = nullptr, sh = nullptr; BCRYPT_KEY_HANDLE key = nullptr; bool ok = false; unsigned char hash[32];
    if (BCryptOpenAlgorithmProvider(&sh, BCRYPT_SHA256_ALGORITHM, nullptr, 0) == 0) { ok = BCryptHash(sh, nullptr, 0, (PUCHAR)body.data(), (ULONG)body.size(), hash, 32) == 0; BCryptCloseAlgorithmProvider(sh, 0); }
    if (ok && BCryptOpenAlgorithmProvider(&ec, BCRYPT_ECDSA_P256_ALGORITHM, nullptr, 0) == 0) {
        ok = BCryptImportKeyPair(ec, nullptr, BCRYPT_ECCPUBLIC_BLOB, &key, (PUCHAR)&blob, sizeof blob, 0) == 0
            && BCryptVerifySignature(key, nullptr, hash, 32, (PUCHAR)sig.data(), 64, 0) == 0;
        if (key) BCryptDestroyKey(key); BCryptCloseAlgorithmProvider(ec, 0);
    } else ok = false;
    return ok;
}

inline std::string field(const std::string &json, const char *name) { // valoarea simpla a unui camp din JSON-ul tokenului
    std::string k = std::string("\"") + name + "\":"; size_t at = json.find(k); if (at == std::string::npos) return "";
    at += k.size(); if (at < json.size() && json[at] == '"') { size_t e = json.find('"', at + 1); return e == std::string::npos ? "" : json.substr(at + 1, e - at - 1); }
    size_t e = json.find_first_of(",}", at); return json.substr(at, e - at);
}

/// Gol = acces permis; altfel, mesajul pentru jucator.
inline std::string check(const std::filesystem::path &file, bool english) {
    auto T = [&](const char *ro, const char *en) { return std::string(english ? en : ro); };
    std::ifstream f(file); std::string tok; std::getline(f, tok); while (!tok.empty() && (tok.back() == '\r' || tok.back() == ' ')) tok.pop_back();
    size_t dot = tok.find('.');
    if (tok.empty() || dot == std::string::npos) return T("Nu găsesc licența. Instalează CONSTA Shaders din aplicația CONSTA Optimise.", "No licence found. Install CONSTA Shaders from the CONSTA Optimise app.");
    std::string body = tok.substr(0, dot); std::vector<unsigned char> js = b64(body, true), sig = b64(tok.substr(dot + 1), true);
    if (js.empty() || !verify(body, sig)) return T("Licența nu e validă. Reinstalează CONSTA Shaders din aplicația CONSTA Optimise.", "The licence is not valid. Reinstall CONSTA Shaders from the CONSTA Optimise app.");
    std::string j(js.begin(), js.end());
    if (field(j, "role") != "admin" && field(j, "sh") != "1") return T("Contul tău nu are acces la CONSTA Shaders. Scrie-ne pe Discord ca să-l primești.", "Your account has no CONSTA Shaders access. Message us on Discord to get it.");
    FILETIME ft; GetSystemTimeAsFileTime(&ft); int64_t nowMs = (int64_t)((((uint64_t)ft.dwHighDateTime << 32) | ft.dwLowDateTime) / 10000 - 11644473600000ULL);
    if (_atoi64(field(j, "exp").c_str()) < nowMs) return T("Licența a expirat. Deschide CONSTA Optimise o dată, cu internet, ca să se reînnoiască.", "The licence expired. Open CONSTA Optimise once, online, to renew it.");
    return "";
}

} // namespace license
