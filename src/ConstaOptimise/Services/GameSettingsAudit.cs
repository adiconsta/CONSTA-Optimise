using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

/// <summary>O setare din joc care costă FPS, cu explicația pe înțelesul tuturor.</summary>
public sealed class AuditItem
{
    /// <summary>"bad" (costă mult) | "warn" (costă puțin / depinde)</summary>
    public string Level { get; init; }
    public string Title { get; init; }
    public string Detail { get; init; }
    public string Icon => Level == "bad" ? "\uE7BA" : "\uE946";
}

public sealed class AuditResult
{
    public bool Supported { get; init; }
    public List<AuditItem> Items { get; init; } = new();
    /// <summary>Amprenta setărilor relevante: dacă diferă între „înainte” și „după”, setările jocului au fost schimbate între teste.</summary>
    public string Key { get; init; }
    public int Heavy => Items.Count(i => i.Level == "bad");
    public string Summary => !Supported ? Loc.T("au.unsupported")
        : Items.Count == 0 ? Loc.T("au.clean")
        : Loc.F("au.summary", Heavy, Items.Count - Heavy);
}

/// <summary>
/// Citește setările grafice ale jocului (fără să le schimbe) și arată ce e pus prea sus și cât costă.
/// GTA V Legacy și FiveM (format cunoscut), CS2 și VALORANT (cheile documentate). GTA V / FiveM Enhanced: în curând.
/// </summary>
public static class GameSettingsAudit
{
    public static AuditResult Audit(GameTarget t)
    {
        if (t == null || !t.HasConfig) return new AuditResult { Supported = false };
        try
        {
            return t.Id switch
            {
                "gta-legacy" or "fivem-legacy" => Gta(t.ConfigPath),
                "gta-enhanced" or "fivem-enhanced" => GtaEnhanced(t.ConfigPath),
                "cs2" => Cs2(t.ConfigPath),
                "valorant" => Valorant(t.ConfigPath),
                _ => new AuditResult { Supported = false },
            };
        }
        catch { return new AuditResult { Supported = false }; }
    }

    private static string Hash(IEnumerable<string> parts) =>
        Convert.ToHexString(SHA1.HashData(Encoding.UTF8.GetBytes(string.Join("|", parts))))[..12];

    private static AuditItem Item(string lvl, string key, params object[] a) =>
        new() { Level = lvl, Title = a.Length == 0 ? Loc.T(key) : Loc.F(key, a), Detail = Loc.T(key + ".d") };

    // ---------------- GTA V Legacy / FiveM ----------------
    private static AuditResult Gta(string file)
    {
        var root = XDocument.Load(file).Root;
        var g = root?.Element("graphics");
        var v = root?.Element("video");
        if (g == null) return new AuditResult { Supported = false };
        string S(XElement p, string k) => p?.Element(k)?.Attribute("value")?.Value;
        int I(XElement p, string k) => int.TryParse(S(p, k), out var x) ? x : 0;
        double F(XElement p, string k) => double.TryParse(S(p, k), NumberStyles.Float, CultureInfo.InvariantCulture, out var x) ? x : 0;
        bool B(XElement p, string k) => string.Equals(S(p, k), "true", StringComparison.OrdinalIgnoreCase);

        var l = new List<AuditItem>();
        int msaa = I(g, "MSAA");
        if (msaa > 0) l.Add(Item("bad", "au.gta.msaa", msaa));
        if (B(g, "TXAA_Enabled") && msaa > 0) l.Add(Item("warn", "au.gta.txaa"));
        if (I(g, "ReflectionMSAA") > 0) l.Add(Item("bad", "au.gta.rmsaa"));
        if (I(g, "GrassQuality") >= 2) l.Add(Item("bad", "au.gta.grass"));
        if (I(g, "Shadow_SoftShadows") >= 4) l.Add(Item("bad", "au.gta.pcss"));
        if (I(g, "ShadowQuality") >= 3 || B(g, "UltraShadows_Enabled")) l.Add(Item("warn", "au.gta.shadow"));
        if (B(g, "Shadow_LongShadows")) l.Add(Item("warn", "au.gta.longshadow"));
        if (I(g, "PostFX") >= 3) l.Add(Item("warn", "au.gta.postfx"));
        if (I(g, "ReflectionQuality") >= 3) l.Add(Item("warn", "au.gta.reflect"));
        if (F(g, "MaxLodScale") > 0.05) l.Add(Item("bad", "au.gta.extdist"));
        if (B(g, "HdStreamingInFlight")) l.Add(Item("warn", "au.gta.hdflight"));
        if (F(g, "MotionBlurStrength") > 0.01) l.Add(Item("warn", "au.gta.blur"));
        if (I(v, "VSync") > 0) l.Add(Item("warn", "au.vsync"));

        var keys = new[] { "MSAA", "TXAA_Enabled", "ReflectionMSAA", "GrassQuality", "Shadow_SoftShadows", "ShadowQuality", "UltraShadows_Enabled", "Shadow_LongShadows", "PostFX",
                           "ReflectionQuality", "MaxLodScale", "LodScale", "HdStreamingInFlight", "TextureQuality", "ShaderQuality", "SSAO", "WaterQuality", "ParticleQuality", "CityDensity" };
        var parts = keys.Select(k => k + "=" + S(g, k)).Append("VSync=" + S(v, "VSync")).Append("W=" + S(v, "ScreenWidth")).Append("H=" + S(v, "ScreenHeight"));
        return new AuditResult { Supported = true, Items = l, Key = Hash(parts) };
    }

    // ---------------- GTA V Enhanced / FiveM Enhanced ----------------
    private static AuditResult GtaEnhanced(string file)
    {
        var root = XDocument.Load(file).Root;
        var g = root?.Element("graphics");
        var v = root?.Element("video");
        if (g == null) return new AuditResult { Supported = false };
        string S(XElement p, string k) => p?.Element(k)?.Attribute("value")?.Value;
        int I(XElement p, string k) => int.TryParse(S(p, k), out var x) ? x : 0;
        double F(XElement p, string k) => double.TryParse(S(p, k), NumberStyles.Float, CultureInfo.InvariantCulture, out var x) ? x : 0;
        bool B(XElement p, string k) => string.Equals(S(p, k), "true", StringComparison.OrdinalIgnoreCase);
        // fișier de tip Legacy ales la Enhanced: analiza Legacy
        if (g.Element("Raytracing_Enabled") == null && g.Element("MSAA") != null) return Gta(file);

        var l = new List<AuditItem>();
        bool rt = B(g, "Raytracing_Enabled");
        if (rt && B(g, "RTIndirectDiffuse_Enabled")) l.Add(Item("bad", "au.gtae.rtgi"));
        if (rt && (B(g, "RTReflection_Enabled") || B(g, "RTShadows_Enabled") || B(g, "RTAmbientOcclusion_Enabled"))) l.Add(Item("warn", "au.gtae.rt"));
        if (I(g, "GrassQuality") >= 3) l.Add(Item("bad", "au.gta.grass"));
        if (I(g, "Shadow_SoftShadows") >= 4) l.Add(Item("bad", "au.gta.pcss"));
        if (B(g, "UltraShadows_Enabled") || B(g, "Shadow_LongShadows")) l.Add(Item("warn", "au.gta.longshadow"));
        if (F(g, "MaxLodScale") > 0.05) l.Add(Item("bad", "au.gta.extdist"));
        if (F(g, "MotionBlurStrength") > 0.01) l.Add(Item("warn", "au.gta.blur"));
        if (I(v, "VSync") > 0) l.Add(Item("warn", "au.vsync"));

        var keys = new[] { "Raytracing_Enabled", "RTIndirectDiffuse_Enabled", "RTReflection_Enabled", "RTShadows_Enabled", "RTAmbientOcclusion_Enabled", "GrassQuality", "Shadow_SoftShadows",
                           "ShadowQuality", "UltraShadows_Enabled", "Shadow_LongShadows", "PostFX", "ReflectionQuality", "MaxLodScale", "TextureQuality", "ShaderQuality", "dlssQuality", "fsr3Quality", "ResScalingType", "SamplingMode" };
        var parts = keys.Select(k => k + "=" + S(g, k)).Append("VSync=" + S(v, "VSync")).Append("W=" + S(v, "ScreenWidth")).Append("H=" + S(v, "ScreenHeight"));
        return new AuditResult { Supported = true, Items = l, Key = Hash(parts) };
    }

    // ---------------- CS2 (cs2_video.txt) ----------------
    private static AuditResult Cs2(string file)
    {
        var vals = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (Match m in Regex.Matches(File.ReadAllText(file), "\"(setting\\.[^\"]+)\"\\s+\"([^\"]*)\""))
            vals[m.Groups[1].Value] = m.Groups[2].Value;
        string V(string k) => vals.TryGetValue("setting." + k, out var x) ? x : null;
        int I(string k) => int.TryParse(V(k), out var x) ? x : -1;

        var l = new List<AuditItem>();
        if (I("msaa_samples") >= 8) l.Add(Item("bad", "au.cs2.msaa"));
        if (I("mat_vsync") > 0) l.Add(Item("warn", "au.vsync"));
        if (I("r_low_latency") == 0 && GameConfigService.Gpu().Nvidia) l.Add(Item("warn", "au.cs2.reflex"));
        if (I("fullscreen") == 0) l.Add(Item("warn", "au.cs2.windowed"));
        return new AuditResult { Supported = true, Items = l, Key = Hash(vals.OrderBy(k => k.Key).Select(k => k.Key + "=" + k.Value)) };
    }

    // ---------------- VALORANT (GameUserSettings.ini) ----------------
    private static AuditResult Valorant(string file)
    {
        string text = File.ReadAllText(file);
        var sg = Regex.Matches(text, @"^\s*(sg\.\w+)\s*=\s*(\d+)", RegexOptions.Multiline).ToDictionary(m => m.Groups[1].Value, m => int.Parse(m.Groups[2].Value), StringComparer.OrdinalIgnoreCase);
        var l = new List<AuditItem>();
        var high = sg.Where(kv => !kv.Key.Equals("sg.ResolutionQuality", StringComparison.OrdinalIgnoreCase) && kv.Value >= 3).Select(kv => kv.Key[3..].Replace("Quality", "")).ToList();
        if (high.Count > 0) l.Add(new AuditItem { Level = high.Count >= 3 ? "bad" : "warn", Title = Loc.F("au.val.high", string.Join(", ", high)), Detail = Loc.T("au.val.high.d") });
        if (Regex.IsMatch(text, @"bUseVSync\s*=\s*True", RegexOptions.IgnoreCase)) l.Add(Item("warn", "au.vsync"));
        var parts = sg.OrderBy(k => k.Key).Select(k => k.Key + "=" + k.Value).Append("vsync=" + Regex.Match(text, @"bUseVSync\s*=\s*(\w+)").Groups[1].Value);
        return new AuditResult { Supported = true, Items = l, Key = Hash(parts) };
    }
}
