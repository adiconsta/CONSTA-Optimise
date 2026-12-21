// Valorile jocului: constantele pe care GTA le trimite shaderelor (ceata, cer, soare, lumini).
// In versiunea de dezvoltare le vezi live si le poti schimba, cu serverul local pornit; ce gasim devine apoi glisor pentru toti.
#pragma once
#include <filesystem>
namespace consta { class App; }
namespace tweaks {
void registerEvents();
void attach(consta::App &app, const std::filesystem::path &folder);
void frame(consta::App &app);
}
