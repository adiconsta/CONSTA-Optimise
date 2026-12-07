using System.Text.RegularExpressions;
using System.Xml.Linq;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

/// <summary>
/// Presetări „un click” scrise direct în fișierul de setări al jocului: GTA V Enhanced (și FiveM Enhanced), CS2, VALORANT.
/// Reguli de siguranță:
///   • se schimbă DOAR setările care există deja în fișier (nu adăugăm chei pe care jocul nu le-a scris singur);
///   • jocul trebuie să fie închis (altfel își rescrie fișierul la ieșire);
///   • backup o singură dată (originalul tău), cu buton „Restaurează originalul”.
/// GTA V / FiveM Legacy au presetările lor în pagina FiveM (FiveMService).
/// </summary>
public static class GamePresetService
{
    public static readonly string[] Ids = { "gta-enhanced", "fivem-enhanced", "cs2", "valorant" };
    public static bool Supports(string id) => Ids.Contains(id);

    // ---------------- GTA V Enhanced (nume de setări din fișiere reale ale jocului) ----------------
    // Ray tracing-ul e cel mai scump: varianta completă taie ~40% din FPS. Iluminarea globală RT (RTIndirectDiffuse) e partea cea mai grea.
    private static readonly string[] RtAll = { "Raytracing_Enabled", "RTShadows_Enabled", "RTAmbientOcclusion_Enabled", "RTReflection_Enabled", "RTIndirectDiffuse_Enabled", "RTCharacterShadow_Enabled", "RTIndirectDiffuse_SecondBounce_Enabled" };

    private static Dictionary<string, string> Enhanced(string preset)
    {
        var d = new Dictionary<string, string>();
        void Set(string k, string v) => d[k] = v;
        switch (preset)
        {
            case "competitive":
                foreach (var k in RtAll) Set(k, "false");
                Set("ShadowQuality", "1"); Set("ReflectionQuality", "0"); Set("GrassQuality", "0"); Set("PostFX", "0"); Set("DoF", "0");
                Set("ParticleQuality", "0"); Set("WaterQuality", "0"); Set("Tessellation", "0"); Set("Shadow_SoftShadows", "0");
                Set("UltraShadows_Enabled", "false"); Set("Shadow_LongShadows", "false"); Set("Shadow_ParticleShadows", "false");
                Set("Lighting_FogVolumes", "false"); Set("MotionBlurStrength", "0.000000"); Set("MaxLodScale", "0.000000");
                Set("CityDensity", "0.500000"); Set("PedVarietyMultiplier", "0.500000"); Set("VehicleVarietyMultiplier", "0.500000");
                Set("HdStreamingInFlight", "false"); Set("VSync", "0");
                break;
            case "balanced":
                foreach (var k in RtAll) Set(k, "false");
                Set("ShadowQuality", "2"); Set("ReflectionQuality", "1"); Set("GrassQuality", "1"); Set("PostFX", "1"); Set("DoF", "0");
                Set("ParticleQuality", "1"); Set("WaterQuality", "1"); Set("Tessellation", "1"); Set("Shadow_SoftShadows", "1");
                Set("UltraShadows_Enabled", "false"); Set("Shadow_LongShadows", "false"); Set("Lighting_FogVolumes", "true");
                Set("MotionBlurStrength", "0.000000"); Set("MaxLodScale", "0.000000"); Set("CityDensity", "0.800000");
                Set("HdStreamingInFlight", "false"); Set("VSync", "0");
                break;
            case "quality":
                // ray tracing doar pe plăcile care îl duc (RTX / RX 6000+ / Arc), fără iluminarea globală RT (cea mai scumpă)
                bool rt = GameConfigService.Gpu() is { } g && (g.Dlss || g.Xess || Regex.IsMatch(g.Name ?? "", @"RX\s*[6-9]\d{3}", RegexOptions.IgnoreCase));
                Set("Raytracing_Enabled", rt ? "true" : "false"); Set("RTReflection_Enabled", rt ? "true" : "false"); Set("RTShadows_Enabled", rt ? "true" : "false");
                Set("RTAmbientOcclusion_Enabled", rt ? "true" : "false"); Set("RTIndirectDiffuse_Enabled", "false"); Set("RTIndirectDiffuse_SecondBounce_Enabled", "false");
                Set("ShadowQuality", "3"); Set("ReflectionQuality", "2"); Set("GrassQuality", "2"); Set("PostFX", "2"); Set("Shadow_SoftShadows", "2");
                Set("MotionBlurStrength", "0.000000"); Set("MaxLodScale", "0.000000"); Set("HdStreamingInFlight", "false"); Set("VSync", "0");
                break;
        }
        return d;
    }

    // ---------------- CS2 (cs2_video.txt) ----------------
    // Ce contează în CS2: MSAA 8x, shader / particule / ocluzie scumpe, V-Sync, Reflex. Umbrele rămân pe High (vezi adversarii după umbră).
    private static Dictionary<string, string> Cs2(string preset)
    {
        bool nv = GameConfigService.Gpu()?.Nvidia == true;
        var d = new Dictionary<string, string>
        {
            ["setting.mat_vsync"] = "0",
            ["setting.videocfg_fsr_detail"] = "0",
            ["setting.r_csgo_cmaa_enable"] = "0",
            ["setting.videocfg_dynamic_shadows"] = "1",
        };
        if (nv) d["setting.r_low_latency"] = "1"; // NVIDIA Reflex: Enabled
        switch (preset)
        {
            case "competitive":
                d["setting.msaa_samples"] = "4"; d["setting.videocfg_shadow_quality"] = "2"; d["setting.videocfg_texture_detail"] = "1";
                d["setting.r_texturefilteringquality"] = "3"; d["setting.shaderquality"] = "0"; d["setting.videocfg_particle_detail"] = "0";
                d["setting.videocfg_ao_detail"] = "0";
                break;
            case "balanced":
                d["setting.msaa_samples"] = "4"; d["setting.videocfg_shadow_quality"] = "2"; d["setting.videocfg_texture_detail"] = "1";
                d["setting.r_texturefilteringquality"] = "4"; d["setting.shaderquality"] = "0"; d["setting.videocfg_particle_detail"] = "1";
                d["setting.videocfg_ao_detail"] = "1";
                break;
            case "quality":
                d["setting.msaa_samples"] = "4"; d["setting.videocfg_shadow_quality"] = "3"; d["setting.videocfg_texture_detail"] = "2";
                d["setting.r_texturefilteringquality"] = "5"; d["setting.shaderquality"] = "1"; d["setting.videocfg_particle_detail"] = "2";
                d["setting.videocfg_ao_detail"] = "2";
                break;
        }
        return d;
    }

    // ---------------- VALORANT (GameUserSettings.ini, [ScalabilityGroups]) ----------------
    // 1 = Low, 2 = Medium, 3 = High din meniu (0 e sub ce permite meniul: nu-l folosim). V-Sync oprit.
    private static Dictionary<string, string> Valorant(string preset)
    {
        string v = preset switch { "competitive" => "1", "balanced" => "2", _ => "3" };
        var d = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) { ["bUseVSync"] = "False" };
        foreach (var k in new[] { "sg.ViewDistanceQuality", "sg.ShadowQuality", "sg.PostProcessQuality", "sg.TextureQuality", "sg.EffectsQuality", "sg.FoliageQuality", "sg.ShadingQuality" })
            d[k] = v;
        d["sg.AntiAliasingQuality"] = preset == "competitive" ? "1" : "2";
        return d;
    }

    // ---------------- aplicare / restaurare ----------------
    /// <summary>Aplică presetarea. Întoarce câte setări s-au schimbat; aruncă InvalidOperationException cu mesajul pentru utilizator.</summary>
    public static int Apply(GameTarget t, string preset)
    {
        if (t == null || !t.HasConfig || !File.Exists(t.ConfigPath)) throw new InvalidOperationException(Loc.T("gp.err.noconfig"));
        if (GameConfigService.IsRunning(t)) throw new InvalidOperationException(Loc.F("gp.err.running", t.Name));
        var fi = new FileInfo(t.ConfigPath);
        if (fi.IsReadOnly) throw new InvalidOperationException(Loc.T("gp.err.readonly"));
        string backup = t.ConfigPath + ".consta-backup";
        if (!File.Exists(backup)) File.Copy(t.ConfigPath, backup);

        int changed = t.Id switch
        {
            "gta-enhanced" or "fivem-enhanced" => ApplyXml(t.ConfigPath, Enhanced(preset)),
            "cs2" => ApplyCs2(t.ConfigPath, Cs2(preset)),
            "valorant" => ApplyIni(t.ConfigPath, Valorant(preset)),
            _ => 0,
        };
        HistoryService.RecordOther("presets", Loc.F("gp.hist", t.Name + (t.HasVariant ? " " + t.Variant : ""), Loc.T("gp.p." + preset), changed));
        return changed;
    }

    private static int ApplyXml(string file, Dictionary<string, string> values)
    {
        var doc = XDocument.Load(file);
        var root = doc.Root;
        if (root == null) return 0;
        int n = 0;
        foreach (var (k, v) in values)
        {
            // cheia poate fi în <graphics> sau <video> (VSync); o schimbăm doar dacă există deja
            var el = root.Element("graphics")?.Element(k) ?? root.Element("video")?.Element(k);
            if (el?.Attribute("value") is not { } a || a.Value == v) continue;
            a.Value = v; n++;
        }
        if (n > 0) doc.Save(file);
        return n;
    }

    private static int ApplyCs2(string file, Dictionary<string, string> values)
    {
        string text = File.ReadAllText(file);
        int n = 0;
        foreach (var (k, v) in values)
        {
            var rx = new Regex("(\"" + Regex.Escape(k) + "\"\\s+\")([^\"]*)(\")");
            var m = rx.Match(text);
            if (!m.Success || m.Groups[2].Value == v) continue;
            text = rx.Replace(text, "${1}" + v + "${3}", 1); n++;
        }
        if (n > 0) File.WriteAllText(file, text);
        return n;
    }

    private static int ApplyIni(string file, Dictionary<string, string> values)
    {
        var lines = File.ReadAllLines(file);
        int n = 0;
        for (int i = 0; i < lines.Length; i++)
        {
            var m = Regex.Match(lines[i], @"^(\s*)([\w.]+)(\s*=\s*)(.*?)\s*$");
            if (!m.Success || !values.TryGetValue(m.Groups[2].Value, out var v) || m.Groups[4].Value == v) continue;
            lines[i] = m.Groups[1].Value + m.Groups[2].Value + m.Groups[3].Value + v; n++;
        }
        if (n > 0) File.WriteAllLines(file, lines);
        return n;
    }

    public static bool HasBackup(GameTarget t) => t?.HasConfig == true && File.Exists(t.ConfigPath + ".consta-backup");

    public static bool Restore(GameTarget t)
    {
        if (!HasBackup(t)) return false;
        if (GameConfigService.IsRunning(t)) throw new InvalidOperationException(Loc.F("gp.err.running", t.Name));
        File.Copy(t.ConfigPath + ".consta-backup", t.ConfigPath, true);
        File.Delete(t.ConfigPath + ".consta-backup");
        HistoryService.RecordOther("presets", Loc.F("gp.hist.restore", t.Name + (t.HasVariant ? " " + t.Variant : "")));
        return true;
    }
}
