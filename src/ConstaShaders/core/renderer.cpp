#include "renderer.h"
#include "grade_hlsl.h"
#include <d3dcompiler.h>

namespace consta {

bool Target::create(ID3D11Device *d, UINT cw, UINT ch, DXGI_FORMAT f) {
    reset(); w = cw ? cw : 1; h = ch ? ch : 1;
    D3D11_TEXTURE2D_DESC t = {}; t.Width = w; t.Height = h; t.MipLevels = t.ArraySize = 1; t.Format = f; t.SampleDesc.Count = 1;
    t.BindFlags = D3D11_BIND_RENDER_TARGET | D3D11_BIND_SHADER_RESOURCE;
    return SUCCEEDED(d->CreateTexture2D(&t, nullptr, tex.put())) && SUCCEEDED(d->CreateShaderResourceView(tex, nullptr, srv.put())) && SUCCEEDED(d->CreateRenderTargetView(tex, nullptr, rtv.put()));
}

static HRESULT compile(const char *entry, const char *model, ID3DBlob **code, std::string &err) {
    Com<ID3DBlob> msg;
    HRESULT hr = D3DCompile(kHlsl, strlen(kHlsl), "consta", nullptr, nullptr, entry, model, D3DCOMPILE_OPTIMIZATION_LEVEL3, 0, code, msg.put());
    if (FAILED(hr)) err = std::string(entry) + ": " + (msg.p ? (const char *)msg->GetBufferPointer() : "D3DCompile a esuat");
    return hr;
}

bool Renderer::init(ID3D11Device *device) {
    shutdown(); error.clear();
    dev = device;
    if (!dev || FAILED(dev->QueryInterface(IID_PPV_ARGS(dev1.put())))) { error = "Direct3D 11.1 lipseste"; dev = nullptr; return false; }
    dev->GetImmediateContext(ctx.put());
    if (FAILED(ctx->QueryInterface(IID_PPV_ARGS(ctx1.put())))) { error = "context 11.1 lipseste"; shutdown(); return false; }
    // Starea noastra e separata complet de a jocului: o schimbam la inceput si o punem la loc la final.
    D3D_FEATURE_LEVEL fl = dev->GetFeatureLevel();
    UINT f = (dev->GetCreationFlags() & D3D11_CREATE_DEVICE_SINGLETHREADED) ? (UINT)D3D11_1_CREATE_DEVICE_CONTEXT_STATE_SINGLETHREADED : 0u;
    if (FAILED(dev1->CreateDeviceContextState(f, &fl, 1, D3D11_SDK_VERSION, __uuidof(ID3D11Device1), nullptr, ours.put()))) { error = "CreateDeviceContextState a esuat"; shutdown(); return false; }

    Com<ID3DBlob> b;
    bool ok = SUCCEEDED(compile("VSMain", "vs_5_0", b.put(), error)) && SUCCEEDED(dev->CreateVertexShader(b->GetBufferPointer(), b->GetBufferSize(), nullptr, vs.put()));
    auto px = [&](const char *e, Com<ID3D11PixelShader> &s) { return ok && SUCCEEDED(compile(e, "ps_5_0", b.put(), error)) && SUCCEEDED(dev->CreatePixelShader(b->GetBufferPointer(), b->GetBufferSize(), nullptr, s.put())); };
    ok = px("PSDown", psDown) && px("PSUp", psUp) && px("PSGrade", psGrade);

    D3D11_BUFFER_DESC bd = {}; bd.ByteWidth = sizeof(Consts); bd.Usage = D3D11_USAGE_DYNAMIC; bd.BindFlags = D3D11_BIND_CONSTANT_BUFFER; bd.CPUAccessFlags = D3D11_CPU_ACCESS_WRITE;
    D3D11_SAMPLER_DESC sd = {}; sd.Filter = D3D11_FILTER_MIN_MAG_MIP_LINEAR; sd.AddressU = sd.AddressV = sd.AddressW = D3D11_TEXTURE_ADDRESS_CLAMP; sd.MaxLOD = D3D11_FLOAT32_MAX; sd.MaxAnisotropy = 1; sd.ComparisonFunc = D3D11_COMPARISON_NEVER;
    D3D11_RASTERIZER_DESC rd = {}; rd.FillMode = D3D11_FILL_SOLID; rd.CullMode = D3D11_CULL_NONE; rd.DepthClipEnable = TRUE;
    D3D11_DEPTH_STENCIL_DESC dd = {}; dd.DepthWriteMask = D3D11_DEPTH_WRITE_MASK_ZERO; dd.DepthFunc = D3D11_COMPARISON_ALWAYS;
    ok = ok && SUCCEEDED(dev->CreateBuffer(&bd, nullptr, cb.put())) && SUCCEEDED(dev->CreateSamplerState(&sd, smp.put())) && SUCCEEDED(dev->CreateRasterizerState(&rd, rs.put())) && SUCCEEDED(dev->CreateDepthStencilState(&dd, ds.put()))
        && thumbs.create(dev, kThumbW * kThumbCols, kThumbH * kThumbRows, DXGI_FORMAT_R8G8B8A8_UNORM);
    if (!ok) { if (error.empty()) error = "nu am putut crea resursele DirectX"; std::string e = error; shutdown(); error = e; return false; }
    for (auto &t : timers) {
        D3D11_QUERY_DESC q = { D3D11_QUERY_TIMESTAMP_DISJOINT, 0 }; dev->CreateQuery(&q, t.dis.put());
        q.Query = D3D11_QUERY_TIMESTAMP; dev->CreateQuery(&q, t.a.put()); dev->CreateQuery(&q, t.b.put()); t.used = false;
    }
    return true;
}

void Renderer::shutdown() {
    for (auto &t : timers) { t.dis.reset(); t.a.reset(); t.b.reset(); t.used = false; }
    for (Chain *c : { &soft, &glow }) { for (auto &t : c->down) t.reset(); for (auto &t : c->up) t.reset(); }
    src.reset(); out.reset(); thumbs.reset(); staging.reset(); W = H = 0; fmt = DXGI_FORMAT_UNKNOWN; bb = nullptr;
    vs.reset(); psDown.reset(); psUp.reset(); psGrade.reset(); cb.reset(); smp.reset(); rs.reset(); ds.reset();
    ours.reset(); theirs.reset(); ctx1.reset(); ctx.reset(); dev1.reset(); dev = nullptr;
}

bool Renderer::resize(UINT w, UINT h, DXGI_FORMAT f) {
    if (w == W && h == H && f == fmt) return true;
    bool ok = src.create(dev, w, h, f) && out.create(dev, w, h, f);
    for (Chain *c : { &soft, &glow })
        for (int i = 0; ok && i < kLevels; i++) { // 1/2, 1/4, 1/8, 1/16; urcarea se opreste la 1/4
            ok = c->down[i].create(dev, w >> (i + 1), h >> (i + 1), DXGI_FORMAT_R8G8B8A8_UNORM);
            if (ok && i > 0 && i < kLevels) ok = c->up[i - 1].create(dev, w >> (i + 1), h >> (i + 1), DXGI_FORMAT_R8G8B8A8_UNORM);
        }
    W = ok ? w : 0; H = ok ? h : 0; fmt = ok ? f : DXGI_FORMAT_UNKNOWN;
    return ok;
}

static DXGI_FORMAT plain(DXGI_FORMAT f) { // varianta UNORM din aceeasi familie, ca sa putem copia direct
    switch (f) {
    case DXGI_FORMAT_R8G8B8A8_TYPELESS: case DXGI_FORMAT_R8G8B8A8_UNORM: case DXGI_FORMAT_R8G8B8A8_UNORM_SRGB: return DXGI_FORMAT_R8G8B8A8_UNORM;
    case DXGI_FORMAT_B8G8R8A8_TYPELESS: case DXGI_FORMAT_B8G8R8A8_UNORM: case DXGI_FORMAT_B8G8R8A8_UNORM_SRGB: return DXGI_FORMAT_B8G8R8A8_UNORM;
    case DXGI_FORMAT_R10G10B10A2_TYPELESS: case DXGI_FORMAT_R10G10B10A2_UNORM: return DXGI_FORMAT_R10G10B10A2_UNORM;
    default: return DXGI_FORMAT_UNKNOWN;
    }
}

bool Renderer::begin(ID3D11Texture2D *backbuffer) {
    D3D11_TEXTURE2D_DESC d; backbuffer->GetDesc(&d);
    DXGI_FORMAT f = plain(d.Format);
    if (f == DXGI_FORMAT_UNKNOWN || d.SampleDesc.Count != 1 || d.Width < 320 || d.Height < 200) return false;
    ctx1->SwapDeviceContextState(ours, theirs.put());
    if (!resize(d.Width, d.Height, f)) { ctx1->SwapDeviceContextState(theirs, nullptr); theirs.reset(); return false; }
    bb = backbuffer; softReady = glowReady = false;
    Timer &t = timers[ti];
    if (t.used) {
        D3D11_QUERY_DATA_TIMESTAMP_DISJOINT dj; UINT64 a = 0, b = 0;
        if (ctx->GetData(t.dis, &dj, sizeof dj, D3D11_ASYNC_GETDATA_DONOTFLUSH) == S_OK && !dj.Disjoint && dj.Frequency
            && ctx->GetData(t.a, &a, 8, D3D11_ASYNC_GETDATA_DONOTFLUSH) == S_OK && ctx->GetData(t.b, &b, 8, D3D11_ASYNC_GETDATA_DONOTFLUSH) == S_OK && b >= a) {
            float now = (float)((double)(b - a) * 1000.0 / (double)dj.Frequency); ms = ms > 0 ? ms * 0.92f + now * 0.08f : now;
        }
    }
    if (t.dis) { ctx->Begin(t.dis); ctx->End(t.a); }
    ctx->CopyResource(src.tex, bb);
    ctx->IASetInputLayout(nullptr); ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
    ctx->VSSetShader(vs, nullptr, 0); ctx->GSSetShader(nullptr, nullptr, 0); ctx->HSSetShader(nullptr, nullptr, 0); ctx->DSSetShader(nullptr, nullptr, 0);
    ctx->PSSetConstantBuffers(0, 1, &cb.p); ctx->PSSetSamplers(0, 1, &smp.p);
    ctx->RSSetState(rs); ctx->OMSetDepthStencilState(ds, 0); ctx->OMSetBlendState(nullptr, nullptr, 0xffffffff);
    return true;
}

static void viewport(ID3D11DeviceContext *c, float x, float y, float w, float h) { D3D11_VIEWPORT v = { x, y, w, h, 0, 1 }; c->RSSetViewports(1, &v); }

void Renderer::pass(ID3D11PixelShader *ps, const Target &dst, ID3D11ShaderResourceView *s, float threshold) {
    ID3D11ShaderResourceView *none[4] = {}; ctx->PSSetShaderResources(0, 4, none);
    ctx->OMSetRenderTargets(1, &dst.rtv.p, nullptr);
    ctx->PSSetShader(ps, nullptr, 0); ctx->PSSetShaderResources(0, 1, &s);
    viewport(ctx, 0, 0, (float)dst.w, (float)dst.h);
    D3D11_MAPPED_SUBRESOURCE m;
    if (FAILED(ctx->Map(cb, 0, D3D11_MAP_WRITE_DISCARD, 0, &m))) return;
    Consts c = {}; c.px[0] = 1.0f / dst.w; c.px[1] = 1.0f / dst.h; c.px[2] = (float)dst.w; c.px[3] = (float)dst.h; c.misc[1] = threshold;
    memcpy(m.pData, &c, sizeof c); ctx->Unmap(cb, 0);
    ctx->Draw(3, 0);
}

void Renderer::runChain(Chain &c, ID3D11ShaderResourceView *s, UINT, UINT, float threshold) {
    pass(psDown, c.down[0], s, threshold);
    for (int i = 1; i < kLevels; i++) pass(psDown, c.down[i], c.down[i - 1].srv);
    // up[2] = 1/16, up[1] = 1/8, up[0] = 1/4
    pass(psUp, c.up[2], c.down[3].srv); pass(psUp, c.up[1], c.up[2].srv); pass(psUp, c.up[0], c.up[1].srv);
}

void Renderer::drawGrade(const Params &p, float split, float time, UINT w, UINT h, float night, float dehaze) {
    D3D11_MAPPED_SUBRESOURCE m;
    if (FAILED(ctx->Map(cb, 0, D3D11_MAP_WRITE_DISCARD, 0, &m))) return;
    Consts c = {}; for (int i = 0; i < P_COUNT; i++) c.p[i] = p[i];
    c.p[15] = split; c.px[0] = 1.0f / w; c.px[1] = 1.0f / h; c.px[2] = (float)w; c.px[3] = (float)h; c.misc[0] = time; c.misc[2] = night; c.misc[3] = dehaze;
    memcpy(m.pData, &c, sizeof c); ctx->Unmap(cb, 0);
    ctx->PSSetShader(psGrade, nullptr, 0);
    ctx->Draw(3, 0);
}

void Renderer::grade(const Params &p, float split, float time, bool active, float night, float dehaze) {
    if (!active && night <= 0 && dehaze <= 0) { ctx->CopyResource(out.tex, src.tex); return; }
    if ((std::fabs(p[P_Clarity]) > 0.001f || night > 0 || dehaze > 0) && !softReady) { runChain(soft, src.srv, W, H, 0); softReady = true; }
    if (p[P_Bloom] > 0.0f && !glowReady) { runChain(glow, src.srv, W, H, 0.62f); glowReady = true; }
    ID3D11ShaderResourceView *none[4] = {}; ctx->PSSetShaderResources(0, 4, none);
    ctx->OMSetRenderTargets(1, &out.rtv.p, nullptr);
    ID3D11ShaderResourceView *v[4] = { src.srv, soft.up[1].srv, glow.up[0].srv, soft.down[0].srv }; ctx->PSSetShaderResources(0, 4, v);
    viewport(ctx, 0, 0, (float)W, (float)H);
    drawGrade(p, split, time, W, H, night, dehaze);
}

void Renderer::prepareThumbs(const Params *all, int n) {
    if (!softReady) { runChain(soft, src.srv, W, H, 0); softReady = true; }
    if (!glowReady) { runChain(glow, src.srv, W, H, 0.62f); glowReady = true; }
    ID3D11ShaderResourceView *none[4] = {}; ctx->PSSetShaderResources(0, 4, none);
    ctx->OMSetRenderTargets(1, &thumbs.rtv.p, nullptr);
    // la 1440p+ pornim de la 1/4, altfel de la 1/2: miniatura ramane clara fara pixeli care licaresc
    ID3D11ShaderResourceView *v[3] = { (W > 2000 ? soft.down[1] : soft.down[0]).srv, soft.up[1].srv, glow.up[0].srv }; ctx->PSSetShaderResources(0, 3, v);
    for (int i = 0; i < n && i < kThumbCols * kThumbRows; i++) thumbnail(i, all[i]);
}

void Renderer::thumbnail(int i, const Params &p) {
    viewport(ctx, (float)(i % kThumbCols * kThumbW), (float)(i / kThumbCols * kThumbH), (float)kThumbW, (float)kThumbH);
    drawGrade(p, -1, 0, kThumbW, kThumbH);
}

bool Renderer::capture(std::vector<unsigned char> &rgba, UINT &w, UINT &h) {
    D3D11_TEXTURE2D_DESC d; out.tex->GetDesc(&d);
    D3D11_TEXTURE2D_DESC sd = d; sd.Usage = D3D11_USAGE_STAGING; sd.BindFlags = 0; sd.MiscFlags = 0; sd.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
    if (staging) { D3D11_TEXTURE2D_DESC o; staging->GetDesc(&o); if (o.Width != d.Width || o.Height != d.Height || o.Format != d.Format) staging.reset(); }
    if (!staging && FAILED(dev->CreateTexture2D(&sd, nullptr, staging.put()))) return false;
    ctx->CopyResource(staging, out.tex);
    D3D11_MAPPED_SUBRESOURCE m; if (FAILED(ctx->Map(staging, 0, D3D11_MAP_READ, 0, &m))) return false;
    w = d.Width; h = d.Height; rgba.resize((size_t)w * h * 4);
    for (UINT y = 0; y < h; y++) {
        const unsigned char *s = (const unsigned char *)m.pData + (size_t)y * m.RowPitch; unsigned char *o = &rgba[(size_t)y * w * 4];
        for (UINT x = 0; x < w; x++, s += 4, o += 4) {
            if (fmt == DXGI_FORMAT_B8G8R8A8_UNORM) { o[0] = s[2]; o[1] = s[1]; o[2] = s[0]; }
            else if (fmt == DXGI_FORMAT_R10G10B10A2_UNORM) { unsigned v; memcpy(&v, s, 4); o[0] = (unsigned char)((v & 1023) >> 2); o[1] = (unsigned char)(((v >> 10) & 1023) >> 2); o[2] = (unsigned char)(((v >> 20) & 1023) >> 2); }
            else { o[0] = s[0]; o[1] = s[1]; o[2] = s[2]; }
            o[3] = 255;
        }
    }
    ctx->Unmap(staging, 0); return true;
}

void Renderer::glass() { runChain(soft, out.srv, W, H, 0); softReady = false; }

void Renderer::bindOutput() {
    ID3D11ShaderResourceView *none[4] = {}; ctx->PSSetShaderResources(0, 4, none);
    ctx->OMSetRenderTargets(1, &out.rtv.p, nullptr); viewport(ctx, 0, 0, (float)W, (float)H);
}

void Renderer::end() {
    ctx->OMSetRenderTargets(0, nullptr, nullptr);
    ID3D11ShaderResourceView *none[4] = {}; ctx->PSSetShaderResources(0, 4, none);
    ctx->CopyResource(bb, out.tex);
    Timer &t = timers[ti]; if (t.dis) { ctx->End(t.b); ctx->End(t.dis); t.used = true; } ti = (ti + 1) & 3;
    ctx1->SwapDeviceContextState(theirs, nullptr); theirs.reset(); bb = nullptr; // nu tinem referinte: jocul isi poate redimensiona fereastra
}

} // namespace consta
