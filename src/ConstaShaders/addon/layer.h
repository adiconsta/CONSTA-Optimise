// Stratul de shadere ale jocului: recunoaste un efect dupa semnatura shaderului de pixeli si sare peste desenarea lui.
#pragma once
#include "../core/settings.h"
#include <cstdint>
#include <string>
#include <vector>

namespace consta { class App; }
namespace layer {
void registerEvents();   // la incarcare
void frame(consta::App &app); // o data pe cadru, dupa prezentare
void attach(consta::App &app, const std::filesystem::path &folder);
bool localServer(); // FXServer ruleaza pe acest PC (doar versiunea de dezvoltare)
}
