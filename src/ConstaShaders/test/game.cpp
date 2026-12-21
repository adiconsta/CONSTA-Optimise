// Un „joc” mic pentru verificari automate: fereastra DirectX 11 (WARP), o strada ca fundal si un strat de „nori” desenat cu alt shader.
// Incarca ReShade-ul adevarat (dxgi.dll din acelasi folder) si add-on-ul, apasa taste si salveaza ce s-ar vedea pe ecran.
#include <windows.h>
#include <d3d11.h>
#include <dxgi1_4.h>
#include <d3dcompiler.h>
#include <cstdio>
#include <cstring>
#include <cmath>
#include <fstream>
#include <vector>
#include "../core/menu.h"
static const char *SH = R"(Texture2D t:register(t0);SamplerState s:register(s0);struct V{float4 p:SV_Position;float2 u:TEXCOORD0;};
V VS(uint i:SV_VertexID){V o;o.u=float2((i<<1)&2,i&2);o.p=float4(o.u*float2(2,-2)+float2(-1,1),0,1);return o;}
cbuffer fog_globals:register(b1){float4 gFogTint;};
cbuffer misc_globals:register(b2){float4 gPad;float gGlobalFogIntensity;};
float4 PSScene(V i):SV_Target{return float4(lerp(t.Sample(s,i.u).rgb*gFogTint.rgb,float3(0.80,0.82,0.86),saturate(gGlobalFogIntensity)*0.7),1);}
float4 PSCloud(V i):SV_Target{float a=saturate(1-length((i.u-float2(.35,.2))*float2(2.2,6)));return float4(1,1,1,a*.9);})";
static LRESULT CALLBACK proc(HWND w, UINT m, WPARAM a, LPARAM b) { return DefWindowProcW(w, m, a, b); }
static int fails = 0;
static void check(bool ok, const char *what) { printf("%s %s\n", ok ? "OK   " : "ESEC ", what); if (!ok) fails++; }
// Serverele de test nu au placa video, iar ReShade refuza adaptorul software dupa nume. Doar aici, in test, il prezentam ca pe unul obisnuit.
static HRESULT(STDMETHODCALLTYPE *realDesc)(IDXGIAdapter *, DXGI_ADAPTER_DESC *);
static HRESULT STDMETHODCALLTYPE testDesc(IDXGIAdapter *a, DXGI_ADAPTER_DESC *d) { HRESULT h = realDesc(a, d); if (SUCCEEDED(h) && d->DeviceId == 0x8C) { d->VendorId = 0x10DE; d->DeviceId = 1; } return h; }
int main(int argc, char **argv) {
    setvbuf(stdout, nullptr, _IONBF, 0); bool dev = argc > 2 && !strcmp(argv[2], "dev"), lockedRun = argc > 2 && !strcmp(argv[2], "locked"), valuesRun = argc > 2 && !strcmp(argv[2], "values"), fogRun = argc > 2 && !strcmp(argv[2], "fog");
    FILE *f = fopen(argv[1], "rb"); unsigned W = 0, H = 0; if (!f || fscanf(f, "P6 %u %u 255", &W, &H) != 2) return 2; fgetc(f); std::vector<unsigned char> rgb((size_t)W * H * 3), px((size_t)W * H * 4, 255); fread(rgb.data(), 1, rgb.size(), f); fclose(f);
    for (size_t i = 0; i < (size_t)W * H; i++) memcpy(&px[i * 4], &rgb[i * 3], 3);
    WNDCLASSW wc = {}; wc.lpfnWndProc = proc; wc.hInstance = GetModuleHandleW(nullptr); wc.lpszClassName = L"grcWindow"; RegisterClassW(&wc);
    HWND w = CreateWindowExW(0, L"grcWindow", L"test", WS_POPUP | WS_VISIBLE, 0, 0, W, H, nullptr, nullptr, wc.hInstance, nullptr); SetForegroundWindow(w);
    DXGI_SWAP_CHAIN_DESC sd = {}; sd.BufferDesc.Width = W; sd.BufferDesc.Height = H; sd.BufferDesc.Format = DXGI_FORMAT_R8G8B8A8_UNORM; sd.SampleDesc.Count = 1; sd.BufferUsage = DXGI_USAGE_RENDER_TARGET_OUTPUT; sd.BufferCount = 1; sd.OutputWindow = w; sd.Windowed = TRUE; sd.SwapEffect = DXGI_SWAP_EFFECT_SEQUENTIAL;
    ID3D11Device *d; ID3D11DeviceContext *c; IDXGISwapChain *sc; D3D_FEATURE_LEVEL fl = D3D_FEATURE_LEVEL_11_0;
    // ReShade sare peste D3D_DRIVER_TYPE_WARP, asa ca alegem explicit adaptorul software
    IDXGIFactory4 *fac = nullptr; IDXGIAdapter *ad = nullptr; CreateDXGIFactory1(IID_PPV_ARGS(&fac)); if (fac) fac->EnumWarpAdapter(IID_PPV_ARGS(&ad));
    if (ad) { void **vt = *(void ***)ad; DWORD old; VirtualProtect(&vt[8], sizeof(void *), PAGE_READWRITE, &old); realDesc = (decltype(realDesc))vt[8]; vt[8] = (void *)&testDesc; }
    if (FAILED(D3D11CreateDeviceAndSwapChain(ad, D3D_DRIVER_TYPE_UNKNOWN, nullptr, 0, &fl, 1, D3D11_SDK_VERSION, &sd, &sc, &d, nullptr, &c))) { printf("fara DirectX\n"); return 3; }
    ID3DBlob *b = nullptr, *e = nullptr; ID3D11VertexShader *vs; ID3D11PixelShader *ps, *pc; auto comp = [&](const char *n, const char *m) { b = nullptr; if (FAILED(D3DCompile(SH, strlen(SH), nullptr, nullptr, nullptr, n, m, 0, 0, &b, &e))) { printf("%s\n", e ? (char *)e->GetBufferPointer() : "?"); exit(5); } };
    comp("VS", "vs_5_0"); d->CreateVertexShader(b->GetBufferPointer(), b->GetBufferSize(), nullptr, &vs); comp("PSScene", "ps_5_0"); d->CreatePixelShader(b->GetBufferPointer(), b->GetBufferSize(), nullptr, &ps);
    comp("PSCloud", "ps_5_0"); d->CreatePixelShader(b->GetBufferPointer(), b->GetBufferSize(), nullptr, &pc);
    if (dev) { unsigned long long h; memcpy(&h, (char *)b->GetBufferPointer() + 4, 8); std::ofstream m("consta-fxmap.txt"); char t[64]; snprintf(t, sizeof t, "clouds %016llx\n", h); m << t; }
    D3D11_TEXTURE2D_DESC td = {}; td.Width = W; td.Height = H; td.MipLevels = td.ArraySize = 1; td.Format = DXGI_FORMAT_R8G8B8A8_UNORM; td.SampleDesc.Count = 1; td.BindFlags = D3D11_BIND_SHADER_RESOURCE; D3D11_SUBRESOURCE_DATA in = { px.data(), W * 4, 0 }; ID3D11Texture2D *tx; d->CreateTexture2D(&td, &in, &tx); ID3D11ShaderResourceView *sv; d->CreateShaderResourceView(tx, nullptr, &sv);
    D3D11_SAMPLER_DESC ss = {}; ss.Filter = D3D11_FILTER_MIN_MAG_MIP_LINEAR; ss.AddressU = ss.AddressV = ss.AddressW = D3D11_TEXTURE_ADDRESS_CLAMP; ss.ComparisonFunc = D3D11_COMPARISON_NEVER; ID3D11SamplerState *sm; d->CreateSamplerState(&ss, &sm);
    D3D11_BLEND_DESC bd = {}; bd.RenderTarget[0] = { TRUE, D3D11_BLEND_SRC_ALPHA, D3D11_BLEND_INV_SRC_ALPHA, D3D11_BLEND_OP_ADD, D3D11_BLEND_ONE, D3D11_BLEND_ZERO, D3D11_BLEND_OP_ADD, 15 }; ID3D11BlendState *bs; d->CreateBlendState(&bd, &bs);
    // un buffer de constante cu nume, ca in GTA: add-on-ul trebuie sa-l recunoasca dupa nume si sa-i poata schimba valoarea
    D3D11_BUFFER_DESC cbd = {}; cbd.ByteWidth = 16; cbd.BindFlags = D3D11_BIND_CONSTANT_BUFFER; ID3D11Buffer *fogCb; d->CreateBuffer(&cbd, nullptr, &fogCb); const float one[4] = { 1, 1, 1, 1 };
    cbd.ByteWidth = 32; ID3D11Buffer *miscCb; d->CreateBuffer(&cbd, nullptr, &miscCb); const float misc[8] = { 0, 0, 0, 0, fogRun ? 1.0f : 0.0f, 0, 0, 0 }; // ceata „jocului”: doar in testul fog
    ID3D11Texture2D *bb = nullptr; ID3D11RenderTargetView *rt = nullptr; auto target = [&] { sc->GetBuffer(0, IID_PPV_ARGS(&bb)); d->CreateRenderTargetView(bb, nullptr, &rt); }; target();
    std::vector<unsigned char> last; UINT lw = 0, lh = 0;
    auto grab = [&](const char *name) { D3D11_TEXTURE2D_DESC s; bb->GetDesc(&s); s.Usage = D3D11_USAGE_STAGING; s.BindFlags = 0; s.MiscFlags = 0; s.CPUAccessFlags = D3D11_CPU_ACCESS_READ; ID3D11Texture2D *r; d->CreateTexture2D(&s, nullptr, &r); c->CopyResource(r, bb); D3D11_MAPPED_SUBRESOURCE m; c->Map(r, 0, D3D11_MAP_READ, 0, &m);
        lw = s.Width; lh = s.Height; last.resize((size_t)lw * lh * 3); for (UINT y = 0; y < lh; y++) for (UINT x = 0; x < lw; x++) memcpy(&last[((size_t)y * lw + x) * 3], (char *)m.pData + y * m.RowPitch + x * 4, 3); c->Unmap(r, 0); r->Release();
        if (name) { FILE *o = fopen(name, "wb"); fprintf(o, "P6\n%u %u\n255\n", lw, lh); fwrite(last.data(), 1, last.size(), o); fclose(o); } return last; };
    auto frames = [&](int n) { for (int i = 0; i < n; i++) { MSG m; while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) { TranslateMessage(&m); DispatchMessageW(&m); }
        D3D11_TEXTURE2D_DESC s; bb->GetDesc(&s); D3D11_VIEWPORT v = { 0, 0, (float)s.Width, (float)s.Height, 0, 1 }; c->RSSetViewports(1, &v); c->OMSetRenderTargets(1, &rt, nullptr); c->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST); c->VSSetShader(vs, nullptr, 0); c->PSSetShaderResources(0, 1, &sv); c->PSSetSamplers(0, 1, &sm);
        c->UpdateSubresource(fogCb, 0, nullptr, one, 0, 0); c->PSSetConstantBuffers(1, 1, &fogCb); c->UpdateSubresource(miscCb, 0, nullptr, misc, 0, 0); c->PSSetConstantBuffers(2, 1, &miscCb); c->OMSetBlendState(nullptr, nullptr, ~0u); c->PSSetShader(ps, nullptr, 0); c->Draw(3, 0); c->OMSetBlendState(bs, nullptr, ~0u); c->PSSetShader(pc, nullptr, 0); c->Draw(3, 0); sc->Present(0, 0); Sleep(15); } };
    auto key = [&](WORD k) { PostMessageW(w, WM_KEYDOWN, k, 1 | (MapVirtualKeyW(k, 0) << 16)); frames(3); PostMessageW(w, WM_KEYUP, k, 0xC0000001 | (MapVirtualKeyW(k, 0) << 16)); frames(3); };
    auto move = [&](int x, int y) { SetCursorPos(x, y); PostMessageW(w, WM_MOUSEMOVE, 0, MAKELPARAM(x, y)); frames(3); };
    auto click = [&](int x, int y) { move(x, y); PostMessageW(w, WM_LBUTTONDOWN, MK_LBUTTON, MAKELPARAM(x, y)); frames(4); PostMessageW(w, WM_LBUTTONUP, 0, MAKELPARAM(x, y)); frames(4); };
    auto diff = [&](const std::vector<unsigned char> &a, const std::vector<unsigned char> &z, UINT x0, UINT x1, UINT y0, UINT y1) { double s = 0; size_t n = 0; for (UINT y = y0; y < y1; y++) for (UINT x = x0; x < x1; x++) for (int k = 0; k < 3; k++) { size_t i = ((size_t)y * lw + x) * 3 + k; s += std::abs((int)a[i] - z[i]); n++; } return n ? s / n : 0; };
    auto chan = [&](const std::vector<unsigned char> &a, int k) { double t = 0; size_t n = 0; for (UINT y = lh / 2; y < lh; y++) for (UINT x = 0; x < lw / 3; x++) { t += a[((size_t)y * lw + x) * 3 + k]; n++; } return t / n; };
    frames(260); auto base = grab("r0-inainte.ppm");
    if (fogRun) { // „Fara ceata” cu ceata ramasa 0%: valoarea gGlobalFogIntensity a jocului ajunge 0, ceata dispare; oprit = ceata revine
        check(std::abs(chan(base, 1) - chan(rgb, 1)) < 4, "Fara ceata scoate ceata jocului (gGlobalFogIntensity = 0)");
        PostMessageW(w, WM_KEYDOWN, VK_CONTROL, 1); frames(2); key(VK_INSERT); PostMessageW(w, WM_KEYUP, VK_CONTROL, 0xC0000001); frames(40);
        auto off = grab("r1-ceata-joc.ppm"); check(chan(off, 1) > chan(rgb, 1) + 25, "cu shaderele oprite, ceata jocului revine");
        rt->Release(); bb->Release(); c->ClearState(); c->Flush(); sc->Release(); printf("esecuri: %d\n", fails); return fails ? 1 : 0;
    }
    if (valuesRun) { // consta-tweaks.txt pune fog_globals.gFogTint.x pe 0: rosul dispare doar cat shaderele sunt pornite
        check(chan(base, 0) < chan(rgb, 0) * 0.15 && chan(base, 1) > chan(rgb, 1) * 0.85, "valoarea schimbata ajunge in joc (fog_globals.gFogTint.x = 0)");
        PostMessageW(w, WM_KEYDOWN, VK_CONTROL, 1); frames(2); key(VK_INSERT); PostMessageW(w, WM_KEYUP, VK_CONTROL, 0xC0000001); frames(40);
        auto off = grab("r1-valori-oprite.ppm"); check(chan(off, 0) > chan(rgb, 0) * 0.9, "cu shaderele oprite, jocul primeste valoarea lui");
        rt->Release(); bb->Release(); c->ClearState(); c->Flush(); sc->Release(); printf("esecuri: %d\n", fails); return fails ? 1 : 0;
    } check(GetModuleHandleW(L"consta-shaders.addon64") != nullptr, "add-on-ul e incarcat de ReShade"); check(diff(base, rgb, 0, lw / 3, lh / 2, lh) < 1.5, "fara look, imaginea jocului e neschimbata");
    consta::Layout L = consta::layout((float)lw, (float)lh, 1, false); float S = L.S, top = L.bodyY + 72 * S;
    auto nav = [&](int t) { click((int)L.navCenterX(), (int)(L.navItemY(t) + 31 * S)); frames(30); };
    key(VK_INSERT); frames(70); auto m1 = grab("r1-meniu.ppm"); check(diff(m1, base, lw * 72 / 100, lw * 97 / 100, lh * (lockedRun ? 44 : 10) / 100, lh * (lockedRun ? 56 : 90) / 100) > 15, "tasta Insert deschide meniul");
    if (lockedRun) {
        check(diff(m1, base, 0, lw / 3, lh / 2, lh) < 1.5, "fara licenta, look-ul salvat nu se aplica");
        key(VK_INSERT); frames(60); auto z = grab("r2-inchis.ppm"); check(diff(z, base, 0, lw, 0, lh) < 1.5, "fara licenta, jocul ramane neatins");
        rt->Release(); bb->Release(); c->ClearState(); c->Flush(); sc->Release(); printf("esecuri: %d\n", fails); return fails ? 1 : 0;
    }
    nav(consta::T_Looks); float g = 10 * S, cw = (L.innerW - g) / 2, ch = cw * 9 / 16 + 32 * S, gy = top + 24 * S;
    click((int)(L.innerX + cw + g + cw / 2), (int)(gy + 2 * (ch + g) + ch / 2)); frames(70); auto m2 = grab("r2-cinematic.ppm"); check(diff(m2, base, 0, lw / 3, lh / 2, lh) > 3, "click pe Cinematic schimba imaginea");
    if (dev) { nav(consta::T_World); auto a = grab("r3-lume.ppm"); click((int)(L.innerX + L.innerW / 2), (int)(top + (24 + 58 + 16 + 24 + 29) * S)); frames(60); auto z = grab("r4-fara-nori.ppm"); check(diff(a, z, lw * 30 / 100, lw * 40 / 100, lh * 15 / 100, lh * 25 / 100) > 15, "Fara nori opreste doar stratul de nori"); check(diff(a, z, 0, lw / 3, lh * 7 / 10, lh) < 3, "restul scenei ramane la fel"); }
    key(VK_INSERT); frames(60); auto g5 = grab("r5-joc.ppm"); check(diff(g5, m2, lw * 80 / 100, lw * 97 / 100, lh / 10, lh * 9 / 10) > 15, "Insert inchide meniul"); check(diff(g5, base, 0, lw / 3, lh / 2, lh) > 3, "look-ul ramane pornit cu meniul inchis");
    // jocul isi schimba rezolutia: add-on-ul nu are voie sa tina referinte la vechea imagine
    rt->Release(); bb->Release(); c->ClearState(); c->Flush(); HRESULT hr = sc->ResizeBuffers(0, 1280, 720, DXGI_FORMAT_UNKNOWN, 0); check(SUCCEEDED(hr), "ResizeBuffers merge (schimbare de rezolutie)"); target(); frames(30); auto q0 = grab(nullptr); key(VK_INSERT); frames(60); auto q1 = grab("r6-720p.ppm"); check(lw == 1280 && diff(q0, q1, lw * 80 / 100, lw * 97 / 100, lh / 10, lh * 9 / 10) > 15, "meniul merge si la 720p");
    frames(60); std::ifstream ini("consta-shaders.ini"); std::string all((std::istreambuf_iterator<char>(ini)), {}); check(all.find("look=5") != std::string::npos, "setarile sunt salvate");
    rt->Release(); bb->Release(); c->ClearState(); c->Flush(); sc->Release(); frames(0); printf("esecuri: %d\n", fails); return fails ? 1 : 0;
}
