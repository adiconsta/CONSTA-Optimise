// Motorul de imagine: culori, blur pentru sticla, miniaturile look-urilor si timpul pe placa video. Doar Direct3D 11.
#pragma once
#include "looks.h"
#include <d3d11_1.h>
#include <string>
#include <vector>

namespace consta {

template <class T> struct Com { // pointer COM minimal
    T *p = nullptr;
    Com() = default; Com(const Com &) = delete; Com &operator=(const Com &) = delete;
    ~Com() { reset(); }
    void reset() { if (p) { p->Release(); p = nullptr; } }
    T **put() { reset(); return &p; }
    T *operator->() const { return p; } operator T *() const { return p; }
};

struct Target {
    Com<ID3D11Texture2D> tex; Com<ID3D11ShaderResourceView> srv; Com<ID3D11RenderTargetView> rtv; UINT w = 0, h = 0;
    bool create(ID3D11Device *d, UINT w, UINT h, DXGI_FORMAT f);
    void reset() { tex.reset(); srv.reset(); rtv.reset(); w = h = 0; }
};

class Renderer {
public:
    static constexpr int kThumbW = 384, kThumbH = 216, kThumbCols = 4, kThumbRows = 5;
    std::string error;

    bool init(ID3D11Device *device);
    void shutdown();
    ID3D11Device *device() const { return dev; }
    ID3D11DeviceContext *context() const { return ctx; }

    /// Copiaza cadrul jocului. false = format pe care nu-l atingem (HDR, MSAA); jocul ramane neschimbat.
    bool begin(ID3D11Texture2D *backbuffer);
    void grade(const Params &p, float split, float time, bool active, float night = 0, float dehaze = 0);
    /// Imaginea colorata, fara meniu (dupa grade). RGBA 8 biti.
    bool capture(std::vector<unsigned char> &rgba, UINT &w, UINT &h);
    void thumbnail(int cell, const Params &p); // dupa grade()
    void prepareThumbs(const Params *all, int n);
    void glass(); // pregateste fundalul neclar al meniului din imaginea deja colorata
    void bindOutput();
    void end(); // trimite rezultatul inapoi in joc

    ID3D11ShaderResourceView *glassView() const { return soft.up[0].srv; }
    ID3D11ShaderResourceView *thumbView() const { return thumbs.srv; }
    UINT width() const { return W; } UINT height() const { return H; }
    float gpuMs() const { return ms; }

private:
    static constexpr int kLevels = 4;
    struct Chain { Target down[kLevels], up[kLevels - 1]; };
    struct Consts { float p[16]; float px[4]; float misc[4]; };
    void pass(ID3D11PixelShader *ps, const Target &dst, ID3D11ShaderResourceView *src, float threshold = 0);
    void runChain(Chain &c, ID3D11ShaderResourceView *src, UINT sw, UINT sh, float threshold);
    void drawGrade(const Params &p, float split, float time, UINT w, UINT h, float night = 0, float dehaze = 0);
    bool resize(UINT w, UINT h, DXGI_FORMAT f);

    ID3D11Device *dev = nullptr; Com<ID3D11Device1> dev1; Com<ID3D11DeviceContext> ctx; Com<ID3D11DeviceContext1> ctx1;
    Com<ID3DDeviceContextState> ours, theirs;
    Com<ID3D11VertexShader> vs; Com<ID3D11PixelShader> psDown, psUp, psGrade; Com<ID3D11Buffer> cb; Com<ID3D11SamplerState> smp;
    Com<ID3D11RasterizerState> rs; Com<ID3D11DepthStencilState> ds;
    Target src, out, thumbs; Com<ID3D11Texture2D> staging; Chain soft, glow; bool softReady = false, glowReady = false;
    ID3D11Texture2D *bb = nullptr; UINT W = 0, H = 0; DXGI_FORMAT fmt = DXGI_FORMAT_UNKNOWN;
    struct Timer { Com<ID3D11Query> dis, a, b; bool used = false; } timers[4]; int ti = 0; float ms = 0;
};

} // namespace consta
