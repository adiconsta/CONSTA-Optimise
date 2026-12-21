// Previzualizare fara joc: deseneaza o scena de test, trece prin motorul real si salveaza capturi (PPM).
// Nu ruleaza pe PC-ul clientilor; e pentru verificari automate.
#include "../core/menu.h"
#include <cstdio>
#include <cstring>
#include <vector>
using namespace consta;

static std::vector<unsigned char> grab(ID3D11Device *d, ID3D11DeviceContext *c, ID3D11Texture2D *t, const char *name) {
    D3D11_TEXTURE2D_DESC s; t->GetDesc(&s); s.Usage = D3D11_USAGE_STAGING; s.BindFlags = 0; s.CPUAccessFlags = D3D11_CPU_ACCESS_READ; Com<ID3D11Texture2D> r; std::vector<unsigned char> o((size_t)s.Width * s.Height * 3);
    if (FAILED(d->CreateTexture2D(&s, nullptr, r.put()))) return o; c->CopyResource(r, t); D3D11_MAPPED_SUBRESOURCE m; if (FAILED(c->Map(r, 0, D3D11_MAP_READ, 0, &m))) return o;
    for (UINT y = 0; y < s.Height; y++) { auto *p = (unsigned char *)m.pData + y * m.RowPitch; for (UINT x = 0; x < s.Width; x++) memcpy(&o[((size_t)y * s.Width + x) * 3], p + x * 4, 3); }
    c->Unmap(r, 0);
    if (name) { FILE *f = fopen(name, "wb"); fprintf(f, "P6\n%u %u\n255\n", s.Width, s.Height); fwrite(o.data(), 1, o.size(), f); fclose(f); printf("captura %s\n", name); }
    return o;
}

static int fails = 0;
#define CHECK(x) do { if (!(x)) { printf("ESEC linia %d: %s\n", __LINE__, #x); fails++; } else printf("OK    %s\n", #x); } while (0)

int main(int argc, char **argv) {
    setvbuf(stdout, nullptr, _IONBF, 0);
    const char *img = argc > 1 ? argv[1] : "scene.ppm"; bool warp = argc > 2 && !strcmp(argv[2], "warp");
    Params a = kLooks[5].p, b; std::string code = encodeShare(a); printf("cod: %s\n", code.c_str()); CHECK(decodeShare("ia: " + code + " vezi", b)); for (int i = 0; i < P_COUNT; i++) if (std::fabs(a[i] - b[i]) > 0.006f) fails++;
    std::string low = code; for (char &c : low) c = (char)tolower(c); CHECK(decodeShare(low, b)); std::string bad = code; bad[6] = bad[6] == 'A' ? 'B' : 'A'; CHECK(!decodeShare(bad, b)); CHECK(!decodeShare("CS1-123", b));
    Params hot; hot[P_Exposure] = 1; hot[P_Shadows] = 1; CHECK(compose(hot, 1, {}, true)[P_Exposure] <= 0.30f); CHECK(compose(hot, 1, {}, false)[P_Exposure] == 1.0f);
    Settings ns; ns.night = true; CHECK(nightLift(ns) == 0); ns.fair = false; CHECK(nightLift(ns) > 0);

    FILE *f = fopen(img, "rb"); if (!f) { printf("lipseste %s\n", img); return 2; } unsigned W, H; if (fscanf(f, "P6 %u %u 255", &W, &H) != 2) return 2; fgetc(f);
    std::vector<unsigned char> rgb((size_t)W * H * 3), px((size_t)W * H * 4, 255); fread(rgb.data(), 1, rgb.size(), f); fclose(f); for (size_t i = 0; i < (size_t)W * H; i++) memcpy(&px[i * 4], &rgb[i * 3], 3);
    Com<ID3D11Device> dev; Com<ID3D11DeviceContext> ctx; D3D_FEATURE_LEVEL fl = D3D_FEATURE_LEVEL_11_0;
    HRESULT hr = D3D11CreateDevice(nullptr, warp ? D3D_DRIVER_TYPE_WARP : D3D_DRIVER_TYPE_HARDWARE, nullptr, 0, &fl, 1, D3D11_SDK_VERSION, dev.put(), nullptr, ctx.put()); if (FAILED(hr)) { printf("D3D11: %08lx\n", hr); return 3; }
    D3D11_TEXTURE2D_DESC t = {}; t.Width = W; t.Height = H; t.MipLevels = t.ArraySize = 1; t.Format = DXGI_FORMAT_R8G8B8A8_UNORM; t.SampleDesc.Count = 1; t.BindFlags = D3D11_BIND_RENDER_TARGET; D3D11_SUBRESOURCE_DATA sd = { px.data(), W * 4, 0 };
    Com<ID3D11Texture2D> bb; dev->CreateTexture2D(&t, &sd, bb.put());
    std::string clip; int shots = 0; unsigned shotW = 0; App app; remove("test.ini"); app.clipboardGet = [&] { return clip; }; app.clipboardSet = [&](const std::string &s) { clip = s; };
    app.saveShot = [&](std::vector<unsigned char> &&p, unsigned w, unsigned) { shots++; shotW = w; return std::string("test"); };
    if (!app.init(dev, "test.ini")) { printf("init: %s\n", app.render.error.c_str()); return 4; }
    float mx = W / 2.0f, my = H / 2.0f; bool btn = false; float dt = 1 / 30.0f;
    auto run = [&](int n, int key = 0, int key2 = 0, float wheel = 0) { for (int i = 0; i < n; i++) { ctx->UpdateSubresource(bb, 0, nullptr, px.data(), W * 4, 0); Input in; in.dt = dt; in.mx = mx; in.my = my; in.wheel = wheel; in.down[1] = btn; if (key2) in.down[key2] = true; if (key && i == 0) in.down[key] = in.pressed[key] = true; app.frame(bb, in); } };
    auto shot = [&](const char *n) { return grab(dev, ctx, bb, n); };
    auto click = [&](float x, float y) { mx = x; my = y; run(2); btn = true; run(2); btn = false; run(14); };
    auto diff = [&](const std::vector<unsigned char> &p, UINT x0, UINT x1, UINT y0, UINT y1) { double s = 0; size_t n = 0; for (UINT y = y0; y < y1; y++) for (UINT x = x0; x < x1; x++) for (int k = 0; k < 3; k++) { size_t i = ((size_t)y * W + x) * 3 + k; s += std::abs((int)p[i] - rgb[i]); n++; } return s / n; };
    if (argc > 2 && !strcmp(argv[argc - 1], "haze")) { // filtrul anti-ceata pe o scena cu ceata: contrastul din departare trebuie sa creasca
        auto stdev = [&](const std::vector<unsigned char> &p) { double m = 0, q = 0; size_t n = 0; for (UINT y = H / 5; y < H / 2; y++) for (UINT x = W / 4; x < W * 3 / 4; x++) { double l = p[((size_t)y * W + x) * 3 + 1]; m += l; q += l * l; n++; } m /= n; return std::sqrt(q / n - m * m); };
        app.set.welcome = false; app.set.fair = false; run(20); auto a0 = shot("haze-0.ppm"); app.set.dehaze = 1; run(40); auto a1 = shot("haze-1.ppm"); app.set.fair = true; run(40); auto a2 = shot("haze-fair.ppm");
        double s0 = stdev(a0), s1 = stdev(a1), s2 = stdev(a2); printf("contrast departare: fara %.1f, anti-ceata %.1f, fair-play %.1f\n", s0, s1, s2);
        CHECK(s1 > s0 * 1.4); CHECK(s2 > s0 && s2 < s1);
        app.shutdown(); return fails ? 1 : 0;
    }
    Layout L = layout((float)W, (float)H, 1, false); float S = L.S, top = L.bodyY + 72 * S;
    auto nav = [&](int tab) { click(L.navCenterX(), L.navItemY(tab) + 31 * S); };

    // starea jocului trebuie sa ramana neatinsa
    D3D11_VIEWPORT vp = { 1, 2, 33, 44, 0, 1 }, vq; UINT one = 1; ctx->RSSetViewports(1, &vp); ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_LINELIST);
    run(40); CHECK(!app.menuOpen()); run(30, 0x2D); CHECK(app.menuOpen()); shot("0-acasa.ppm");
    D3D11_PRIMITIVE_TOPOLOGY tp; ctx->RSGetViewports(&one, &vq); ctx->IAGetPrimitiveTopology(&tp); CHECK(vq.Width == 33 && vq.TopLeftY == 2); CHECK(tp == D3D11_PRIMITIVE_TOPOLOGY_LINELIST);
    nav(T_Looks); CHECK(app.tab == T_Looks);
    float g = 10 * S, cw = (L.innerW - g) / 2, ch = cw * 9 / 16 + 32 * S, gy = top + 24 * S;
    click(L.innerX + cw + g + cw / 2, gy + 2 * (ch + g) + ch / 2); CHECK(app.set.state.look == 5); shot("1-look-uri.ppm");
    run(60, 0, 0, -1); shot("2-look-uri-jos.ppm");
    nav(T_Image); CHECK(app.tab == T_Image); click(L.innerX + L.innerW * 0.7f, top + 6 * S + 33 * S); CHECK(app.set.state.intensity < 0.9f && app.set.state.intensity > 0.5f); shot("3-imagine.ppm");
    nav(T_World); CHECK(app.tab == T_World); app.fx[FX_Clouds].available = app.fx[FX_Rain].available = true; app.set.fx[FX_Clouds] = true; run(30); shot("4-lume.ppm");
    nav(T_Cross); CHECK(app.tab == T_Cross); click(L.innerX + L.innerW / 2, top + 29 * S); CHECK(app.set.cross.on); run(10); auto c5 = shot("5-crosshair.ppm");
    nav(T_Settings); CHECK(app.tab == T_Settings); click(L.innerX + L.innerW - 40 * S, top + 24 * S + 29 * S); run(4, 0x76, 0x11); CHECK(app.set.binds[B_Menu].vk == 0x76 && app.set.binds[B_Menu].ctrl);
    shot("6-setari.ppm"); run(30, 0x76, 0x11); CHECK(!app.menuOpen()); auto g7 = shot("7-joc-crosshair.ppm"); run(30, 0x76, 0x11); CHECK(app.menuOpen());
    nav(T_Home); CHECK(app.tab == T_Home); click(L.innerX + L.innerW * 0.75f, top + (24 + 132 + 12 + 24 + 20) * S); CHECK(shots == 1 && shotW == W);
    app.set.fps = true; app.set.benchSeconds = 4; dt = 0.05f; click(L.innerX + L.innerW / 2, top + (24 + 132 + 12 + 24 + 40 + 8 + 30 + 24 + 6 + 30 + 38 + 10 + 20) * S); CHECK(app.benchPhase == 1); CHECK(!app.menuOpen());
    run(40); shot("8-benchmark.ppm"); run(160); CHECK(app.bench.done && app.bench.fpsOn > 0 && app.bench.fpsOff > 0); dt = 1 / 30.0f; run(30, 0x76, 0x11); run(20); shot("9-benchmark-gata.ppm");
    click(L.innerX + L.innerW / 4, top + (24 + 132 + 12 + 24 + 20) * S); CHECK(app.compare); run(10); shot("10-compara.ppm");
    app.set.english = true; app.set.left = true; app.set.fair = false; app.set.night = true; app.compare = false; nav(T_Image); app.selectForTest(10); run(30); shot("11-engleza-stanga.ppm");
    run(30, 0x76, 0x11); app.set.cross.on = false; app.set.fps = false; app.locked = "Contul tău nu are acces la CONSTA Shaders."; run(20); auto lk = shot(nullptr); CHECK(diff(lk, 0, W / 3, H / 2, H) < 1.5);
    run(30, 0x76, 0x11); CHECK(app.menuOpen()); auto lk2 = shot("12-blocat.ppm"); CHECK(diff(lk2, W * 5 / 100, W * 25 / 100, H * 45 / 100, H * 55 / 100) > 10);
    app.locked.clear(); run(30, 0x76, 0x11); run(60); app.shutdown(); Settings s2; load(s2, "test.ini"); CHECK(s2.state.look == 10 && s2.english && s2.left && s2.binds[B_Menu].vk == 0x76 && s2.night);
    printf("cost GPU %.2f ms; esecuri: %d\n", app.render.gpuMs(), fails); return fails ? 1 : 0;
}
