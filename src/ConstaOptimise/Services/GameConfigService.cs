using System.Diagnostics;
using System.Management;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using ConstaOptimise.Core;
using Microsoft.Win32;

namespace ConstaOptimise.Services;

/// <summary>O verificare făcută înainte de a atinge setările unui joc.</summary>
public sealed class PreflightItem
{
    /// <summary>"ok" | "warn" | "bad"</summary>
    public string Level { get; init; }
    public string Text { get; init; }
    public string Icon => Level == "ok" ? "\uE73E" : Level == "warn" ? "\uE7BA" : "\uE711";
}

/// <summary>
/// Un joc (sau o variantă: Legacy / Enhanced) pentru care CONSTA știe unde își ține setările.
/// Găsește automat folderul jocului și fișierul de setări; dacă nu le găsește, utilizatorul le alege manual.
/// </summary>
public sealed class GameTarget : ObservableObject
{
    public string Id { get; init; }
    public string Name { get; init; }
    /// <summary>„Legacy”, „Enhanced” sau gol.</summary>
    public string Variant { get; init; }
    public bool HasVariant => !string.IsNullOrEmpty(Variant);
    public string Initial { get; init; }
    /// <summary>Numele fișierului de setări așteptat (pentru filtrul din fereastra de alegere).</summary>
    public string ConfigFileName { get; init; }
    /// <summary>Unde se află de obicei fișierul (afișat când nu îl găsim).</summary>
    public string ConfigHint { get; init; }
    /// <summary>Executabilul care confirmă că un folder ales manual e chiar jocul (relativ la folder).</summary>
    public string[] ExeNames { get; init; } = Array.Empty<string>();
    /// <summary>Regex pe numele procesului, ca să știm dacă jocul e pornit.</summary>
    public string ProcessPattern { get; init; }
    /// <summary>Presetările pentru varianta asta sunt gata? (altfel: „în curând”)</summary>
    public bool PresetsReady { get; init; }

    private string _installDir; public string InstallDir { get => _installDir; set { Set(ref _installDir, value); Changed(); } }
    private bool _installManual; public bool InstallManual { get => _installManual; set { Set(ref _installManual, value); Changed(); } }
    private bool _installed; public bool Installed { get => _installed; set { Set(ref _installed, value); Changed(); } }
    private string _configPath; public string ConfigPath { get => _configPath; set { Set(ref _configPath, value); Changed(); } }
    private bool _configManual; public bool ConfigManual { get => _configManual; set { Set(ref _configManual, value); Changed(); } }
    private List<PreflightItem> _checks = new();
    public List<PreflightItem> Checks { get => _checks; set { Set(ref _checks, value); OnPropertyChanged(nameof(ChecksSummary)); OnPropertyChanged(nameof(ChecksLevel)); } }
    /// <summary>Un rând scurt pentru cardul strâns: „Totul e în regulă” sau „2 lucruri de rezolvat”.</summary>
    public string ChecksSummary
    {
        get
        {
            int bad = Checks.Count(c => c.Level == "bad"), warn = Checks.Count(c => c.Level == "warn");
            return Checks.Count == 0 ? "" : bad + warn == 0 ? Loc.T("gc.sum.ok") : Loc.F("gc.sum.issues", bad + warn);
        }
    }
    public string ChecksLevel => Checks.Any(c => c.Level == "bad") ? "bad" : Checks.Any(c => c.Level == "warn") ? "warn" : "ok";
    private bool _expanded; public bool Expanded { get => _expanded; set => Set(ref _expanded, value); }
    private AuditResult _audit; public AuditResult Audit { get => _audit; set { Set(ref _audit, value); OnPropertyChanged(nameof(HasAudit)); OnPropertyChanged(nameof(AuditSummary)); OnPropertyChanged(nameof(AuditLevel)); } }
    public bool HasAudit => Audit?.Supported == true;
    public string AuditSummary => Audit?.Summary ?? "";
    public string AuditLevel => Audit == null || Audit.Items.Count == 0 ? "ok" : Audit.Heavy > 0 ? "bad" : "warn";

    public bool HasConfig => !string.IsNullOrEmpty(ConfigPath);
    public bool HasInstall => !string.IsNullOrEmpty(InstallDir);
    public bool IsManual => ConfigManual || InstallManual;

    /// <summary>"ok" | "warn" | "bad" (pentru culoarea pastilei)</summary>
    public string Level => HasConfig ? "ok" : Installed ? "warn" : "bad";
    public string StatusText => HasConfig ? Loc.T(ConfigManual ? "gc.st.manual" : "gc.st.auto")
        : Installed ? Loc.T("gc.st.noconfig") : Loc.T("gc.st.notfound");
    public string ConfigText => HasConfig ? ConfigPath : Loc.F("gc.config.where", ConfigHint);
    public string InstallText => HasInstall ? InstallDir : Loc.T(Installed ? "gc.install.unknown" : "gc.install.none");
    public string PresetsText => Loc.T(PresetsReady ? "gc.presets.ready" : "gc.presets.soon");
    /// <summary>Presetările se aplică direct de aici (Enhanced, CS2, VALORANT); Legacy le are în pagina FiveM.</summary>
    public bool HasDirectPresets => GamePresetService.Supports(Id) && HasConfig;
    public bool HasLegacyPresets => PresetsReady && !GamePresetService.Supports(Id);
    public bool HasPresetBackup => GamePresetService.HasBackup(this);
    public void RefreshPresets() { OnPropertyChanged(nameof(HasDirectPresets)); OnPropertyChanged(nameof(HasPresetBackup)); }

    private void Changed()
    {
        foreach (var p in new[] { nameof(HasConfig), nameof(HasInstall), nameof(IsManual), nameof(Level), nameof(StatusText), nameof(ConfigText), nameof(InstallText), nameof(HasDirectPresets), nameof(HasPresetBackup) })
            OnPropertyChanged(p);
    }

    public void RefreshTexts() { Changed(); OnPropertyChanged(nameof(PresetsText)); OnPropertyChanged(nameof(AuditSummary)); }
}

/// <summary>Ce știe placa video: DLSS (RTX), Frame Generation DLSS (RTX 40/50), FSR (oricare), XeSS (Intel Arc).</summary>
public sealed class GpuCaps
{
    public string Name { get; init; }
    public bool Nvidia { get; init; }
    public bool Amd { get; init; }
    public bool Intel { get; init; }
    public bool Dlss { get; init; }
    public bool DlssFrameGen { get; init; }
    public bool Fsr { get; init; } = true;
    public bool Xess { get; init; }
    public bool Reflex => Nvidia;
    public bool AntiLag => Amd;
    /// <summary>Recomandarea de upscaling pentru jocurile care le au pe toate (ex. GTA V Enhanced).</summary>
    public string BestUpscaler => Dlss ? "DLSS" : Xess ? "XeSS" : "FSR";

    public static GpuCaps From(string name)
    {
        name ??= "";
        bool nv = Regex.IsMatch(name, "NVIDIA|GeForce|Quadro|RTX", RegexOptions.IgnoreCase);
        bool amd = Regex.IsMatch(name, @"AMD|Radeon", RegexOptions.IgnoreCase);
        bool arc = Regex.IsMatch(name, @"Intel.*Arc", RegexOptions.IgnoreCase);
        bool rtx = nv && Regex.IsMatch(name, @"\bRTX\b", RegexOptions.IgnoreCase);
        // RTX 4060 / 4090 / 5070 Ti / 4070 Laptop → seria = primele două cifre
        var m = Regex.Match(name, @"RTX\s*(\d{2})\d{2}", RegexOptions.IgnoreCase);
        int series = m.Success ? int.Parse(m.Groups[1].Value) : 0;
        bool ada = Regex.IsMatch(name, @"RTX\s*\d{4}\s*Ada|RTX\s*PRO", RegexOptions.IgnoreCase);
        return new GpuCaps
        {
            Name = string.IsNullOrWhiteSpace(name) ? null : name.Trim(),
            Nvidia = nv, Amd = amd, Intel = arc,
            Dlss = rtx,
            DlssFrameGen = rtx && (series >= 40 || ada),
            Xess = arc,
        };
    }
}

public static class GameConfigService
{
    // ---------------- placa video ----------------
    private static GpuCaps _gpu;

    /// <summary>Placa video principală (cea dedicată, dacă există).</summary>
    public static GpuCaps Gpu()
    {
        if (_gpu != null) return _gpu;
        string best = null;
        try
        {
            using var s = new ManagementObjectSearcher("SELECT Name FROM Win32_VideoController");
            foreach (ManagementObject o in s.Get())
            {
                using (o)
                {
                    string n = o["Name"]?.ToString();
                    if (string.IsNullOrWhiteSpace(n) || Regex.IsMatch(n, "Remote|Virtual|Basic Display|Meta", RegexOptions.IgnoreCase)) continue;
                    bool dedicated = Regex.IsMatch(n, @"NVIDIA|GeForce|Radeon RX|Radeon Pro|Arc", RegexOptions.IgnoreCase);
                    if (best == null || dedicated) best = n;
                }
            }
        }
        catch { }
        return _gpu = GpuCaps.From(best);
    }

    // ---------------- jocurile ----------------
    public static readonly string[] Ids = { "gta-legacy", "gta-enhanced", "fivem-legacy", "fivem-enhanced", "cs2", "valorant" };

    private static string Docs => Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments); // urmează și mutarea în OneDrive
    private static string Roaming => Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
    private static string Local => Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);

    public static GameTarget Create(string id) => id switch
    {
        "gta-legacy" => new GameTarget
        {
            Id = id, Name = "GTA V", Variant = "Legacy", Initial = "V", ConfigFileName = "settings.xml",
            ConfigHint = @"Documents\Rockstar Games\GTA V\settings.xml", ExeNames = new[] { "GTA5.exe" },
            ProcessPattern = @"^GTA5$", PresetsReady = true,
        },
        "gta-enhanced" => new GameTarget
        {
            Id = id, Name = "GTA V", Variant = "Enhanced", Initial = "V", ConfigFileName = "settings.xml",
            ConfigHint = @"Documents\Rockstar Games\GTAV Enhanced\settings.xml", ExeNames = new[] { "GTA5_Enhanced.exe" },
            ProcessPattern = @"^GTA5_Enhanced$", PresetsReady = true,
        },
        "fivem-legacy" => new GameTarget
        {
            Id = id, Name = "FiveM", Variant = "Legacy", Initial = "F", ConfigFileName = "gta5_settings.xml",
            ConfigHint = @"%APPDATA%\CitizenFX\gta5_settings.xml", ExeNames = new[] { "FiveM.exe" },
            ProcessPattern = GameLibraryService.FiveMGamePattern, PresetsReady = true,
        },
        "fivem-enhanced" => new GameTarget
        {
            Id = id, Name = "FiveM", Variant = "Enhanced", Initial = "F", ConfigFileName = "*.xml",
            ConfigHint = @"%APPDATA%\FiveM", ExeNames = new[] { "FiveM.exe" },
            ProcessPattern = @"^FiveM", PresetsReady = true,
        },
        "cs2" => new GameTarget
        {
            Id = id, Name = "Counter-Strike 2", Initial = "CS", ConfigFileName = "cs2_video.txt",
            ConfigHint = @"Steam\userdata\<ID>\730\local\cfg\cs2_video.txt", ExeNames = new[] { @"game\bin\win64\cs2.exe" },
            ProcessPattern = @"^cs2$", PresetsReady = true,
        },
        "valorant" => new GameTarget
        {
            Id = id, Name = "VALORANT", Initial = "VA", ConfigFileName = "GameUserSettings.ini",
            ConfigHint = @"%LOCALAPPDATA%\VALORANT\Saved\Config\<cont>\Windows\GameUserSettings.ini",
            ExeNames = new[] { @"live\VALORANT.exe", "VALORANT.exe" },
            ProcessPattern = @"^VALORANT(-Win64-Shipping)?$", PresetsReady = true,
        },
        _ => throw new ArgumentException(id),
    };

    public static List<GameTarget> All()
    {
        var l = Ids.Select(Create).ToList();
        foreach (var t in l) Detect(t);
        return l;
    }

    public static GameTarget Get(string id, bool checks = true) { var t = Create(id); Detect(t, checks); return t; }

    /// <summary>Caută din nou folderul și fișierul de setări. Alegerile manuale (dacă mai există pe disc) au prioritate.</summary>
    public static void Detect(GameTarget t, bool checks = true)
    {
        var s = Settings.Current;
        string manualDir = s.GameInstallPaths.TryGetValue(t.Id, out var d) && Directory.Exists(d) ? d : null;
        string manualCfg = s.GameConfigPaths.TryGetValue(t.Id, out var c) && File.Exists(c) ? c : null;

        string dir = manualDir;
        if (dir == null) { try { dir = FindInstall(t.Id); } catch { } }
        t.InstallManual = manualDir != null;
        t.InstallDir = dir;

        string cfg = manualCfg;
        if (cfg == null) { try { cfg = FindConfig(t.Id); } catch { } }
        t.ConfigManual = manualCfg != null;
        t.ConfigPath = cfg;

        // un fișier de setări existent înseamnă că jocul a rulat pe PC-ul ăsta, chiar dacă nu îi știm folderul
        t.Installed = dir != null || cfg != null || IsInstalledElsewhere(t.Id);
        if (checks) { t.Checks = Preflight(t); t.Audit = GameSettingsAudit.Audit(t); }
    }

    // ---------------- unde e instalat ----------------
    private static string FindInstall(string id)
    {
        var lib = GameLibraryService.All();
        string Steam(string app) => lib.FirstOrDefault(g => g.Id == "steam:" + app)?.InstallDir;
        IEnumerable<string> Epic(string name) => lib.Where(g => g.Source == "epic" && g.Name.Contains(name, StringComparison.OrdinalIgnoreCase)).Select(g => g.InstallDir);
        string Reg(string key) => Registry.GetValue(@"HKEY_LOCAL_MACHINE\SOFTWARE\WOW6432Node\Rockstar Games\" + key, "InstallFolder", null) as string;
        string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);

        switch (id)
        {
            case "gta-legacy":
                return FirstWith("GTA5.exe", Reg("Grand Theft Auto V"), Steam("271590"), FiveMIvPath(), Path.Combine(pf, @"Rockstar Games\Grand Theft Auto V"))
                    ?? FirstWith("GTA5.exe", Epic("Grand Theft Auto V").ToArray());
            case "gta-enhanced":
                return FirstWith("GTA5_Enhanced.exe", Reg("Grand Theft Auto V Enhanced"), Reg("GTAV Enhanced"), Steam("3240220"), FiveMEnhancedGamePath(),
                           Path.Combine(pf, @"Rockstar Games\Grand Theft Auto V Enhanced"), Reg("Grand Theft Auto V"), Steam("271590"))
                    ?? FirstWith("GTA5_Enhanced.exe", Epic("Grand Theft Auto V").ToArray());
            case "fivem-legacy":
                return File.Exists(Path.Combine(GameLibraryService.FiveMDir, "FiveM.exe")) ? GameLibraryService.FiveMDir : null;
            case "fivem-enhanced":
                return FiveMEnhancedDir();
            case "cs2":
                return FirstWith(@"game\bin\win64\cs2.exe", Steam("730"));
            case "valorant":
                return ValorantDir();
        }
        return null;
    }

    private static string FirstWith(string exe, params string[] dirs) =>
        dirs.Where(x => !string.IsNullOrWhiteSpace(x)).Select(x => x.Trim().Trim('"').TrimEnd('\\', '/'))
            .FirstOrDefault(x => File.Exists(Path.Combine(x, exe)));

    /// <summary>FiveM (Legacy) ține calea către GTA V în CitizenFX.ini → IVPath.</summary>
    private static string FiveMIvPath()
    {
        string ini = Path.Combine(GameLibraryService.FiveMDir, "FiveM.app", "CitizenFX.ini");
        if (!File.Exists(ini)) return null;
        var m = Regex.Match(File.ReadAllText(ini), @"^\s*IVPath\s*=\s*(.+?)\s*$", RegexOptions.Multiline | RegexOptions.IgnoreCase);
        return m.Success ? m.Groups[1].Value : null;
    }

    /// <summary>FiveM pentru Enhanced își ține datele în %APPDATA%\FiveM, iar calea jocului în config.toml → [gta5enhanced] gamepath.</summary>
    private static string FiveMEnhancedGamePath()
    {
        string toml = Path.Combine(Roaming, "FiveM", "config.toml");
        if (!File.Exists(toml)) return null;
        var m = Regex.Match(File.ReadAllText(toml), @"\[gta5enhanced\][^\[]*?gamepath\s*=\s*""([^""]+)""", RegexOptions.IgnoreCase | RegexOptions.Singleline);
        return m.Success ? m.Groups[1].Value.Replace('/', '\\') : null;
    }

    private static string FiveMEnhancedDir()
    {
        string data = Path.Combine(Roaming, "FiveM");
        if (File.Exists(Path.Combine(data, "config.toml"))) return data;
        // instalatorul Enhanced se înregistrează la „Aplicații instalate”
        foreach (var hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
        {
            using var un = hive.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall");
            if (un == null) continue;
            foreach (var name in un.GetSubKeyNames())
            {
                using var k = un.OpenSubKey(name);
                string dn = k?.GetValue("DisplayName") as string;
                if (dn == null || !dn.Contains("FiveM", StringComparison.OrdinalIgnoreCase) || !dn.Contains("Enhanced", StringComparison.OrdinalIgnoreCase)) continue;
                string loc = k.GetValue("InstallLocation") as string;
                if (!string.IsNullOrEmpty(loc) && Directory.Exists(loc)) return loc;
                if (Directory.Exists(data)) return data;
            }
        }
        return null;
    }

    private static string ValorantDir()
    {
        // Riot scrie calea în RiotClientInstalls.json / metadata; cea mai sigură e scurtătura de dezinstalare
        foreach (var hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
        {
            using var k = hive.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\Riot Game valorant.live");
            string loc = k?.GetValue("InstallLocation") as string;
            if (!string.IsNullOrEmpty(loc) && Directory.Exists(loc)) return loc.TrimEnd('\\');
        }
        foreach (var drive in DriveInfo.GetDrives().Where(x => x.DriveType == DriveType.Fixed && x.IsReady))
        {
            string p = Path.Combine(drive.RootDirectory.FullName, "Riot Games", "VALORANT");
            if (File.Exists(Path.Combine(p, "live", "VALORANT.exe"))) return p;
        }
        return null;
    }

    private static bool IsInstalledElsewhere(string id) => id switch
    {
        "valorant" => Directory.Exists(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), @"Riot Games\Metadata\valorant.live")),
        "cs2" => GameLibraryService.All().Any(g => g.Id == "steam:730"),
        _ => false,
    };

    // ---------------- unde își ține setările ----------------
    private static string FindConfig(string id)
    {
        switch (id)
        {
            case "gta-legacy":
                return Existing(Path.Combine(Docs, "Rockstar Games", "GTA V", "settings.xml"));
            case "gta-enhanced":
                return Existing(Path.Combine(Docs, "Rockstar Games", "GTAV Enhanced", "settings.xml"),
                                Path.Combine(Docs, "Rockstar Games", "GTA V Enhanced", "settings.xml"));
            case "fivem-legacy":
                return Existing(Path.Combine(Roaming, "CitizenFX", "gta5_settings.xml"),
                                Path.Combine(Local, "CitizenFX", "gta5_settings.xml"));
            case "fivem-enhanced":
                // locația exactă nu e documentată public: căutăm un XML de setări GTA în datele clientului Enhanced
                string root = Path.Combine(Roaming, "FiveM");
                if (!Directory.Exists(root)) return null;
                return Directory.EnumerateFiles(root, "*settings*.xml", new System.IO.EnumerationOptions { RecurseSubdirectories = true, MaxRecursionDepth = 3, IgnoreInaccessible = true })
                    .Where(f => !f.Contains(@"\cache", StringComparison.OrdinalIgnoreCase) && LooksLikeGtaSettings(f))
                    .OrderByDescending(File.GetLastWriteTimeUtc).FirstOrDefault();
            case "cs2":
                return Cs2Video();
            case "valorant":
                return ValorantSettings();
        }
        return null;
    }

    private static string Existing(params string[] paths) => paths.FirstOrDefault(File.Exists);

    /// <summary>cs2_video.txt al contului Steam folosit ultima dată (dacă sunt mai multe conturi pe PC).</summary>
    private static string Cs2Video()
    {
        string steam = (Registry.GetValue(@"HKEY_CURRENT_USER\Software\Valve\Steam", "SteamPath", null) as string)?.Replace('/', '\\');
        if (string.IsNullOrEmpty(steam)) return null;
        string ud = Path.Combine(steam, "userdata");
        if (!Directory.Exists(ud)) return null;
        var files = Directory.EnumerateDirectories(ud)
            .Select(u => Path.Combine(u, "730", "local", "cfg", "cs2_video.txt")).Where(File.Exists).ToList();
        if (files.Count == 0) return null;
        // loginusers.vdf: contul cu MostRecent "1" → SteamID64 − 76561197960265728 = numele folderului din userdata
        string login = Path.Combine(steam, "config", "loginusers.vdf");
        if (File.Exists(login))
        {
            foreach (Match m in Regex.Matches(File.ReadAllText(login), "\"(7656\\d{13})\"\\s*\\{([^}]*)\\}"))
            {
                if (!Regex.IsMatch(m.Groups[2].Value, "\"MostRecent\"\\s+\"1\"")) continue;
                string acc = (ulong.Parse(m.Groups[1].Value) - 76561197960265728UL).ToString();
                var f = files.FirstOrDefault(x => x.Contains(@"\userdata\" + acc + @"\", StringComparison.OrdinalIgnoreCase));
                if (f != null) return f;
            }
        }
        return files.OrderByDescending(File.GetLastWriteTimeUtc).First();
    }

    /// <summary>VALORANT ține un GameUserSettings.ini pentru fiecare cont; luăm contul folosit ultima dată.</summary>
    private static string ValorantSettings()
    {
        string cfg = Path.Combine(Local, "VALORANT", "Saved", "Config");
        if (!Directory.Exists(cfg)) return null;
        var files = Directory.EnumerateDirectories(cfg)
            .Where(d => !string.Equals(Path.GetFileName(d), "Windows", StringComparison.OrdinalIgnoreCase) && !string.Equals(Path.GetFileName(d), "CrashReportClient", StringComparison.OrdinalIgnoreCase))
            .Select(d => Path.Combine(d, "Windows", "GameUserSettings.ini")).Where(File.Exists).ToList();
        if (files.Count == 0) return null;
        string rlm = Path.Combine(cfg, "Windows", "RiotLocalMachine.ini");
        if (File.Exists(rlm))
        {
            var m = Regex.Match(File.ReadAllText(rlm), @"LastKnownUser\s*=\s*([0-9a-f\-]+)", RegexOptions.IgnoreCase);
            if (m.Success)
            {
                var f = files.FirstOrDefault(x => Path.GetFileName(Path.GetDirectoryName(Path.GetDirectoryName(x)) ?? "").StartsWith(m.Groups[1].Value, StringComparison.OrdinalIgnoreCase));
                if (f != null) return f;
            }
        }
        return files.OrderByDescending(File.GetLastWriteTimeUtc).First();
    }

    // ---------------- verificarea fișierelor alese manual ----------------
    private static bool LooksLikeGtaSettings(string f)
    {
        try { var r = XDocument.Load(f).Root; return r != null && r.Name.LocalName == "Settings" && r.Element("graphics") != null; }
        catch { return false; }
    }

    /// <summary>Fișierul ales e chiar fișierul de setări al jocului? Întoarce null dacă da, altfel motivul.</summary>
    public static string ValidateConfig(string id, string file)
    {
        if (!File.Exists(file)) return Loc.T("gc.err.missing");
        if (new FileInfo(file).Length > 4 * 1024 * 1024) return Loc.T("gc.err.wrong");
        string text;
        try { text = File.ReadAllText(file); } catch (Exception ex) { return ex.Message; }
        bool ok = id switch
        {
            "gta-legacy" or "gta-enhanced" or "fivem-legacy" or "fivem-enhanced" => LooksLikeGtaSettings(file),
            "cs2" => text.Contains("\"video.cfg\"", StringComparison.OrdinalIgnoreCase) || text.Contains("\"setting.", StringComparison.OrdinalIgnoreCase),
            "valorant" => text.Contains("[ScalabilityGroups]", StringComparison.OrdinalIgnoreCase) || text.Contains("ShooterGameUserSettings", StringComparison.OrdinalIgnoreCase),
            _ => false,
        };
        return ok ? null : Loc.T("gc.err.wrong");
    }

    /// <summary>Folderul ales conține executabilul jocului? Întoarce folderul corectat (ex. dacă a ales „live” sau „bin”) sau null.</summary>
    public static string ValidateInstall(GameTarget t, string dir)
    {
        // acceptăm și un subfolder: urcăm câteva niveluri până găsim executabilul
        for (var cur = new DirectoryInfo(dir); cur != null && dir.Length - cur.FullName.Length < 60; cur = cur.Parent)
            foreach (var exe in t.ExeNames)
                if (File.Exists(Path.Combine(cur.FullName, exe))) return cur.FullName;
        return null;
    }

    public static void SetManualConfig(string id, string file)
    {
        if (file == null) Settings.Current.GameConfigPaths.Remove(id); else Settings.Current.GameConfigPaths[id] = file;
        Settings.Save();
    }

    public static void SetManualInstall(string id, string dir)
    {
        if (dir == null) Settings.Current.GameInstallPaths.Remove(id); else Settings.Current.GameInstallPaths[id] = dir;
        Settings.Save();
    }

    // ---------------- verificările dinainte ----------------
    public static bool IsRunning(GameTarget t)
    {
        if (string.IsNullOrEmpty(t.ProcessPattern)) return false;
        return Process.GetProcesses().Any(p => { try { return Regex.IsMatch(p.ProcessName, t.ProcessPattern, RegexOptions.IgnoreCase); } finally { p.Dispose(); } });
    }

    private static bool SteamRunning() => Process.GetProcessesByName("steam").Length > 0;

    /// <summary>
    /// Tot ce verificăm înainte de a scrie în setările jocului: jocul găsit, fișierul găsit și valid, jocul închis,
    /// fișierul se poate scrie, backup-ul, plus avertismentele specifice (Steam Cloud la CS2, Vanguard la VALORANT).
    /// </summary>
    public static List<PreflightItem> Preflight(GameTarget t)
    {
        var l = new List<PreflightItem>();
        void Add(string lvl, string key, params object[] a) => l.Add(new PreflightItem { Level = lvl, Text = a.Length == 0 ? Loc.T(key) : Loc.F(key, a) });

        if (t.HasInstall) Add("ok", t.InstallManual ? "gc.c.install.manual" : "gc.c.install");
        else if (t.Installed) Add("warn", "gc.c.install.unknown");
        else Add("bad", "gc.c.install.none");

        if (!t.HasConfig) { Add(t.Installed ? "warn" : "bad", "gc.c.config.none"); return l; }
        string bad = ValidateConfig(t.Id, t.ConfigPath);
        if (bad != null) { Add("bad", "gc.c.config.bad"); return l; }
        Add("ok", "gc.c.config");

        if (IsRunning(t)) Add("bad", "gc.c.running");
        else Add("ok", "gc.c.closed");

        try
        {
            var fi = new FileInfo(t.ConfigPath);
            if (fi.IsReadOnly) Add("warn", "gc.c.readonly");
            else Add("ok", "gc.c.writable");
        }
        catch { Add("warn", "gc.c.readonly"); }

        Add("ok", File.Exists(t.ConfigPath + ".consta-backup") ? "gc.c.backup.has" : "gc.c.backup.new");

        if (t.Id == "cs2") Add(SteamRunning() ? "warn" : "ok", SteamRunning() ? "gc.c.steam.on" : "gc.c.steam.off");
        if (t.Id == "valorant") Add("warn", "gc.c.vanguard");
        if (t.Id == "gta-enhanced")
        {
            var g = Gpu();
            if (g.Name != null) Add("ok", "gc.c.upscaler", g.BestUpscaler);
        }
        return l;
    }

    /// <summary>Gata de aplicat presetări? (jocul închis, fișierul găsit și valid)</summary>
    public static bool Ready(GameTarget t) => t.Checks.All(c => c.Level != "bad");
}
