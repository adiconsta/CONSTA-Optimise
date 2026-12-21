// Meniul din joc. Nu stie nimic de ReShade: primeste tastele si cadrul, intoarce ce s-a schimbat.
#pragma once
#include "renderer.h"
#include "settings.h"
#include <functional>

struct ImGuiContext; struct ImFont;

namespace consta {

struct Input { // citit o data pe cadru
    float mx = 0, my = 0, wheel = 0, dt = 1 / 60.0f;
    bool down[256] = {}, pressed[256] = {};
};

struct FxInfo { bool available = false; }; // completat de stratul de shadere al jocului

enum Tab { T_Home, T_Looks, T_Image, T_World, T_Cross, T_Settings, T_COUNT };

/// Pozitia meniului pe ecran. Aceeasi functie e folosita la desenare si in teste.
struct Layout {
    float S, x, y, w, h, headH, bodyY, navW, navH, contentX, contentW, innerX, innerW, pad;
    float navItemY(int tab) const { return tab == T_Settings ? bodyY + navH - 12 * S - 62 * S : bodyY + 12 * S + tab * 68 * S; }
    float navCenterX() const { return x + navW / 2; }
};
inline Layout layout(float W, float H, float scale, bool left) {
    Layout L; L.S = std::max(0.62f, H / 1080.0f) * scale; float S = L.S, m = std::min(24 * S, W * 0.03f);
    L.w = std::min(600 * S, W * 0.96f); L.h = std::min(H - 2 * m, 900 * S); L.x = left ? m : W - m - L.w; L.y = (H - L.h) / 2;
    L.headH = 64 * S; L.bodyY = L.y + L.headH + 10 * S; L.navW = 84 * S; L.navH = L.y + L.h - L.bodyY;
    L.contentX = L.x + L.navW + 10 * S; L.contentW = L.w - L.navW - 10 * S; L.pad = 18 * S; L.innerX = L.contentX + L.pad; L.innerW = L.contentW - 2 * L.pad - 10 * S;
    return L;
}

struct BenchResult { bool done = false; float fpsOn = 0, lowOn = 0, fpsOff = 0, lowOff = 0; };

class App {
public:
    Settings set;
    FxInfo fx[FX_COUNT];
    std::function<std::string()> clipboardGet; std::function<void(const std::string &)> clipboardSet;
    /// Captura curata: intoarce folderul unde a fost salvata (gol = eroare).
    std::function<std::string(std::vector<unsigned char> &&rgba, unsigned w, unsigned h)> saveShot;
    std::function<void(App &)> devPanel, devValues; // doar in versiunea de dezvoltare
    const char *version = "0.2";
    std::string locked; // daca nu e gol: licenta nu permite; meniul arata doar mesajul

    bool init(ID3D11Device *device, const std::filesystem::path &settingsFile);
    void shutdown();
    /// Un cadru complet. Intoarce true daca jocul nu trebuie sa primeasca mouse-ul si tastatura.
    bool frame(ID3D11Texture2D *backbuffer, const Input &in);
    bool menuOpen() const { return open; }
    void setOpen(bool v) { open = v; if (!v) { capture = -1; compare = false; } }
    void selectForTest(int i) { selectLook(i); }
    Renderer render;
    int tab = T_Home;
    bool compare = false; float splitX = 0.5f;
    BenchResult bench; int benchPhase = 0; // 0 oprit, 1 cu shadere, 2 fara

    // piese de interfata, folosite si de panoul de dezvoltare
    const char *T(const char *ro, const char *en) const { return set.english ? en : ro; }
    bool button(const char *id, const char *icon, const char *label, float w, bool primary = false, bool enabled = true);
    bool toggleRow(const char *id, const char *icon, const char *label, const char *sub, bool *v, bool enabled = true, const char *pill = nullptr);
    void caption(const char *text, const char *right = nullptr);
    void note(const char *icon, const char *text, unsigned color);
    void gap(float px);
    float S = 1, innerW = 0;
    enum Fmt { F_Signed, F_Percent, F_Px, F_Px1 };
    bool slider(const char *id, const char *label, float *v, float lo, float hi, float def, Fmt f = F_Signed, bool enabled = true);
    ImFont *font() const { return fText; }
    ImFont *titleFont() const { return fTitle; }
    void toastMsg(const std::string &t, const std::string &sub = "") { toast(t, sub); }

private:
    void keyRow(int b, const char *label, const char *sub);
    int segmented(const char *id, const char *const *items, const char *const *icons, int n, int cur, float h);
    bool swatches(const char *id, const unsigned *cols, int n, int *cur);
    void card(float h); void endCard();
    void drawMenu(float a); void drawLocked(float a); void header(const Layout &L, float a); void nav(const Layout &L, float a); void footer();
    void tabHome(); void tabLooks(); void tabImage(); void tabWorld(); void tabCross(); void tabSettings();
    void lookCard(int i, float x, float y, float w, float h);
    void drawCompare(float a); void drawToast(); void drawCrosshair(); void drawFps(); void drawBench(); void logo(float x, float y, float size);
    void glassRect(float x0, float y0, float x1, float y1, float r, float a);
    void toast(const std::string &t, const std::string &sub = "", float secs = 1.8f);
    void dirty() { saveIn = 0.8f; }
    void selectLook(int i); bool hit(const KeyBind &k) const; bool held(const KeyBind &k) const;
    float anim(const void *id, float target, float speed = 16.0f);
    std::string keyName(const KeyBind &k) const;
    void startBench(); void stepBench();

    ImGuiContext *ig = nullptr; ImFont *fText = nullptr, *fTitle = nullptr, *fIcon = nullptr;
    std::filesystem::path file; Input in;
    bool open = false; float openA = 0, time = 0, saveIn = -1, fps = 0;
    int capture = -1; float toastA = 0, toastT = 0; std::string toastText, toastSub;
    Params shown; bool shownInit = false; float shownNight = 0, shownHaze = 0; int confirmSlot = -1; float confirmT = 0;
    float dts[512] = {}; int dtN = 0; float low1 = 0, lowT = 0;
    float benchT = 0; std::vector<float> benchDt; float benchSum[2] = {}, benchLow[2] = {};
    bool shotPending = false; float cardY0 = 0;
};

} // namespace consta
