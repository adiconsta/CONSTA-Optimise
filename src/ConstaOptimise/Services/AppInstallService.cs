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
        new() { Id = "Valve.Steam", Name = "Steam", Category = "launch", Recommended = true },
        new() { Id = "EpicGames.EpicGamesLauncher", Name = "Epic Games Launcher", Category = "launch", Recommended = true },
        new() { Id = "ElectronicArts.EADesktop", Name = "EA app", Category = "launch" },
        new() { Id = "Ubisoft.Connect", Name = "Ubisoft Connect", Category = "launch" },
        new() { Id = "Blizzard.BattleNet", Name = "Battle.net", Category = "launch" },
        new() { Id = "GOG.Galaxy", Name = "GOG Galaxy", Category = "launch" },
        // comunicare și stream
        new() { Id = "Discord.Discord", Name = "Discord", Category = "social", Recommended = true },
        new() { Id = "OBSProject.OBSStudio", Name = "OBS Studio", Category = "social" },
        new() { Id = "Streamlabs.Streamlabs", Name = "Streamlabs Desktop", Category = "social" },
        new() { Id = "TeamSpeakSystems.TeamSpeakClient", Name = "TeamSpeak", Category = "social" },
        new() { Id = "Spotify.Spotify", Name = "Spotify", Category = "social" },
        // unelte hardware
        new() { Id = "Guru3D.Afterburner", Name = "MSI Afterburner", Category = "tools" },
        new() { Id = "Guru3D.RTSS", Name = "RivaTuner Statistics Server", Category = "tools" },
        new() { Id = "CPUID.CPU-Z", Name = "CPU-Z", Category = "tools" },
        new() { Id = "TechPowerUp.GPU-Z", Name = "GPU-Z", Category = "tools" },
        new() { Id = "CPUID.HWMonitor", Name = "HWMonitor", Category = "tools" },
        new() { Id = "7zip.7zip", Name = "7-Zip", Category = "tools", Recommended = true },
        // periferice
        new() { Id = "Logitech.GHUB", Name = "Logitech G HUB", Category = "periph" },
        new() { Id = "RazerInc.RazerInstaller", Name = "Razer Synapse", Category = "periph" },
        new() { Id = "SteelSeries.GG", Name = "SteelSeries GG", Category = "periph" },
        new() { Id = "Corsair.iCUE.5", Name = "Corsair iCUE", Category = "periph" },
        // browsere
        new() { Id = "Google.Chrome", Name = "Google Chrome", Category = "browser" },
        new() { Id = "Mozilla.Firefox", Name = "Firefox", Category = "browser" },
        new() { Id = "Brave.Brave", Name = "Brave", Category = "browser" },
        new() { Id = "Opera.OperaGX", Name = "Opera GX", Category = "browser" },
        // runtime-uri de care au nevoie jocurile
        new() { Id = "Microsoft.VCRedist.2015+.x64", Name = "Visual C++ 2015-2022 (x64)", Category = "runtime", Recommended = true },
        new() { Id = "Microsoft.DirectX", Name = "DirectX End-User Runtime", Category = "runtime", Recommended = true },
        new() { Id = "Microsoft.DotNet.DesktopRuntime.8", Name = ".NET Desktop Runtime 8", Category = "runtime" },
        new() { Id = "VideoLAN.VLC", Name = "VLC", Category = "runtime" },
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

    /// <summary>Marchează aplicațiile deja instalate (din exportul WinGet).</summary>
    public static void DetectInstalled(IEnumerable<GameApp> apps)
    {
        string file = Path.Combine(Path.GetTempPath(), "consta-winget-export.json");
        try
        {
            Run($"export -o \"{file}\" --accept-source-agreements --disable-interactivity", 90000);
            if (!File.Exists(file)) return;
            using var doc = JsonDocument.Parse(File.ReadAllText(file));
            var ids = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var src in doc.RootElement.GetProperty("Sources").EnumerateArray())
                foreach (var pkg in src.GetProperty("Packages").EnumerateArray())
                    ids.Add(pkg.GetProperty("PackageIdentifier").GetString());
            foreach (var a in apps) a.Installed = ids.Contains(a.Id);
        }
        catch { }
        finally { try { File.Delete(file); } catch { } }
    }

    public static bool Install(GameApp a)
    {
        var (code, output) = Run($"install --id {a.Id} -e --silent --accept-package-agreements --accept-source-agreements --disable-interactivity", 30 * 60 * 1000);
        // 0 = OK; -1978335189 (0x8A15002B) = deja instalat / nicio actualizare
        return code == 0 || code == -1978335189 || output.Contains("already installed", StringComparison.OrdinalIgnoreCase);
    }
}
