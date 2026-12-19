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

/// Un efect al jocului pe care il putem opri (nori, ploaie, fum...). Completat de stratul de shadere.
struct FxInfo { bool available = false; };

class App {
public:
    Settings set;
    FxInfo fx[FX_COUNT];
    std::function<std::string()> clipboardGet; std::function<void(const std::string &)> clipboardSet;
    std::function<void(App &)> devPanel; // doar in versiunea de dezvoltare
    const char *version = "0.1";

    bool init(ID3D11Device *device, const std::filesystem::path &settingsFile);
    void shutdown();
    /// Un cadru complet. Intoarce true daca jocul nu trebuie sa primeasca mouse-ul si tastatura.
    bool frame(ID3D11Texture2D *backbuffer, const Input &in);
    bool menuOpen() const { return open; }
    void setOpen(bool v) { open = v; if (!v) { capture = -1; compare = false; } }
    void selectForTest(int i) { selectLook(i); }
    Renderer render;
    int tab = 0;
    bool compare = false; float splitX = 0.5f;

    // piese de interfata, folosite si de panoul de dezvoltare
    const char *T(const char *ro, const char *en) const { return set.english ? en : ro; }
    bool button(const char *id, const char *icon, const char *label, float w, bool primary = false, bool enabled = true);
    bool toggleRow(const char *id, const char *icon, const char *label, const char *sub, bool *v, bool enabled = true, const char *pill = nullptr);
    void caption(const char *text, const char *right = nullptr);
    void note(const char *icon, const char *text, unsigned color);
    void gap(float px);
    float S = 1;

private:
    bool slider(const char *id, const char *label, float *v, float lo, float hi, float def, bool percent = false);
    void keyRow(int b, const char *label, const char *sub);
    int segmented(const char *id, const char *const *items, const char *const *icons, int n, int cur, float h);
    void drawMenu(float a); void header(); void footer(); void tabLooks(); void tabImage(); void tabEffects(); void tabSettings();
    void lookCard(int i, float x, float y, float w, float h);
    void drawCompare(float a); void drawToast(); void logo(float x, float y, float size);
    void toast(const std::string &t, const std::string &sub = "");
    void dirty() { saveIn = 0.8f; }
    void selectLook(int i); bool hit(const KeyBind &k) const; bool held(const KeyBind &k) const;
    float anim(const void *id, float target, float speed = 16.0f);
    std::string keyName(const KeyBind &k) const;

    ImGuiContext *ig = nullptr; ImFont *fText = nullptr, *fTitle = nullptr, *fIcon = nullptr;
    std::filesystem::path file; Input in;
    bool open = false, animating = false; float openA = 0, time = 0, saveIn = -1, fps = 0;
    int capture = -1; float toastA = 0, toastT = 0; std::string toastText, toastSub;
    Params shown; bool shownInit = false; int confirmSlot = -1; float confirmT = 0; float innerW = 0;
};

} // namespace consta
