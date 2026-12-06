using System.Diagnostics;
using System.Text.Json;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

public sealed class GameApp : ObservableObject
{
    public string Id { get; init; }
    public string Name { get; init; }
    public string Category { get; init; }
    public string Initial => Name.Substring(0, 1);
    public bool Recommended { get; init; }
    /// <summary>Începuturi de nume din „Aplicații instalate” (separate prin |).</summary>
    public string Names { get; init; }
    /// <summary>Fișiere care dovedesc instalarea (cu %variabile%), sau „appx:Familie” pentru Microsoft Store.</summary>
    public string[] Paths { get; init; } = Array.Empty<string>();

    private bool _installed; public bool Installed { get => _installed; set { Set(ref _installed, value); OnPropertyChanged(nameof(StateText)); } }
    private bool _checked; public bool IsChecked { get => _checked; set => Set(ref _checked, value); }
    /// <summary>"" | "queued" | "installing" | "done" | "failed"</summary>
    private string _state = ""; public string State { get => _state; set { Set(ref _state, value); OnPropertyChanged(nameof(StateText)); OnPropertyChanged(nameof(Busy)); } }
    public bool Busy => State == "installing";
    public string StateText => State switch
    {
        "queued" => Loc.T("apps2.queued"),
        "installing" => Loc.T("apps2.installing"),
        "done" => Loc.T("apps2.done"),
        "failed" => Loc.T("apps2.failed"),
        _ => Installed ? Loc.T("apps2.installed") : "",
    };
}

/// <summary>Instalare în masă a aplicațiilor pentru gameri prin WinGet (managerul oficial de pachete din Windows).</summary>
public static class AppInstallService
{
    public static List<GameApp> Catalog() => new()
    {
        // launchere
        new() { Id = "Valve.Steam", Name = "Steam", Category = "launch", Recommended = true, Names = "Steam", Paths = new[] { @"%ProgramFiles(x86)%\Steam\steam.exe" }, },
        new() { Id = "EpicGames.EpicGamesLauncher", Name = "Epic Games Launcher", Category = "launch", Recommended = true, Names = "Epic Games Launcher", },
        new() { Id = "ElectronicArts.EADesktop", Name = "EA app", Category = "launch", Names = "EA app|EA Desktop", },
        new() { Id = "Ubisoft.Connect", Name = "Ubisoft Connect", Category = "launch", Names = "Ubisoft Connect|Uplay", },
        new() { Id = "Blizzard.BattleNet", Name = "Battle.net", Category = "launch", Names = "Battle.net", },
        new() { Id = "GOG.Galaxy", Name = "GOG Galaxy", Category = "launch", Names = "GOG GALAXY", },
        // comunicare și stream
        new() { Id = "Discord.Discord", Name = "Discord", Category = "social", Recommended = true, Names = "Discord", Paths = new[] { @"%LocalAppData%\Discord\Update.exe" }, },
        new() { Id = "OBSProject.OBSStudio", Name = "OBS Studio", Category = "social", Names = "OBS Studio", },
        new() { Id = "Streamlabs.Streamlabs", Name = "Streamlabs Desktop", Category = "social", Names = "Streamlabs", },
        new() { Id = "TeamSpeakSystems.TeamSpeakClient", Name = "TeamSpeak", Category = "social", Names = "TeamSpeak", },
        new() { Id = "Spotify.Spotify", Name = "Spotify", Category = "social", Names = "Spotify", Paths = new[] { @"%AppData%\Spotify\Spotify.exe", @"appx:SpotifyAB.SpotifyMusic" }, },
        // unelte hardware
        new() { Id = "Guru3D.Afterburner", Name = "MSI Afterburner", Category = "tools", Names = "MSI Afterburner", },
        new() { Id = "Guru3D.RTSS", Name = "RivaTuner Statistics Server", Category = "tools", Names = "RivaTuner Statistics Server", },
        new() { Id = "CPUID.CPU-Z", Name = "CPU-Z", Category = "tools", Names = "CPUID CPU-Z", },
        new() { Id = "TechPowerUp.GPU-Z", Name = "GPU-Z", Category = "tools", Names = "GPU-Z|TechPowerUp GPU-Z", },
        new() { Id = "CPUID.HWMonitor", Name = "HWMonitor", Category = "tools", Names = "CPUID HWMonitor", },
        new() { Id = "7zip.7zip", Name = "7-Zip", Category = "tools", Recommended = true, Names = "7-Zip", },
        // periferice
        new() { Id = "Logitech.GHUB", Name = "Logitech G HUB", Category = "periph", Names = "Logitech G HUB", },
        new() { Id = "RazerInc.RazerInstaller", Name = "Razer Synapse", Category = "periph", Names = "Razer Synapse|Razer Central", },
        new() { Id = "SteelSeries.GG", Name = "SteelSeries GG", Category = "periph", Names = "SteelSeries GG", },
        new() { Id = "Corsair.iCUE.5", Name = "Corsair iCUE", Category = "periph", Names = "iCUE|Corsair iCUE", },
        // browsere
        new() { Id = "Google.Chrome", Name = "Google Chrome", Category = "browser", Names = "Google Chrome", Paths = new[] { @"%ProgramFiles%\Google\Chrome\Application\chrome.exe", @"%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe", @"%LocalAppData%\Google\Chrome\Application\chrome.exe" }, },
        new() { Id = "Mozilla.Firefox", Name = "Firefox", Category = "browser", Names = "Mozilla Firefox", },
        new() { Id = "Brave.Brave", Name = "Brave", Category = "browser", Names = "Brave", },
        new() { Id = "Opera.OperaGX", Name = "Opera GX", Category = "browser", Names = "Opera GX", },
        // runtime-uri de care au nevoie jocurile
        new() { Id = "Microsoft.VCRedist.2015+.x64", Name = "Visual C++ 2015-2022 (x64)", Category = "runtime", Recommended = true, Names = "Microsoft Visual C++ 2015-2022 Redistributable (x64)|Microsoft Visual C++ 2015-2019 Redistributable (x64)|Microsoft Visual C++ 2022 X64|Microsoft Visual C++ v14 Redistributable (x64)", },
        new() { Id = "Microsoft.DirectX", Name = "DirectX End-User Runtime", Category = "runtime", Recommended = true, Paths = new[] { @"%WinDir%\System32\d3dx9_43.dll" }, },
        new() { Id = "Microsoft.DotNet.DesktopRuntime.8", Name = ".NET Desktop Runtime 8", Category = "runtime", Names = "Microsoft Windows Desktop Runtime - 8.", },
        new() { Id = "VideoLAN.VLC", Name = "VLC", Category = "runtime", Names = "VLC media player", },
    };

    public static string WingetPath
    {
        get
        {
            string p = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Microsoft\WindowsApps\winget.exe");
            return File.Exists(p) ? p : "winget";
        }
    }

    public static bool WingetAvailable()
    {
        try
        {
            var (code, _) = Run("--version", 15000);
            return code == 0;
        }
        catch { return false; }
    }

    private static (int code, string output) Run(string args, int timeout)
    {
        var psi = new ProcessStartInfo(WingetPath, args) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true };
        using var p = Process.Start(psi);
        var outTask = p.StandardOutput.ReadToEndAsync();
        _ = p.StandardError.ReadToEndAsync();
        if (!p.WaitForExit(timeout)) { try { p.Kill(true); } catch { } return (-1, ""); }
        return (p.ExitCode, outTask.Result);
    }

    /// <summary>
    /// Marchează aplicațiile deja instalate. WinGet nu vede multe instalări per-utilizator (Discord, Spotify, Chrome
    /// din contul tău), așa că verificăm și lista „Aplicații instalate” din Windows (HKLM + HKCU, 32/64 biți),
    /// fișierele cunoscute și pachetele din Microsoft Store.
    /// </summary>
    public static void DetectInstalled(IEnumerable<GameApp> apps, bool useWinget = true)
    {
        var names = InstalledDisplayNames();
        var ids = useWinget ? WingetIds() : new HashSet<string>();
        foreach (var a in apps)
        {
            bool hit = ids.Contains(a.Id)
                || (!string.IsNullOrEmpty(a.Names) && a.Names.Split('|').Any(n => names.Any(d => d.StartsWith(n, StringComparison.OrdinalIgnoreCase))))
                || a.Paths.Any(PathExists);
            System.Windows.Application.Current?.Dispatcher.InvokeAsync(() => a.Installed = hit);
        }
    }

    private static bool PathExists(string p)
    {
        try
        {
            if (p.StartsWith("appx:")) return Directory.EnumerateDirectories(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Packages"), p[5..] + "_*").Any();
            return File.Exists(Environment.ExpandEnvironmentVariables(p));
        }
        catch { return false; }
    }

    private static List<string> InstalledDisplayNames()
    {
        var list = new List<string>();
        const string key = @"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall";
        foreach (var hive in new[] { Microsoft.Win32.RegistryHive.LocalMachine, Microsoft.Win32.RegistryHive.CurrentUser })
            foreach (var view in new[] { Microsoft.Win32.RegistryView.Registry64, Microsoft.Win32.RegistryView.Registry32 })
            {
                try
                {
                    using var root = Microsoft.Win32.RegistryKey.OpenBaseKey(hive, view);
                    using var k = root.OpenSubKey(key);
                    if (k == null) continue;
                    foreach (var sub in k.GetSubKeyNames())
                    {
                        try { using var sk = k.OpenSubKey(sub); if (sk?.GetValue("DisplayName") is string n && n.Length > 0) list.Add(n.Trim()); } catch { }
                    }
                }
                catch { }
            }
        return list;
    }

    private static HashSet<string> WingetIds()
    {
        var ids = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        string file = Path.Combine(Path.GetTempPath(), "consta-winget-export.json");
        try
        {
            Run($"export -o \"{file}\" --accept-source-agreements --disable-interactivity", 90000);
            if (!File.Exists(file)) return ids;
            using var doc = JsonDocument.Parse(File.ReadAllText(file));
            foreach (var src in doc.RootElement.GetProperty("Sources").EnumerateArray())
                foreach (var pkg in src.GetProperty("Packages").EnumerateArray())
                    ids.Add(pkg.GetProperty("PackageIdentifier").GetString());
        }
        catch { }
        finally { try { File.Delete(file); } catch { } }
        return ids;
    }

    public static bool Install(GameApp a)
    {
        var (code, output) = Run($"install --id {a.Id} -e --silent --accept-package-agreements --accept-source-agreements --disable-interactivity", 30 * 60 * 1000);
        // 0 = OK; -1978335189 (0x8A15002B) = deja instalat / nicio actualizare
        return code == 0 || code == -1978335189 || output.Contains("already installed", StringComparison.OrdinalIgnoreCase);
    }
}
