using System.Diagnostics;
using System.Net.Http;
using System.Net.Sockets;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using ConstaOptimise.Core;
using Microsoft.Win32;

namespace ConstaOptimise.Services;

public sealed class CacheFolder : ObservableObject
{
    public string Key { get; init; }
    public string Path { get; init; }
    public string Title => Loc.T("fm.cache." + Key);
    public string Desc => Loc.T("fm.cache." + Key + ".d");
    private long _size; public long Size { get => _size; set { Set(ref _size, value); OnPropertyChanged(nameof(SizeText)); } }
    public string SizeText => Fmt.Bytes(Size);
    /// <summary>Bifat implicit? Cache-ul de resurse al serverelor nu: se descarcă greu din nou.</summary>
    public bool DefaultChecked { init => _checked = value; }
    public bool Slow { get; init; }
    private bool _checked = true; public bool IsChecked { get => _checked; set => Set(ref _checked, value); }
}

public sealed class FiveMServerInfo
{
    public string Name { get; init; }
    public string Endpoint { get; init; }
    public int Players { get; init; }
    public int MaxPlayers { get; init; }
    public double PingMs { get; init; }
    public double JitterMs { get; init; }
    public int Lost { get; init; }
}

/// <summary>
/// Optimizare dedicată FiveM / GTA V: curățarea cache-ului FiveM (fără să atingă datele salvate), presetări grafice
/// scrise direct în setările jocului (cu backup), preferința de placă video, Fullscreen Optimizations și ping-ul la serverul tău.
/// </summary>
public static class FiveMService
{
    public static string AppDir => System.IO.Path.Combine(GameLibraryService.FiveMDir, "FiveM.app");
    public static bool Installed => File.Exists(System.IO.Path.Combine(GameLibraryService.FiveMDir, "FiveM.exe"));
    public static bool Running => Process.GetProcesses().Any(p => { try { return Regex.IsMatch(p.ProcessName, @"^FiveM", RegexOptions.IgnoreCase); } finally { p.Dispose(); } });

    public static string GtaDir
    {
        get
        {
            string p = Registry.GetValue(@"HKEY_LOCAL_MACHINE\SOFTWARE\WOW6432Node\Rockstar Games\Grand Theft Auto V", "InstallFolder", null) as string;
            if (!string.IsNullOrEmpty(p) && Directory.Exists(p)) return p;
            var steam = GameLibraryService.All().FirstOrDefault(g => g.Id == "steam:271590");
            return steam?.InstallDir;
        }
    }

    // ---------------- cache ----------------
    public static List<CacheFolder> CacheFolders() => new()
    {
        new() { Key = "cache", Path = System.IO.Path.Combine(AppDir, "data", "cache") },
        // resursele serverelor: debifate implicit, pentru că se descarcă din nou greu la următoarea intrare
        new() { Key = "server", Path = System.IO.Path.Combine(AppDir, "data", "server-cache"), DefaultChecked = false, Slow = true },
        new() { Key = "serverpriv", Path = System.IO.Path.Combine(AppDir, "data", "server-cache-priv"), DefaultChecked = false, Slow = true },
        new() { Key = "nui", Path = System.IO.Path.Combine(AppDir, "data", "nui-storage") },
        new() { Key = "crashes", Path = System.IO.Path.Combine(AppDir, "crashes") },
        new() { Key = "logs", Path = System.IO.Path.Combine(AppDir, "logs") },
    };

    // implicit, .NET sare peste fișierele ascunse/de sistem: FiveM își marchează o parte din cache așa, de aici mărimea greșită
    private static System.IO.EnumerationOptions AllFiles => new() { RecurseSubdirectories = false, IgnoreInaccessible = true, AttributesToSkip = 0 };

    /// <summary>Mărimea reală a folderului: toate fișierele, inclusiv cele ascunse; un fișier blocat nu oprește numărătoarea.</summary>
    public static long SizeOf(string dir)
    {
        if (!Directory.Exists(dir)) return 0;
        long s = 0;
        var stack = new Stack<DirectoryInfo>(); stack.Push(new DirectoryInfo(dir));
        while (stack.Count > 0)
        {
            var d = stack.Pop();
            try { foreach (var f in d.EnumerateFiles("*", AllFiles)) { try { s += f.Length; } catch { } } } catch { }
            try
            {
                foreach (var sub in d.EnumerateDirectories("*", AllFiles))
                    if (!sub.Attributes.HasFlag(FileAttributes.ReparsePoint)) stack.Push(sub); // fără legături, ca să nu numărăm de două ori
            }
            catch { }
        }
        return s;
    }

    /// <summary>Șterge conținutul folderelor (nu folderele). Fișierele „game-storage” și setările rămân neatinse.</summary>
    public static long Clean(IEnumerable<CacheFolder> folders)
    {
        long freed = 0;
        foreach (var dir in folders.Select(f => f.Path))
        {
            if (!Directory.Exists(dir)) continue;
            foreach (var file in new DirectoryInfo(dir).EnumerateFiles("*", new System.IO.EnumerationOptions { RecurseSubdirectories = true, IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint }))
            {
                // în folderul cache, subprocess conține executabilele FiveM: nu le ștergem
                if (file.FullName.Contains(@"\subprocess\", StringComparison.OrdinalIgnoreCase) || file.FullName.Contains(@"\game-storage\", StringComparison.OrdinalIgnoreCase)) continue;
                try { long l = file.Length; file.Delete(); freed += l; } catch { }
            }
        }
        return freed;
    }

    // ---------------- setări grafice ----------------
    /// <summary>FiveM își ține propria copie a setărilor GTA; GTA V (single player) pe cea din Documente.</summary>
    public static List<string> SettingsFiles()
    {
        var l = new List<string>();
        string cfx = System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "CitizenFX", "gta5_settings.xml");
        string docs = System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Rockstar Games", "GTA V", "settings.xml");
        if (File.Exists(cfx)) l.Add(cfx);
        if (File.Exists(docs)) l.Add(docs);
        return l;
    }

    // valorile GTA: 0 = Normal, 1 = High, 2 = Very High, 3 = Ultra
    private static readonly Dictionary<string, Dictionary<string, string>> Presets = new()
    {
        ["competitive"] = new()
        {
            ["TextureQuality"] = "1", ["ShaderQuality"] = "0", ["ShadowQuality"] = "1", ["ReflectionQuality"] = "0", ["ReflectionMSAA"] = "0",
            ["SSAO"] = "0", ["AnisotropicFiltering"] = "2", ["MSAA"] = "0", ["FXAA_Enabled"] = "true", ["TXAA_Enabled"] = "false",
            ["ParticleQuality"] = "0", ["WaterQuality"] = "0", ["GrassQuality"] = "0", ["PostFX"] = "0", ["Tessellation"] = "0",
            ["Shadow_SoftShadows"] = "0", ["UltraShadows_Enabled"] = "false", ["Shadow_ParticleShadows"] = "false", ["Shadow_LongShadows"] = "false",
            ["Shadow_Distance"] = "1.000000", ["Lighting_FogVolumes"] = "false", ["Shader_SSA"] = "false", ["DoF"] = "false",
            ["MotionBlurStrength"] = "0.000000", ["CityDensity"] = "0.500000", ["PedVarietyMultiplier"] = "0.500000", ["VehicleVarietyMultiplier"] = "0.500000",
            ["LodScale"] = "0.700000", ["MaxLodScale"] = "0.000000", ["PedLodBias"] = "0.200000", ["VehicleLodBias"] = "0.000000",
            ["HdStreamingInFlight"] = "false", ["Reflection_MipBlur"] = "false", ["SamplingMode"] = "0", ["VSync"] = "0",
        },
        ["balanced"] = new()
        {
            ["TextureQuality"] = "2", ["ShaderQuality"] = "1", ["ShadowQuality"] = "2", ["ReflectionQuality"] = "1", ["ReflectionMSAA"] = "0",
            ["SSAO"] = "1", ["AnisotropicFiltering"] = "4", ["MSAA"] = "0", ["FXAA_Enabled"] = "true", ["TXAA_Enabled"] = "false",
            ["ParticleQuality"] = "1", ["WaterQuality"] = "1", ["GrassQuality"] = "1", ["PostFX"] = "1", ["Tessellation"] = "1",
            ["Shadow_SoftShadows"] = "1", ["UltraShadows_Enabled"] = "false", ["Shadow_ParticleShadows"] = "true", ["Shadow_LongShadows"] = "false",
            ["Shadow_Distance"] = "1.000000", ["Lighting_FogVolumes"] = "true", ["Shader_SSA"] = "true", ["DoF"] = "false",
            ["MotionBlurStrength"] = "0.000000", ["CityDensity"] = "0.800000", ["PedVarietyMultiplier"] = "0.800000", ["VehicleVarietyMultiplier"] = "0.800000",
            ["LodScale"] = "0.900000", ["MaxLodScale"] = "0.000000", ["PedLodBias"] = "0.400000", ["VehicleLodBias"] = "0.200000",
            ["HdStreamingInFlight"] = "false", ["Reflection_MipBlur"] = "true", ["SamplingMode"] = "0", ["VSync"] = "0",
        },
        ["quality"] = new()
        {
            ["TextureQuality"] = "2", ["ShaderQuality"] = "2", ["ShadowQuality"] = "3", ["ReflectionQuality"] = "2", ["ReflectionMSAA"] = "0",
            ["SSAO"] = "2", ["AnisotropicFiltering"] = "16", ["MSAA"] = "0", ["FXAA_Enabled"] = "true", ["TXAA_Enabled"] = "false",
            ["ParticleQuality"] = "2", ["WaterQuality"] = "2", ["GrassQuality"] = "2", ["PostFX"] = "2", ["Tessellation"] = "2",
            ["Shadow_SoftShadows"] = "3", ["UltraShadows_Enabled"] = "false", ["Shadow_ParticleShadows"] = "true", ["Shadow_LongShadows"] = "true",
            ["Shadow_Distance"] = "1.000000", ["Lighting_FogVolumes"] = "true", ["Shader_SSA"] = "true", ["DoF"] = "false",
            ["MotionBlurStrength"] = "0.000000", ["CityDensity"] = "1.000000", ["PedVarietyMultiplier"] = "1.000000", ["VehicleVarietyMultiplier"] = "1.000000",
            ["LodScale"] = "1.000000", ["MaxLodScale"] = "0.000000", ["PedLodBias"] = "0.600000", ["VehicleLodBias"] = "0.400000",
            ["HdStreamingInFlight"] = "false", ["Reflection_MipBlur"] = "true", ["SamplingMode"] = "0", ["VSync"] = "0",
        },
    };

    /// <summary>Aplică presetarea în toate fișierele de setări găsite. Face backup o singură dată (originalul tău).</summary>
    public static int ApplyPreset(string preset)
    {
        if (!Presets.TryGetValue(preset, out var values)) return 0;
        int changed = 0;
        foreach (var file in SettingsFiles())
        {
            string backup = file + ".consta-backup";
            if (!File.Exists(backup)) File.Copy(file, backup);
            var doc = XDocument.Load(file);
            var root = doc.Root;
            if (root == null) continue;
            var graphics = root.Element("graphics");
            var video = root.Element("video");
            foreach (var (k, v) in values)
            {
                var parent = k == "VSync" ? video : graphics;
                if (parent == null) continue;
                var el = parent.Element(k);
                if (el == null) { parent.Add(new XElement(k, new XAttribute("value", v))); changed++; continue; }
                if (el.Attribute("value")?.Value != v) { el.SetAttributeValue("value", v); changed++; }
            }
            doc.Save(file);
        }
        return changed;
    }

    public static bool HasBackup() => SettingsFiles().Any(f => File.Exists(f + ".consta-backup"));

    public static int RestoreBackup()
    {
        int n = 0;
        foreach (var f in SettingsFiles())
        {
            string b = f + ".consta-backup";
            if (!File.Exists(b)) continue;
            File.Copy(b, f, true);
            File.Delete(b);
            n++;
        }
        return n;
    }

    // ---------------- Windows: GPU și Fullscreen Optimizations ----------------
    /// <summary>Executabilele relevante: FiveM.exe, procesele de joc FiveM (pe fiecare build) și GTA5.exe.</summary>
    public static List<string> GameExecutables()
    {
        var l = new List<string>();
        string fivem = System.IO.Path.Combine(GameLibraryService.FiveMDir, "FiveM.exe");
        if (File.Exists(fivem)) l.Add(fivem);
        string sub = System.IO.Path.Combine(AppDir, "data", "cache", "subprocess");
        if (Directory.Exists(sub))
            l.AddRange(Directory.EnumerateFiles(sub, "*.exe").Where(f => Regex.IsMatch(System.IO.Path.GetFileNameWithoutExtension(f), GameLibraryService.FiveMGamePattern, RegexOptions.IgnoreCase)));
        string gta = GtaDir;
        if (gta != null)
            foreach (var n in new[] { "GTA5.exe", "GTA5_Enhanced.exe" })
                if (File.Exists(System.IO.Path.Combine(gta, n))) l.Add(System.IO.Path.Combine(gta, n));
        return l;
    }

    private const string GpuPrefKey = @"Software\Microsoft\DirectX\UserGpuPreferences";
    private const string LayersKey = @"Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers";

    public static bool GpuPrefOn()
    {
        using var k = Registry.CurrentUser.OpenSubKey(GpuPrefKey);
        var exes = GameExecutables();
        return exes.Count > 0 && exes.All(e => (k?.GetValue(e) as string)?.Contains("GpuPreference=2") == true);
    }

    public static void SetGpuPref(bool on)
    {
        using var k = Registry.CurrentUser.CreateSubKey(GpuPrefKey, true);
        foreach (var e in GameExecutables())
            if (on) k.SetValue(e, "GpuPreference=2;", RegistryValueKind.String); else k.DeleteValue(e, false);
    }

    public static bool FsoOff()
    {
        using var k = Registry.CurrentUser.OpenSubKey(LayersKey);
        var exes = GameExecutables();
        return exes.Count > 0 && exes.All(e => (k?.GetValue(e) as string)?.Contains("DISABLEDXMAXIMIZEDWINDOWEDMODE") == true);
    }

    public static void SetFsoOff(bool on)
    {
        using var k = Registry.CurrentUser.CreateSubKey(LayersKey, true);
        foreach (var e in GameExecutables())
        {
            string cur = k.GetValue(e) as string ?? "";
            var flags = cur.Replace("~", "").Split(' ', StringSplitOptions.RemoveEmptyEntries).ToList();
            flags.RemoveAll(f => f == "DISABLEDXMAXIMIZEDWINDOWEDMODE");
            if (on) flags.Add("DISABLEDXMAXIMIZEDWINDOWEDMODE");
            if (flags.Count == 0) k.DeleteValue(e, false);
            else k.SetValue(e, "~ " + string.Join(" ", flags), RegistryValueKind.String);
        }
    }

    // ---------------- ping la server ----------------
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(10) };

    /// <summary>Acceptă un cod cfx.re (ex. „abc123”, „cfx.re/join/abc123”) sau IP:port.</summary>
    public static async Task<FiveMServerInfo> PingServerAsync(string input)
    {
        input = (input ?? "").Trim();
        string name = null, endpoint = null; int players = 0, max = 0;
        var code = Regex.Match(input, @"(?:cfx\.re/join/)?([a-z0-9]{6})$", RegexOptions.IgnoreCase);
        if (!input.Contains('.') || input.Contains("cfx.re", StringComparison.OrdinalIgnoreCase))
        {
            if (!code.Success) throw new ArgumentException(Loc.T("fm.ping.bad"));
            Http.DefaultRequestHeaders.UserAgent.TryParseAdd("CONSTA-Optimise");
            using var doc = JsonDocument.Parse(await Http.GetStringAsync("https://servers-frontend.fivem.net/api/servers/single/" + code.Groups[1].Value));
            var d = doc.RootElement.GetProperty("Data");
            name = d.TryGetProperty("hostname", out var h) ? Regex.Replace(h.GetString() ?? "", @"\^\d", "").Trim() : code.Groups[1].Value;
            if (d.TryGetProperty("clients", out var c)) players = c.GetInt32();
            if (d.TryGetProperty("sv_maxclients", out var m)) max = m.GetInt32();
            if (d.TryGetProperty("connectEndPoints", out var eps) && eps.GetArrayLength() > 0) endpoint = eps[0].GetString();
            if (endpoint == null || endpoint.StartsWith("http", StringComparison.OrdinalIgnoreCase)) throw new InvalidOperationException(Loc.T("fm.ping.proxy"));
        }
        else endpoint = input.Contains(':') ? input : input + ":30120";

        var parts = endpoint.Split(':');
        string host = parts[0]; int port = parts.Length > 1 && int.TryParse(parts[1], out var pt) ? pt : 30120;
        var samples = new List<double>(); int lost = 0;
        for (int i = 0; i < 8; i++)
        {
            var sw = Stopwatch.StartNew();
            try
            {
                using var tcp = new TcpClient();
                var connect = tcp.ConnectAsync(host, port);
                if (await Task.WhenAny(connect, Task.Delay(2000)) == connect && tcp.Connected) samples.Add(sw.Elapsed.TotalMilliseconds);
                else lost++;
            }
            catch { lost++; }
            await Task.Delay(150);
        }
        double avg = samples.Count > 0 ? samples.OrderBy(x => x).Skip(samples.Count > 3 ? 1 : 0).Average() : 0;
        double jit = samples.Count > 1 ? samples.Zip(samples.Skip(1), (a, b) => Math.Abs(a - b)).Average() : 0;
        return new FiveMServerInfo { Name = name ?? endpoint, Endpoint = endpoint, Players = players, MaxPlayers = max, PingMs = avg, JitterMs = jit, Lost = lost };
    }
}
