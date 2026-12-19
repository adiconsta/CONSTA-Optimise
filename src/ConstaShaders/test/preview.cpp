// Previzualizare fara joc: deseneaza o scena de test, trece prin motorul real si salveaza capturi (BMP).
// Nu ruleaza pe PC-ul clientilor; e pentru verificari automate.
#include "../core/menu.h"
#include <cstdio>
#include <vector>
using namespace consta;

static bool savePng(ID3D11Device *d, ID3D11DeviceContext *c, ID3D11Texture2D *t, const char *name) {
    D3D11_TEXTURE2D_DESC s; t->GetDesc(&s); s.Usage = D3D11_USAGE_STAGING; s.BindFlags = 0; s.CPUAccessFlags = D3D11_CPU_ACCESS_READ; Com<ID3D11Texture2D> r; if (FAILED(d->CreateTexture2D(&s, nullptr, r.put()))) return false;
    c->CopyResource(r, t); D3D11_MAPPED_SUBRESOURCE m; if (FAILED(c->Map(r, 0, D3D11_MAP_READ, 0, &m))) return false;
    FILE *f = fopen(name, "wb"); fprintf(f, "P6\n%u %u\n255\n", s.Width, s.Height); std::vector<unsigned char> row(s.Width * 3);
    for (UINT y = 0; y < s.Height; y++) { auto *p = (unsigned char *)m.pData + y * m.RowPitch; for (UINT x = 0; x < s.Width; x++) { row[x * 3] = p[x * 4]; row[x * 3 + 1] = p[x * 4 + 1]; row[x * 3 + 2] = p[x * 4 + 2]; } fwrite(row.data(), 1, row.size(), f); }
    fclose(f); c->Unmap(r, 0); printf("captura %s\n", name); return true;
}

static int fails = 0;
#define CHECK(x) do { if (!(x)) { printf("ESEC linia %d: %s\n", __LINE__, #x); fails++; } } while (0)

int main(int argc, char **argv) {
    const char *img = argc > 1 ? argv[1] : "scene.ppm"; bool warp = argc > 2 && !strcmp(argv[2], "warp");
    // cod de partajare: dus-intors, litere mici, cod stricat
    Params a = kLooks[2].p, b; std::string code = encodeShare(a); printf("cod: %s\n", code.c_str()); CHECK(decodeShare("ia: " + code + " vezi", b)); for (int i = 0; i < P_COUNT; i++) CHECK(std::fabs(a[i] - b[i]) < 0.006f);
    std::string low = code; for (char &c : low) c = (char)tolower(c); CHECK(decodeShare(low, b)); std::string bad = code; bad[6] = bad[6] == 'A' ? 'B' : 'A'; CHECK(!decodeShare(bad, b)); CHECK(!decodeShare("CS1-123", b)); CHECK(!decodeShare("", b));
    Params hot; hot[P_Exposure] = 1; hot[P_Shadows] = 1; CHECK(compose(hot, 1, {}, true)[P_Exposure] <= 0.30f); CHECK(compose(hot, 1, {}, false)[P_Exposure] == 1.0f);

    FILE *f = fopen(img, "rb"); if (!f) { printf("lipseste %s\n", img); return 2; } unsigned W, H; if (fscanf(f, "P6 %u %u 255", &W, &H) != 2) return 2; fgetc(f);
    std::vector<unsigned char> rgb(W * H * 3), px(W * H * 4, 255); fread(rgb.data(), 1, rgb.size(), f); fclose(f); for (size_t i = 0; i < (size_t)W * H; i++) memcpy(&px[i * 4], &rgb[i * 3], 3);
    Com<ID3D11Device> dev; Com<ID3D11DeviceContext> ctx; D3D_FEATURE_LEVEL fl = D3D_FEATURE_LEVEL_11_0;
    HRESULT hr = D3D11CreateDevice(nullptr, warp ? D3D_DRIVER_TYPE_WARP : D3D_DRIVER_TYPE_HARDWARE, nullptr, 0, &fl, 1, D3D11_SDK_VERSION, dev.put(), nullptr, ctx.put()); if (FAILED(hr)) { printf("D3D11: %08lx\n", hr); return 3; }
    D3D11_TEXTURE2D_DESC t = {}; t.Width = W; t.Height = H; t.MipLevels = t.ArraySize = 1; t.Format = DXGI_FORMAT_R8G8B8A8_UNORM; t.SampleDesc.Count = 1; t.BindFlags = D3D11_BIND_RENDER_TARGET; D3D11_SUBRESOURCE_DATA sd = { px.data(), W * 4, 0 };
    Com<ID3D11Texture2D> bb; dev->CreateTexture2D(&t, &sd, bb.put());
    std::string clip; App app; remove("test.ini"); app.clipboardGet = [&] { return clip; }; app.clipboardSet = [&](const std::string &s) { clip = s; };
    if (!app.init(dev, "test.ini")) { printf("init: %s\n", app.render.error.c_str()); return 4; }
    float mx = W / 2.0f, my = H / 2.0f; bool btn = false;
    auto run = [&](int n, int key = 0, int key2 = 0, float wheel = 0) { for (int i = 0; i < n; i++) { ctx->UpdateSubresource(bb, 0, nullptr, px.data(), W * 4, 0); Input in; in.dt = 1 / 30.0f; in.mx = mx; in.my = my; in.wheel = wheel; in.down[1] = btn; if (key2) in.down[key2] = true; if (key && i == 0) in.down[key] = in.pressed[key] = true; app.frame(bb, in); } };
    auto shot = [&](const char *n) { savePng(dev, ctx, bb, n); };
    float S = std::max(0.62f, H / 1080.0f), pw = 452 * S, x0 = W - 24 * S - pw + 20 * S, y0 = (H - std::min(H - 48 * S, 1000 * S)) / 2 + 20 * S, iw = 412 * S;
    auto click = [&](float x, float y) { mx = x; my = y; run(2); btn = true; run(2); btn = false; run(14); };
    // starea jocului trebuie sa ramana neatinsa
    D3D11_VIEWPORT vp = { 1, 2, 33, 44, 0, 1 }, vq; UINT one = 1; ctx->RSSetViewports(1, &vp); ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_LINELIST);
    run(40); CHECK(!app.menuOpen()); run(30, 0x2D); CHECK(app.menuOpen());
    D3D11_PRIMITIVE_TOPOLOGY tp; ctx->RSGetViewports(&one, &vq); ctx->IAGetPrimitiveTopology(&tp); CHECK(vq.Width == 33 && vq.TopLeftY == 2); CHECK(tp == D3D11_PRIMITIVE_TOPOLOGY_LINELIST);
    float g = 10 * S, cw = (iw - g) / 2, ch = cw * 9 / 16 + 32 * S, ly = y0 + (58 + 60 + 16 + 27) * S;
    click(x0 + cw / 2, ly + ch + g + ch / 2); CHECK(app.set.state.look == 2); shot("1-look-uri.ppm");
    run(60, 0, 0, -1); shot("2-look-uri-jos.ppm");
    click(x0 + iw * 3 / 8, y0 + 90 * S); CHECK(app.tab == 1); click(x0 + iw * 0.7f, y0 + (134 + 5 + 33) * S); CHECK(app.set.state.intensity < 0.9f); click(x0 + iw * 0.62f, y0 + (134 + 75 + 27 + 4 + 46 + 33) * S); CHECK(app.set.state.adjust[P_Contrast] > 0.1f); shot("3-imagine.ppm");
    click(x0 + iw * 5 / 8, y0 + 90 * S); CHECK(app.tab == 2); app.fx[FX_Clouds].available = app.fx[FX_Rain].available = true; app.set.fx[FX_Clouds] = true; run(30); shot("4-efecte.ppm");
    click(x0 + iw * 7 / 8, y0 + 90 * S); CHECK(app.tab == 3); shot("5-setari.ppm");
    click(x0 + iw - 40 * S, y0 + (134 + 27 + 30) * S); run(4, 0x76, 0x11); CHECK(app.set.binds[B_Menu].vk == 0x76 && app.set.binds[B_Menu].ctrl); run(2, 0x2D); CHECK(app.menuOpen()); run(30, 0x76, 0x11); CHECK(!app.menuOpen()); shot("6-doar-joc.ppm"); run(30, 0x76, 0x11); CHECK(app.menuOpen());
    click(x0 + iw / 8, y0 + 90 * S); click(x0 + iw - 70 * S, (H - y0) - (72 - 20 - 30) * S); CHECK(app.compare); run(10); shot("7-compara.ppm");
    app.set.english = true; app.set.left = true; app.selectForTest(5); run(30); shot("8-engleza-stanga.ppm");
    run(60); app.shutdown(); Settings s2; load(s2, "test.ini"); CHECK(s2.state.look == 5 && s2.english && s2.left && s2.binds[B_Menu].vk == 0x76);
    printf("cost GPU %.2f ms; esecuri: %d\n", app.render.gpuMs(), fails); return fails ? 1 : 0;
}
