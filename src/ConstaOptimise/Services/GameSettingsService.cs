using System.Globalization;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

/// <summary>O valoare posibilă a unei setări, cu numele din meniul jocului.</summary>
public sealed class GsOpt
{
    public string Value { get; init; }
    public string Ro { get; init; }
    public string En { get; init; }
    /// <summary>Valoare din fișier pe care nu o avem în listă (ex. setată manual): o păstrăm ca atare.</summary>
    public bool Custom { get; init; }
    public string Label => Custom ? Loc.F("gs.custom.val", Value) : Loc.I.IsEnglish ? En : Ro;
    public override string ToString() => Label;
}

/// <summary>Ce știm despre mașina pe care rulează jocul: decide valorile din profiluri.</summary>
public sealed class GsCtx
{
    public int Score { get; init; }
    public long VramMb { get; init; }
    public bool Nvidia { get; init; }
    /// <summary>Placa duce ray tracing (RTX, RX 6000+, Arc).</summary>
    public bool Rt { get; init; }
    /// <summary>Scorul ajustat la rezoluția jocului (4K cere mult mai mult decât 1080p).</summary>
    public double ResFactor { get; init; } = 1;
    public double Eff => Score / ResFactor;
}

/// <summary>O setare din joc: cheia din fișier, numele, explicația, cât costă și ce valoare are în fiecare profil.</summary>
public sealed class GsDef
{
    public string Key { get; init; }
    /// <summary>"display" | "graphics" | "advanced"</summary>
    public string Tab { get; init; }
    public string Ro { get; init; }
    public string En { get; init; }
    public string DRo { get; init; }
    public string DEn { get; init; }
    /// <summary>Cât FPS costă când e pus sus: 0 = aproape nimic, 3 = mult.</summary>
    public int Cost { get; init; }
    public GsOpt[] Options { get; init; }
    /// <summary>(context, profil) → valoarea din profil; null = profilul nu o atinge.</summary>
    public Func<GsCtx, string, string> Profile { get; init; }
    public bool OnlyNvidia { get; init; }
    public string Label => Loc.I.IsEnglish ? En : Ro;
    public string Desc => Loc.I.IsEnglish ? DEn : DRo;
}

/// <summary>Un joc: formatul fișierului, setările și cât de greu e (scorul cerut la 1080p pentru fiecare profil).</summary>
public sealed class GsGame
{
    public string[] Ids { get; init; }
    /// <summary>"xml" (GTA) | "kv" (CS2) | "ini" (Unreal Engine)</summary>
    public string Format { get; init; }
    public GsDef[] Defs { get; init; }
    /// <summary>Profilurile pe care le are jocul, în ordine (competitive, balanced, quality, ultra).</summary>
    public string[] Profiles { get; init; } = { "competitive", "balanced", "quality", "ultra" };
    /// <summary>Scorul plăcii (RTX 3060 = 100) cerut la 1080p pentru fiecare profil.</summary>
    public Dictionary<string, int> Req { get; init; }
    /// <summary>Joc competitiv: contează FPS-ul mare (ținta e mult peste 60), deci cerem mai mult pentru calitate.</summary>
    public bool Esports { get; init; }
    /// <summary>Cheile pentru rezoluția jocului (lățime, înălțime), ca să știm la ce rezoluție rulează.</summary>
    public string ResW { get; init; }
    public string ResH { get; init; }
}

/// <summary>
/// „Setări în joc”: citește setările grafice din fișierul jocului, le arată pe toate cu explicații și profiluri
/// (Competitiv / Echilibrat / Calitate / Ultra) potrivite plăcii video, și scrie înapoi doar ce s-a schimbat.
/// Reguli: jocul trebuie să fie închis; se scriu doar cheile care există deja în fișier; backup-ul originalului
/// (.consta-backup) se face o singură dată și e același cu cel al presetărilor rapide.
/// </summary>
public static class GameSettingsService
{
    // ================= ajutoare pentru catalog =================
    private static GsOpt O(string v, string ro, string en = null) => new() { Value = v, Ro = ro, En = en ?? ro };
    private static GsOpt[] Opts(params (string v, string ro, string en)[] a) => a.Select(x => O(x.v, x.ro, x.en)).ToArray();
    private static readonly GsOpt[] OnOff = { O("false", "Oprit", "Off"), O("true", "Pornit", "On") };
    private static readonly GsOpt[] OnOffNum = { O("0", "Oprit", "Off"), O("1", "Pornit", "On") };
    private static Func<GsCtx, string, string> P(string c, string b, string q, string u) => (_, p) => p switch { "competitive" => c, "balanced" => b, "quality" => q, _ => u };
    private static Func<GsCtx, string, string> All(string v) => (_, _) => v;

    private static GsDef D(string key, string tab, int cost, string ro, string en, string dro, string den, GsOpt[] opts, Func<GsCtx, string, string> prof, bool nv = false) =>
        new() { Key = key, Tab = tab, Cost = cost, Ro = ro, En = en, DRo = dro, DEn = den, Options = opts, Profile = prof, OnlyNvidia = nv };

    private static GsOpt[] Pct(params double[] v) => v.Select(x => O(x.ToString("0.000000", CultureInfo.InvariantCulture), $"{x * 100:0}%")).ToArray();

    // GTA: 0 = Normal, 1 = High, 2 = Very High, 3 = Ultra (așa cum apar în meniul jocului)
    private static readonly GsOpt[] Gta3 = Opts(("0", "Normal", "Normal"), ("1", "Ridicat", "High"), ("2", "Foarte ridicat", "Very High"));
    private static readonly GsOpt[] Gta4 = Opts(("0", "Normal", "Normal"), ("1", "Ridicat", "High"), ("2", "Foarte ridicat", "Very High"), ("3", "Ultra", "Ultra"));
    private static readonly GsOpt[] GtaShadow = Opts(("0", "Oprit (doar din fișier)", "Off (file only)"), ("1", "Normal", "Normal"), ("2", "Ridicat", "High"), ("3", "Foarte ridicat", "Very High"));

    private static string Tex(GsCtx c, string p) => p == "competitive" ? "1" : c.VramMb is > 0 and < 3500 ? "1" : "2";

    // ================= GTA V / FiveM (Legacy și Enhanced): setări comune =================
    private static List<GsDef> GtaCommon() => new()
    {
        D("video:VSync", "display", 1, "Sincronizare verticală (V-Sync)", "Vertical sync (V-Sync)",
          "Oprită = mai puțină întârziere la mouse. Pornește-o doar dacă vezi imaginea ruptă și nu ai G-Sync / FreeSync.",
          "Off means less mouse delay. Only turn it on if you see screen tearing and don't have G-Sync / FreeSync.",
          Opts(("0", "Oprit", "Off"), ("1", "Pornit", "On"), ("2", "La jumătate", "Half")), All("0")),
        D("graphics:AnisotropicFiltering", "display", 0, "Filtrare anizotropă", "Anisotropic filtering",
          "Face drumurile și texturile clare în depărtare. Costă foarte puțin pe plăcile actuale.",
          "Keeps roads and textures sharp in the distance. Costs very little on current cards.",
          Opts(("0", "Oprit", "Off"), ("2", "x2", "x2"), ("4", "x4", "x4"), ("8", "x8", "x8"), ("16", "x16", "x16")), P("4", "8", "16", "16")),

        D("graphics:TextureQuality", "graphics", 1, "Calitatea texturilor", "Texture quality",
          "Prima de scăzut dacă rămâi fără memorie video. Altfel costă puțin FPS.",
          "The first thing to drop if you run out of video memory. Otherwise it costs little FPS.",
          Gta3, (c, p) => Tex(c, p)),
        D("graphics:ShaderQuality", "graphics", 2, "Calitatea shaderelor", "Shader quality",
          "Lumina și detaliile suprafețelor pe toată harta.", "Lighting and surface detail across the whole map.",
          Gta3, P("0", "1", "2", "2")),
        D("graphics:ShadowQuality", "graphics", 2, "Calitatea umbrelor", "Shadow quality",
          "Scumpe pe plăcile mai vechi. „Ridicat” e un plafon bun în FiveM.", "Expensive on older cards. High is a sensible ceiling in FiveM.",
          GtaShadow, P("1", "2", "3", "3")),
        D("graphics:ReflectionQuality", "graphics", 2, "Calitatea reflexiilor", "Reflection quality",
          "Grele în zonele aglomerate ale orașului.", "Heavy in busy parts of the city.",
          Gta4, P("0", "1", "2", "3")),
        D("graphics:ReflectionMSAA", "graphics", 2, "MSAA pe reflexii", "Reflection MSAA",
          "Costă mult pentru o diferență abia vizibilă. Ține-l oprit.", "Costs a lot for a barely visible difference. Keep it off.",
          Opts(("0", "Oprit", "Off"), ("2", "x2", "x2"), ("4", "x4", "x4"), ("8", "x8", "x8")), All("0")),
        D("graphics:WaterQuality", "graphics", 1, "Calitatea apei", "Water quality",
          "Contează doar lângă coastă și lacuri.", "Only matters near the coast and lakes.", Gta3, P("0", "1", "2", "2")),
        D("graphics:ParticleQuality", "graphics", 1, "Calitatea particulelor", "Particle quality",
          "Fum, scântei și explozii. Ieftin de crescut.", "Smoke, sparks and explosions. Cheap to raise.", Gta3, P("0", "1", "2", "2")),
        D("graphics:GrassQuality", "graphics", 3, "Calitatea ierbii", "Grass quality",
          "Pe Ultra taie mult FPS în afara orașului. „Normal” e diferența cea mai mare de FPS.",
          "Ultra takes a big bite out of FPS in the countryside. Normal gives the biggest FPS difference.",
          Gta4, P("0", "1", "2", "3")),
        D("graphics:PostFX", "graphics", 2, "Efecte post-procesare", "Post FX",
          "Bloom, blur și efecte de lumină. „Ultra” costă vizibil.", "Bloom, blur and light effects. Ultra costs noticeably.",
          Gta4, P("0", "1", "2", "3")),
        D("graphics:Tessellation", "graphics", 1, "Teselare", "Tessellation",
          "Detaliu în plus pe copaci și suprafețe apropiate.", "Extra detail on trees and nearby surfaces.",
          Opts(("0", "Oprit", "Off"), ("1", "Normal", "Normal"), ("2", "Ridicat", "High"), ("3", "Foarte ridicat", "Very High")), P("0", "1", "2", "3")),
        D("graphics:Shadow_SoftShadows", "graphics", 2, "Umbre moi", "Soft shadows",
          "Marginile umbrelor. AMD CHS și NVIDIA PCSS sunt cele mai scumpe.", "Shadow edges. AMD CHS and NVIDIA PCSS are the most expensive.",
          Opts(("0", "Clare", "Sharp"), ("1", "Moi", "Soft"), ("2", "Mai moi", "Softer"), ("3", "Cele mai moi", "Softest"), ("4", "AMD CHS", "AMD CHS"), ("5", "NVIDIA PCSS", "NVIDIA PCSS")),
          P("0", "1", "2", "3")),
        D("graphics:MotionBlurStrength", "graphics", 0, "Blur de mișcare", "Motion blur",
          "Nu costă FPS, dar face imaginea neclară la viraje. Majoritatea jucătorilor îl opresc.",
          "Doesn't cost FPS, but smears the picture when turning. Most players turn it off.",
          Pct(0, 0.25, 0.5, 0.75, 1), All("0.000000")),

        D("graphics:LodScale", "advanced", 2, "Distanța detaliilor", "Distance scaling",
          "Cât de departe se văd obiectele detaliate. Încarcă procesorul, mai ales în FiveM.",
          "How far detailed objects are drawn. Loads the CPU, especially in FiveM.",
          Pct(0, 0.25, 0.5, 0.7, 0.9, 1), P("0.700000", "0.900000", "1.000000", "1.000000")),
        D("graphics:MaxLodScale", "advanced", 3, "Distanță extinsă", "Extended distance scaling",
          "Una dintre cele mai scumpe setări din joc, pentru detalii foarte departe.", "One of the most expensive settings in the game, for detail very far away.",
          Pct(0, 0.25, 0.5, 0.75, 1), P("0.000000", "0.000000", "0.000000", "0.500000")),
        D("graphics:CityDensity", "advanced", 2, "Densitatea populației", "Population density",
          "Câți oameni și câte mașini sunt pe stradă. Încarcă procesorul.", "How many people and cars are on the street. Loads the CPU.",
          Pct(0, 0.25, 0.5, 0.75, 0.8, 1), P("0.500000", "0.800000", "1.000000", "1.000000")),
        D("graphics:PedVarietyMultiplier", "advanced", 1, "Varietatea pietonilor", "Population variety",
          "Câte modele diferite de oameni. Mai multă memorie video.", "How many different people models. Uses more video memory.",
          Pct(0, 0.25, 0.5, 0.75, 0.8, 1), P("0.500000", "0.800000", "1.000000", "1.000000")),
        D("graphics:VehicleVarietyMultiplier", "advanced", 1, "Varietatea mașinilor", "Vehicle variety",
          "Câte modele diferite de mașini în trafic. Mai multă memorie video.", "How many different car models in traffic. Uses more video memory.",
          Pct(0, 0.25, 0.5, 0.75, 0.8, 1), P("0.500000", "0.800000", "1.000000", "1.000000")),
        D("graphics:UltraShadows_Enabled", "advanced", 2, "Umbre de înaltă rezoluție", "High resolution shadows",
          "Umbre mai clare, dar costă vizibil.", "Sharper shadows, at a noticeable cost.", OnOff, P("false", "false", "false", "true")),
        D("graphics:Shadow_LongShadows", "advanced", 1, "Umbre lungi", "Long shadows",
          "Umbrele lungi de la răsărit și apus.", "The long shadows at dawn and dusk.", OnOff, P("false", "false", "true", "true")),
        D("graphics:Shadow_ParticleShadows", "advanced", 1, "Umbre de la particule", "Particle shadows",
          "Fumul și focul aruncă umbre.", "Smoke and fire cast shadows.", OnOff, P("false", "true", "true", "true")),
        D("graphics:Lighting_FogVolumes", "advanced", 1, "Ceață volumetrică", "Fog volumes",
          "Razele de lumină prin ceață, noaptea.", "Light shafts through fog at night.", OnOff, P("false", "true", "true", "true")),
        D("graphics:Reflection_MipBlur", "advanced", 0, "Blur pe reflexii", "Reflection blur",
          "Netezește reflexiile. Aproape gratuit.", "Smooths reflections. Almost free.", OnOff, P("false", "true", "true", "true")),
        D("graphics:Shader_SSA", "advanced", 0, "Anti-aliasing pe ecran (SSA)", "Screen space anti-aliasing (SSA)",
          "Netezește marginile. Costă foarte puțin.", "Smooths edges. Costs very little.", OnOff, P("false", "true", "true", "true")),
        D("graphics:HdStreamingInFlight", "advanced", 1, "Texturi HD în zbor", "High detail streaming while flying",
          "Încarcă texturi HD când zbori. Poate produce sacadări.", "Loads HD textures while flying. Can cause stutter.", OnOff, All("false")),
        D("graphics:DoF", "advanced", 1, "Profunzimea câmpului", "Depth of field",
          "Blur pe fundal în scenele de joc. Costă și ascunde detalii.", "Background blur in gameplay. Costs FPS and hides detail.", OnOff, All("false")),
    };

    // GTA V Legacy / FiveM Legacy (DirectX 11): anti-aliasing MSAA / FXAA / TXAA și SSAO
    private static GsDef[] GtaLegacy()
    {
        var l = GtaCommon();
        l.InsertRange(2, new[]
        {
            D("graphics:MSAA", "display", 3, "MSAA (anti-aliasing)", "MSAA (anti-aliasing)",
              "Cea mai scumpă setare din joc: x4 poate tăia o treime din FPS. FXAA face aproape același lucru gratuit.",
              "The most expensive setting in the game: x4 can cut a third of your FPS. FXAA does almost the same for free.",
              Opts(("0", "Oprit", "Off"), ("2", "x2", "x2"), ("4", "x4", "x4"), ("8", "x8", "x8")), (c, p) => p == "ultra" && c.Eff >= 200 ? "2" : "0"),
            D("graphics:FXAA_Enabled", "display", 0, "FXAA", "FXAA",
              "Netezește marginile aproape fără cost.", "Smooths edges at almost no cost.", OnOff, All("true")),
            D("graphics:TXAA_Enabled", "display", 1, "NVIDIA TXAA", "NVIDIA TXAA",
              "Merge doar cu MSAA pornit și face imaginea mai moale.", "Only works with MSAA on and softens the picture.", OnOff, All("false")),
        });
        l.Insert(l.FindIndex(d => d.Key == "graphics:WaterQuality"), D("graphics:SSAO", "graphics", 2, "Ocluzie ambientală", "Ambient occlusion",
            "Umbrele fine din colțuri și de sub obiecte.", "The soft shadows in corners and under objects.",
            Opts(("0", "Oprit", "Off"), ("1", "Normal", "Normal"), ("2", "Ridicat", "High")), P("0", "1", "2", "2")));
        return l.ToArray();
    }

    // GTA V Enhanced / FiveM Enhanced (DirectX 12): ray tracing
    private static GsDef[] GtaEnhanced()
    {
        var l = GtaCommon();
        string Rt(GsCtx c, string p) => p is "quality" or "ultra" && c.Rt ? "true" : "false";
        l.AddRange(new[]
        {
            D("graphics:Raytracing_Enabled", "graphics", 3, "Ray tracing", "Ray tracing",
              "Comutatorul principal. Ray tracing-ul complet taie în jur de 40% din FPS.", "The main switch. Full ray tracing cuts around 40% of FPS.",
              OnOff, (c, p) => Rt(c, p)),
            D("graphics:RTShadows_Enabled", "graphics", 2, "Umbre ray tracing", "Ray traced shadows", "Umbre mai realiste, mai ales în interior.", "More realistic shadows, especially indoors.", OnOff, (c, p) => Rt(c, p)),
            D("graphics:RTReflection_Enabled", "graphics", 2, "Reflexii ray tracing", "Ray traced reflections", "Reflexii reale în geamuri și bălți.", "Real reflections in windows and puddles.", OnOff, (c, p) => Rt(c, p)),
            D("graphics:RTAmbientOcclusion_Enabled", "graphics", 2, "Ocluzie ambientală ray tracing", "Ray traced ambient occlusion", "Umbre de contact mai precise.", "More accurate contact shadows.", OnOff, (c, p) => Rt(c, p)),
            D("graphics:RTIndirectDiffuse_Enabled", "graphics", 3, "Iluminare globală ray tracing", "Ray traced global illumination",
              "Cea mai scumpă parte a ray tracing-ului. Doar pe plăcile de top.", "The most expensive part of ray tracing. Top cards only.",
              OnOff, (c, p) => p == "ultra" && c.Rt && c.Eff >= 200 ? "true" : "false"),
            D("graphics:RTIndirectDiffuse_SecondBounce_Enabled", "graphics", 3, "Al doilea ricoșeu de lumină", "Second light bounce",
              "Și mai scump decât iluminarea globală, cu diferență mică.", "Even more expensive than global illumination, for a small difference.", OnOff, All("false")),
        });
        return l.ToArray();
    }

    // ================= CS2 (cs2_video.txt) =================
    private static GsDef[] Cs2() => new[]
    {
        D("setting.mat_vsync", "display", 1, "Sincronizare verticală (V-Sync)", "Vertical sync (V-Sync)",
          "Oprită: mai puțină întârziere. În CS2 contează fiecare milisecundă.", "Off: less input delay. Every millisecond matters in CS2.", OnOffNum, All("0")),
        D("setting.r_low_latency", "display", 0, "NVIDIA Reflex", "NVIDIA Reflex",
          "Scade întârzierea dintre click și imagine. Lasă-l pornit.", "Cuts the delay between click and picture. Leave it on.",
          Opts(("0", "Oprit", "Off"), ("1", "Pornit", "Enabled"), ("2", "Pornit + Boost", "Enabled + Boost")), All("1"), nv: true),
        D("setting.msaa_samples", "display", 3, "Anti-aliasing (MSAA)", "Anti-aliasing (MSAA)",
          "x4 e alegerea jucătorilor competitivi: margini curate, cost rezonabil. x8 costă mult.",
          "x4 is what competitive players use: clean edges at a fair cost. x8 costs a lot.",
          Opts(("0", "Fără", "None"), ("2", "x2 MSAA", "2x MSAA"), ("4", "x4 MSAA", "4x MSAA"), ("8", "x8 MSAA", "8x MSAA")), P("4", "4", "4", "8")),
        D("setting.r_csgo_cmaa_enable", "display", 0, "CMAA2", "CMAA2",
          "Alternativă ieftină la MSAA, mai puțin clară.", "A cheap alternative to MSAA, less sharp.", OnOffNum, All("0")),
        D("setting.videocfg_fsr_detail", "display", 2, "AMD FSR", "AMD FSR",
          "Crește FPS-ul, dar face imaginea neclară. Folosește-l doar pe plăci foarte slabe.",
          "Raises FPS but blurs the picture. Only use it on very weak cards.",
          Opts(("0", "Oprit", "Disabled"), ("1", "Ultra Quality", "Ultra Quality"), ("2", "Quality", "Quality"), ("3", "Balanced", "Balanced"), ("4", "Performance", "Performance")),
          (c, p) => c.Eff < 30 ? "2" : "0"),

        D("setting.videocfg_shadow_quality", "graphics", 2, "Calitatea umbrelor", "Shadow quality",
          "Nu o pune pe Scăzut: vezi adversarii după umbră.", "Don't put it on Low: you spot enemies by their shadows.",
          Opts(("0", "Scăzut", "Low"), ("1", "Mediu", "Medium"), ("2", "Ridicat", "High"), ("3", "Foarte ridicat", "Very High")), P("2", "2", "3", "3")),
        D("setting.videocfg_dynamic_shadows", "graphics", 1, "Umbre dinamice", "Dynamic shadows",
          "„Toate” arată umbrele jucătorilor de la toate luminile.", "All shows player shadows from every light.",
          Opts(("0", "Doar soarele", "Sun only"), ("1", "Toate", "All")), All("1")),
        D("setting.videocfg_texture_detail", "graphics", 1, "Detaliul texturilor", "Texture detail",
          "Depinde de memoria video, aproape deloc de FPS.", "Depends on video memory, barely on FPS.",
          Opts(("0", "Scăzut", "Low"), ("1", "Mediu", "Medium"), ("2", "Ridicat", "High")), (c, p) => p == "competitive" || c.VramMb is > 0 and < 3500 ? "1" : "2"),
        D("setting.r_texturefilteringquality", "graphics", 0, "Filtrarea texturilor", "Texture filtering",
          "Claritatea texturilor în depărtare. Costă foarte puțin.", "Texture sharpness in the distance. Costs very little.",
          Opts(("0", "Biliniar", "Bilinear"), ("1", "Triliniar", "Trilinear"), ("2", "Anizotrop x2", "Anisotropic 2x"), ("3", "Anizotrop x4", "Anisotropic 4x"), ("4", "Anizotrop x8", "Anisotropic 8x"), ("5", "Anizotrop x16", "Anisotropic 16x")),
          P("3", "4", "5", "5")),
        D("setting.shaderquality", "graphics", 2, "Calitatea shaderelor", "Shader detail",
          "„Ridicat” arată mai bine, dar costă FPS în luptele aglomerate.", "High looks better but costs FPS in busy fights.",
          Opts(("0", "Scăzut", "Low"), ("1", "Ridicat", "High")), P("0", "0", "1", "1")),
        D("setting.videocfg_particle_detail", "graphics", 2, "Detaliul particulelor", "Particle detail",
          "Fum, molotov, scântei. Costă în runde cu multe grenade.", "Smoke, molotovs, sparks. Costs in rounds with lots of grenades.",
          Opts(("0", "Scăzut", "Low"), ("1", "Mediu", "Medium"), ("2", "Ridicat", "High"), ("3", "Foarte ridicat", "Very High")), P("0", "1", "2", "3")),
        D("setting.videocfg_ao_detail", "graphics", 2, "Ocluzie ambientală", "Ambient occlusion",
          "Umbrele fine din colțuri. Oprit = FPS în plus.", "Soft shadows in corners. Off gives extra FPS.",
          Opts(("0", "Oprit", "Disabled"), ("1", "Mediu", "Medium"), ("2", "Ridicat", "High")), P("0", "1", "2", "2")),
        D("setting.videocfg_hdr_detail", "graphics", 1, "High Dynamic Range", "High Dynamic Range",
          "„Performanță” e mai ieftin; „Calitate” are lumini mai bogate.", "Performance is cheaper; Quality has richer lighting.",
          Opts(("-1", "Performanță", "Performance"), ("3", "Calitate", "Quality")), P("-1", "-1", "3", "3")),
    };

    // ================= VALORANT (GameUserSettings.ini, Unreal Engine) =================
    private static readonly GsOpt[] ValLvl = Opts(("1", "Scăzut", "Low"), ("2", "Mediu", "Medium"), ("3", "Ridicat", "High"));
    private static GsDef[] Valorant() => new[]
    {
        D("bUseVSync", "display", 1, "Sincronizare verticală (V-Sync)", "Vertical sync (V-Sync)",
          "Oprită: mai puțină întârziere la tragere.", "Off: less input delay when shooting.", Opts(("False", "Oprit", "Off"), ("True", "Pornit", "On")), All("False")),
        D("sg.AntiAliasingQuality", "display", 2, "Anti-aliasing", "Anti-aliasing", "Margini mai netede. Costă moderat.", "Smoother edges. Moderate cost.", ValLvl, P("1", "2", "2", "3")),
        D("sg.TextureQuality", "graphics", 1, "Calitatea texturilor", "Texture quality", "Depinde de memoria video.", "Depends on video memory.", ValLvl, P("2", "2", "3", "3")),
        D("sg.ShadingQuality", "graphics", 2, "Calitatea materialelor", "Material quality", "Detaliul suprafețelor.", "Surface detail.", ValLvl, P("1", "2", "3", "3")),
        D("sg.EffectsQuality", "graphics", 2, "Calitatea efectelor", "Effects quality", "Abilitățile agenților. Costă în luptele aglomerate.", "Agent abilities. Costs in busy fights.", ValLvl, P("1", "2", "3", "3")),
        D("sg.ShadowQuality", "graphics", 2, "Umbre", "Shadows", "Umbrele hărții și ale jucătorilor.", "Map and player shadows.", ValLvl, P("1", "2", "3", "3")),
        D("sg.PostProcessQuality", "graphics", 1, "Post-procesare", "Post processing", "Bloom și efecte de lumină.", "Bloom and light effects.", ValLvl, P("1", "1", "2", "3")),
        D("sg.ViewDistanceQuality", "advanced", 1, "Distanța detaliilor", "View distance", "Cât de departe se văd detaliile.", "How far detail is drawn.", ValLvl, P("1", "2", "3", "3")),
        D("sg.FoliageQuality", "advanced", 1, "Vegetație", "Foliage", "Plantele de pe hărți.", "Plants on the maps.", ValLvl, P("1", "1", "2", "3")),
    };

    private static List<GsGame> _games;
    public static List<GsGame> Games => _games ??= new()
    {
        new() { Ids = new[] { "gta-legacy", "fivem-legacy" }, Format = "xml", Defs = GtaLegacy(), ResW = "video:ScreenWidth", ResH = "video:ScreenHeight",
                Req = new() { ["balanced"] = 45, ["quality"] = 75, ["ultra"] = 130 } },
        new() { Ids = new[] { "gta-enhanced", "fivem-enhanced" }, Format = "xml", Defs = GtaEnhanced(), ResW = "video:ScreenWidth", ResH = "video:ScreenHeight",
                Req = new() { ["balanced"] = 85, ["quality"] = 125, ["ultra"] = 200 } },
        new() { Ids = new[] { "cs2" }, Format = "kv", Defs = Cs2(), Esports = true, ResW = "setting.defaultres", ResH = "setting.defaultresheight",
                Req = new() { ["balanced"] = 45, ["quality"] = 80, ["ultra"] = 130 } },
        new() { Ids = new[] { "valorant" }, Format = "ini", Defs = Valorant(), Esports = true, Profiles = new[] { "competitive", "balanced", "quality" },
                ResW = "ResolutionSizeX", ResH = "ResolutionSizeY", Req = new() { ["balanced"] = 25, ["quality"] = 45 } },
    };

    public static GsGame For(string id) => Games.FirstOrDefault(g => g.Ids.Contains(id));
    public static bool Supports(string id) => For(id) != null;

    // ================= citire / scriere =================
    public static Dictionary<string, string> Read(GsGame g, string file)
    {
        var d = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        switch (g.Format)
        {
            case "xml":
                var root = XDocument.Load(file).Root;
                foreach (var sec in root?.Elements() ?? Enumerable.Empty<XElement>())
                    foreach (var el in sec.Elements())
                        if (el.Attribute("value") is { } a) d[sec.Name.LocalName + ":" + el.Name.LocalName] = a.Value;
                break;
            case "kv":
                foreach (Match m in Regex.Matches(File.ReadAllText(file), "\"([^\"]+)\"\\s+\"([^\"]*)\""))
                    d.TryAdd(m.Groups[1].Value, m.Groups[2].Value);
                break;
            case "ini":
                foreach (var line in File.ReadAllLines(file))
                {
                    var m = Regex.Match(line, @"^\s*([\w.]+)\s*=\s*(.*?)\s*$");
                    if (m.Success) d.TryAdd(m.Groups[1].Value, m.Groups[2].Value);
                }
                break;
        }
        return d;
    }

    /// <summary>Scrie valorile schimbate (doar cheile care există deja). Întoarce câte s-au schimbat.</summary>
    private static int Write(GsGame g, string file, Dictionary<string, string> values)
    {
        int n = 0;
        switch (g.Format)
        {
            case "xml":
            {
                var doc = XDocument.Load(file);
                foreach (var (k, v) in values)
                {
                    var parts = k.Split(':');
                    var el = doc.Root?.Element(parts[0])?.Element(parts[1]);
                    if (el?.Attribute("value") is not { } a || Same(a.Value, v)) continue;
                    a.Value = v; n++;
                }
                if (n > 0) doc.Save(file);
                break;
            }
            case "kv":
            {
                string text = File.ReadAllText(file);
                foreach (var (k, v) in values)
                {
                    var rx = new Regex("(\"" + Regex.Escape(k) + "\"\\s+\")([^\"]*)(\")");
                    var m = rx.Match(text);
                    if (!m.Success || Same(m.Groups[2].Value, v)) continue;
                    text = rx.Replace(text, "${1}" + v + "${3}", 1); n++;
                }
                if (n > 0) File.WriteAllText(file, text);
                break;
            }
            case "ini":
            {
                var lines = File.ReadAllLines(file);
                var done = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                for (int i = 0; i < lines.Length; i++)
                {
                    var m = Regex.Match(lines[i], @"^(\s*)([\w.]+)(\s*=\s*)(.*?)\s*$");
                    if (!m.Success || !values.TryGetValue(m.Groups[2].Value, out var v) || !done.Add(m.Groups[2].Value) || Same(m.Groups[4].Value, v)) continue;
                    lines[i] = m.Groups[1].Value + m.Groups[2].Value + m.Groups[3].Value + v; n++;
                }
                if (n > 0) File.WriteAllLines(file, lines);
                break;
            }
        }
        return n;
    }

    /// <summary>Aceeași valoare? Numerele se compară ca numere („0.5” = „0.500000”), restul fără majuscule.</summary>
    public static bool Same(string a, string b)
    {
        if (a == null || b == null) return a == b;
        if (double.TryParse(a, NumberStyles.Float, CultureInfo.InvariantCulture, out var x) && double.TryParse(b, NumberStyles.Float, CultureInfo.InvariantCulture, out var y))
            return Math.Abs(x - y) < 0.0005;
        return string.Equals(a.Trim(), b.Trim(), StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>Aplică modificările. Aruncă InvalidOperationException cu mesajul pentru utilizator.</summary>
    public static int Apply(GameTarget t, Dictionary<string, string> values)
    {
        var g = For(t?.Id);
        if (g == null || !t.HasConfig || !File.Exists(t.ConfigPath)) throw new InvalidOperationException(Loc.T("gp.err.noconfig"));
        if (GameConfigService.IsRunning(t)) throw new InvalidOperationException(Loc.F("gp.err.running", t.Name));
        if (new FileInfo(t.ConfigPath).IsReadOnly) throw new InvalidOperationException(Loc.T("gp.err.readonly"));
        string backup = t.ConfigPath + ".consta-backup";
        if (!File.Exists(backup)) File.Copy(t.ConfigPath, backup);
        int n = Write(g, t.ConfigPath, values);
        if (n > 0) HistoryService.RecordOther("presets", Loc.F("gs.hist", t.Name + (t.HasVariant ? " " + t.Variant : ""), n));
        return n;
    }

    // ================= profiluri =================
    public static GsCtx Context(GsGame g, Dictionary<string, string> file)
    {
        var gpu = GameConfigService.Gpu();
        bool rt = gpu != null && (gpu.Dlss || gpu.Xess || Regex.IsMatch(gpu.Name ?? "", @"RX\s*[6-9]\d{3}", RegexOptions.IgnoreCase));
        double px = 1920 * 1080;
        if (g.ResW != null && file.TryGetValue(g.ResW, out var ws) && file.TryGetValue(g.ResH, out var hs)
            && int.TryParse(ws, out var w) && int.TryParse(hs, out var h) && w >= 640 && h >= 480) px = (double)w * h;
        else if (DisplayService.Monitors().FirstOrDefault(m => m.Primary) is { Width: > 0 } pm) px = (double)pm.Width * pm.Height;
        return new GsCtx
        {
            Score = GpuTier.Mine, VramMb = GpuTier.VramMb, Nvidia = gpu?.Nvidia == true, Rt = rt,
            // nu crește liniar cu pixelii: o parte din cost ține de procesor și nu depinde de rezoluție
            ResFactor = Math.Pow(px / (1920 * 1080), 0.85),
        };
    }

    /// <summary>Scorul cerut (la rezoluția jocului) pentru un profil; jocurile competitive cer mai mult, ținta e FPS mare.</summary>
    public static int Need(GsGame g, GsCtx c, string profile) =>
        !g.Req.TryGetValue(profile, out var r) ? 0 : (int)Math.Round(r * c.ResFactor * (g.Esports ? 1.8 : 1));

    public static string Recommended(GsGame g, GsCtx c) =>
        Enumerable.Reverse(g.Profiles).FirstOrDefault(p => p == "competitive" || Need(g, c, p) <= c.Score) ?? "competitive";

    /// <summary>Rezoluția din fișierul jocului, pentru textele de tipul „pentru 1440p”.</summary>
    public static string ResLabel(GsGame g, Dictionary<string, string> file)
    {
        if (g.ResH != null && file.TryGetValue(g.ResH, out var hs) && int.TryParse(hs, out var h) && h >= 480) return h + "p";
        var pm = DisplayService.Monitors().FirstOrDefault(m => m.Primary);
        return pm is { Height: > 0 } ? pm.Height + "p" : "1080p";
    }
}
