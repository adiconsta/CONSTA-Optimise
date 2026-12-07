using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using ConstaOptimise.Core;
using Microsoft.Win32;

namespace ConstaOptimise.Services;

/// <summary>Un joc adăugat manual (orice .exe).</summary>
public sealed class CustomGame
{
    public string Name { get; set; }
    public string Exe { get; set; }
}

/// <summary>Ce face Game Mode când pornește jocul.</summary>
public sealed class GameProfile
{
    public bool Enabled { get; set; } = true;
    public bool PowerPlan { get; set; } = true;
    public bool HighPriority { get; set; } = true;
    /// <summary>Pe procesoarele hibride (Intel 12–14 gen, Core Ultra): jocul rulează doar pe nucleele de performanță.</summary>
    public bool PCoresOnly { get; set; }
    public bool FreeRam { get; set; } = true;
    /// <summary>Temperează programele din fundal care mănâncă procesor cât timp rulează jocul (Sub normal + Efficiency mode).</summary>
    public bool BgGuard { get; set; } = true;
    public bool Overlay { get; set; } = true;
    /// <summary>Procese închise la pornirea jocului (nume fără .exe).</summary>
    public List<string> CloseApps { get; set; } = new();
}

public sealed class GameEntry : ObservableObject
{
    public string Id { get; init; }
    public string Name { get; init; }
    /// <summary>"steam" | "epic" | "fivem" | "gta" | "riot" | "custom"</summary>
    public string Source { get; init; }
    public string InstallDir { get; init; }
    /// <summary>Executabil exact (pentru jocurile adăugate manual).</summary>
    public string Exe { get; init; }
    /// <summary>Regex pe numele procesului (FiveM, GTA, Valorant…).</summary>
    public string ProcessPattern { get; init; }
    public string LaunchUri { get; init; }
    public string ImageUrl { get; init; }
    public string Initial => string.IsNullOrEmpty(Name) ? "?" : Name.Substring(0, 1).ToUpperInvariant();
    public string SourceText => Source switch { "steam" => "Steam", "epic" => "Epic Games", "fivem" => "FiveM", "gta" => "Rockstar", "riot" => "Riot", "bnet" => "Battle.net", _ => Loc.T("lib.custom") };

    public bool Matches(string processName, string path)
    {
        if (!string.IsNullOrEmpty(ProcessPattern) && Regex.IsMatch(processName ?? "", ProcessPattern, RegexOptions.IgnoreCase)) return true;
        if (string.IsNullOrEmpty(path)) return false;
        if (!string.IsNullOrEmpty(Exe)) return string.Equals(path, Exe, StringComparison.OrdinalIgnoreCase);
        if (!string.IsNullOrEmpty(InstallDir) && path.StartsWith(InstallDir.TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase))
        {
            // ignoră utilitarele din folderul jocului (launchere, crash reportere, redist)
            string f = Path.GetFileNameWithoutExtension(path).ToLowerInvariant();
            return !(f.Contains("crash") || f.Contains("report") || f.Contains("setup") || f.Contains("redist") || f.Contains("unins") || f.Contains("launcher") || f.Contains("easyanticheat") || f.Contains("battleye") || f.StartsWith("ue4prereq") || f == "vc_redist.x64");
        }
        return false;
    }
}

/// <summary>Găsește jocurile instalate: Steam, Epic, FiveM, GTA V, Riot, Battle.net + jocurile adăugate manual.</summary>
public static class GameLibraryService
{
    private static List<GameEntry> _cache;
    private static DateTime _cacheAt;

    public static List<GameEntry> All(bool refresh = false)
    {
        if (!refresh && _cache != null && (DateTime.Now - _cacheAt).TotalMinutes < 10) return _cache;
        var list = new List<GameEntry>();
        try { list.AddRange(Steam()); } catch { }
        try { list.AddRange(Epic()); } catch { }
        try { list.AddRange(Known()); } catch { }
        foreach (var c in Settings.Current.CustomGames.Where(c => !string.IsNullOrEmpty(c.Exe)))
            list.Add(new GameEntry { Id = "custom:" + c.Exe.ToLowerInvariant(), Name = c.Name, Source = "custom", Exe = c.Exe, LaunchUri = c.Exe });
        _cache = list.GroupBy(g => g.Id).Select(g => g.First()).OrderBy(g => g.Source == "fivem" ? 0 : 1).ThenBy(g => g.Name).ToList();
        _cacheAt = DateTime.Now;
        return _cache;
    }

    // ---------------- Steam ----------------
    private static IEnumerable<GameEntry> Steam()
    {
        string steam = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Valve\Steam", "SteamPath", null) as string;
        if (string.IsNullOrEmpty(steam)) yield break;
        steam = steam.Replace('/', '\\');
        var libs = new List<string> { steam };
        string vdf = Path.Combine(steam, "steamapps", "libraryfolders.vdf");
        if (File.Exists(vdf))
            foreach (Match m in Regex.Matches(File.ReadAllText(vdf), "\"path\"\\s+\"([^\"]+)\""))
                libs.Add(m.Groups[1].Value.Replace("\\\\", "\\"));
        var skip = new Regex(@"Steamworks|Redistributable|Proton|Steam Linux|SteamVR|Wallpaper Engine|Soundtrack|Dedicated Server|SDK", RegexOptions.IgnoreCase);
        foreach (var lib in libs.Distinct(StringComparer.OrdinalIgnoreCase))
        {
            string apps = Path.Combine(lib, "steamapps");
            if (!Directory.Exists(apps)) continue;
            foreach (var acf in Directory.EnumerateFiles(apps, "appmanifest_*.acf"))
            {
                string t = File.ReadAllText(acf);
                string id = Regex.Match(t, "\"appid\"\\s+\"(\\d+)\"").Groups[1].Value;
                string name = Regex.Match(t, "\"name\"\\s+\"([^\"]+)\"").Groups[1].Value;
                string dir = Regex.Match(t, "\"installdir\"\\s+\"([^\"]+)\"").Groups[1].Value;
                if (id == "" || name == "" || skip.IsMatch(name)) continue;
                yield return new GameEntry
                {
                    Id = "steam:" + id, Name = name, Source = "steam",
                    InstallDir = Path.Combine(apps, "common", dir),
                    LaunchUri = "steam://rungameid/" + id,
                    ImageUrl = $"https://cdn.cloudflare.steamstatic.com/steam/apps/{id}/header.jpg",
                };
            }
        }
    }

    // ---------------- Epic ----------------
    private static IEnumerable<GameEntry> Epic()
    {
        string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), @"Epic\EpicGamesLauncher\Data\Manifests");
        if (!Directory.Exists(dir)) yield break;
        foreach (var f in Directory.EnumerateFiles(dir, "*.item"))
        {
            JsonElement r;
            try { r = JsonDocument.Parse(File.ReadAllText(f)).RootElement; } catch { continue; }
            string S(string k) => r.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
            string name = S("DisplayName"), app = S("AppName"), loc = S("InstallLocation");
            if (string.IsNullOrEmpty(name) || string.IsNullOrEmpty(loc)) continue;
            if (r.TryGetProperty("AppCategories", out var cats) && cats.ValueKind == JsonValueKind.Array && !cats.EnumerateArray().Any(c => c.GetString() == "games")) continue;
            yield return new GameEntry
            {
                Id = "epic:" + app, Name = name, Source = "epic", InstallDir = loc.Replace('/', '\\'),
                LaunchUri = $"com.epicgames.launcher://apps/{Uri.EscapeDataString(S("CatalogNamespace") ?? "")}%3A{Uri.EscapeDataString(S("CatalogItemId") ?? "")}%3A{Uri.EscapeDataString(app)}?action=launch&silent=true",
            };
        }
    }

    // ---------------- jocuri cunoscute (FiveM, GTA V, Valorant, LoL…) ----------------
    public static string FiveMDir => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FiveM");
    public const string FiveMPattern = @"^FiveM(_b\d+)?_(GTAProcess|GameProcess)$|^FiveM_ChromeBrowser$";
    public const string FiveMGamePattern = @"^FiveM(_b\d+)?_(GTAProcess|GameProcess)$";

    private static IEnumerable<GameEntry> Known()
    {
        string fivemExe = Path.Combine(FiveMDir, "FiveM.exe");
        if (File.Exists(fivemExe))
            yield return new GameEntry { Id = "fivem", Name = "FiveM", Source = "fivem", ProcessPattern = FiveMGamePattern, LaunchUri = fivemExe };

        string gta = Registry.GetValue(@"HKEY_LOCAL_MACHINE\SOFTWARE\WOW6432Node\Rockstar Games\Grand Theft Auto V", "InstallFolder", null) as string;
        if (!string.IsNullOrEmpty(gta) && Directory.Exists(gta))
            yield return new GameEntry { Id = "gta5", Name = "Grand Theft Auto V", Source = "gta", InstallDir = gta, ProcessPattern = @"^GTA5(_Enhanced)?$", LaunchUri = "steam://rungameid/271590" };

        string riot = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), @"Riot Games\Metadata");
        if (Directory.Exists(Path.Combine(riot, "valorant.live")))
            yield return new GameEntry { Id = "valorant", Name = "VALORANT", Source = "riot", ProcessPattern = @"^VALORANT-Win64-Shipping$" };
        if (Directory.Exists(Path.Combine(riot, "league_of_legends.live")))
            yield return new GameEntry { Id = "lol", Name = "League of Legends", Source = "riot", ProcessPattern = @"^League of Legends$" };
    }

    public static void AddCustom(string name, string exe)
    {
        if (Settings.Current.CustomGames.Any(c => string.Equals(c.Exe, exe, StringComparison.OrdinalIgnoreCase))) return;
        Settings.Current.CustomGames.Add(new CustomGame { Name = name, Exe = exe });
        Settings.Save();
        _cache = null;
    }

    public static void RemoveCustom(string exe)
    {
        Settings.Current.CustomGames.RemoveAll(c => string.Equals(c.Exe, exe, StringComparison.OrdinalIgnoreCase));
        Settings.Save();
        _cache = null;
    }

    public static GameProfile ProfileFor(string gameId)
    {
        if (Settings.Current.GameProfiles.TryGetValue(gameId, out var p)) return p;
        // FiveM: profil recomandat implicit (P-cores pe CPU-urile hibride ajută mult la stutter în orașe aglomerate)
        return new GameProfile { PCoresOnly = gameId is "fivem" or "gta5" && CpuTopology.IsHybrid };
    }

    public static void SaveProfile(string gameId, GameProfile p)
    {
        Settings.Current.GameProfiles[gameId] = p;
        Settings.Save();
    }

    /// <summary>
    /// Pornește jocul ca utilizator normal, nu ca administrator. CONSTA rulează ca administrator (pentru optimizări),
    /// iar un program pornit direct din el ar moșteni drepturile; FiveM refuză să ruleze așa („elevated privileges”),
    /// iar alte jocuri și launchere (Steam, Epic) au probleme cu overlay-ul sau cu salvările.
    /// Îl lăsăm pe Explorer (care rulează mereu fără drepturi de admin) să-l deschidă în locul nostru.
    /// </summary>
    public static void Launch(GameEntry g)
    {
        if (string.IsNullOrEmpty(g.LaunchUri)) return;
        if (g.Id == "fivem" && ClearRunAsAdmin(g.LaunchUri)) Toast.Show(Loc.T("lib.fivem.admin"), ToastKind.Info);
        if (IsElevated && Process.GetProcessesByName("explorer").Length > 0)
        {
            try
            {
                Process.Start(new ProcessStartInfo("explorer.exe", "\"" + g.LaunchUri + "\"")
                {
                    UseShellExecute = false,
                    WorkingDirectory = File.Exists(g.LaunchUri) ? Path.GetDirectoryName(g.LaunchUri) : Environment.CurrentDirectory,
                });
                return;
            }
            catch { /* cădem pe pornirea normală */ }
        }
        Process.Start(new ProcessStartInfo(g.LaunchUri) { UseShellExecute = true });
    }

    /// <summary>
    /// FiveM nu pornește deloc dacă FiveM.exe e setat „Rulează ca administrator” (Proprietăți → Compatibilitate).
    /// Scoatem doar acel flag, pentru FiveM, și păstrăm restul setărilor de compatibilitate.
    /// </summary>
    private static bool ClearRunAsAdmin(string exe)
    {
        bool changed = false;
        const string key = @"Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers";
        foreach (var root in new[] { Registry.CurrentUser, Registry.LocalMachine })
        {
            try
            {
                using var k = root.OpenSubKey(key, true);
                if (k?.GetValue(exe) is not string v || !v.Contains("RUNASADMIN", StringComparison.OrdinalIgnoreCase)) continue;
                var rest = v.Split(' ', StringSplitOptions.RemoveEmptyEntries).Where(f => !f.Equals("RUNASADMIN", StringComparison.OrdinalIgnoreCase)).ToList();
                if (rest.Count == 0 || (rest.Count == 1 && rest[0] == "~")) k.DeleteValue(exe, false);
                else k.SetValue(exe, string.Join(" ", rest));
                changed = true;
            }
            catch { }
        }
        return changed;
    }

    private static bool IsElevated
    {
        get { try { using var id = System.Security.Principal.WindowsIdentity.GetCurrent(); return new System.Security.Principal.WindowsPrincipal(id).IsInRole(System.Security.Principal.WindowsBuiltInRole.Administrator); } catch { return false; } }
    }

    // ---------------- calea procesului (merge și pentru procesele protejate de anti-cheat) ----------------
    [DllImport("kernel32.dll", SetLastError = true)] private static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] private static extern bool QueryFullProcessImageName(IntPtr h, int flags, StringBuilder name, ref int size);
    [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr h);

    public static string PathOf(int pid)
    {
        IntPtr h = OpenProcess(0x1000, false, pid); // PROCESS_QUERY_LIMITED_INFORMATION
        if (h == IntPtr.Zero) return null;
        try
        {
            var sb = new StringBuilder(1024); int size = sb.Capacity;
            return QueryFullProcessImageName(h, 0, sb, ref size) ? sb.ToString() : null;
        }
        finally { CloseHandle(h); }
    }
}

/// <summary>Detectează nucleele de performanță (P-cores) pe procesoarele hibride.</summary>
public static class CpuTopology
{
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GetLogicalProcessorInformationEx(int relationship, IntPtr buffer, ref uint length);

    private static (bool hybrid, long pMask)? _info;

    public static bool IsHybrid => Info().hybrid;
    public static long PCoreMask => Info().pMask;

    private static (bool hybrid, long pMask) Info()
    {
        if (_info.HasValue) return _info.Value;
        _info = (false, 0);
        try
        {
            uint len = 0;
            GetLogicalProcessorInformationEx(0, IntPtr.Zero, ref len); // RelationProcessorCore
            IntPtr buf = Marshal.AllocHGlobal((int)len);
            try
            {
                if (!GetLogicalProcessorInformationEx(0, buf, ref len)) return _info.Value;
                var cores = new List<(byte eff, long mask)>();
                long off = 0;
                while (off < len)
                {
                    IntPtr p = buf + (int)off;
                    int size = Marshal.ReadInt32(p, 4);
                    // PROCESSOR_RELATIONSHIP: Flags(1) EfficiencyClass(1) Reserved(20) GroupCount(2) GroupMask[]: Mask(8) Group(2) Reserved(6)
                    byte eff = Marshal.ReadByte(p, 8 + 1);
                    short groups = Marshal.ReadInt16(p, 8 + 22);
                    long mask = groups > 0 ? Marshal.ReadInt64(p, 8 + 24) : 0;
                    ushort group = groups > 0 ? (ushort)Marshal.ReadInt16(p, 8 + 32) : (ushort)0;
                    if (group == 0) cores.Add((eff, mask));
                    off += size;
                }
                byte max = cores.Count > 0 ? cores.Max(c => c.eff) : (byte)0;
                bool hybrid = cores.Select(c => c.eff).Distinct().Count() > 1;
                long pMask = cores.Where(c => c.eff == max).Aggregate(0L, (a, c) => a | c.mask);
                _info = (hybrid, pMask);
            }
            finally { Marshal.FreeHGlobal(buf); }
        }
        catch { }
        return _info.Value;
    }
}
