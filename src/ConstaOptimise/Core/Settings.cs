using System.Text.Json;

namespace ConstaOptimise.Core;

/// <summary>Setările aplicației (%LocalAppData%\CONSTA-Optimise\settings.json).</summary>
public sealed class Settings
{
    public string Language { get; set; }
    public string Accent { get; set; } = "#0A84FF";
    public string UltimatePlanGuid { get; set; }
    public string LastWindowsBuild { get; set; }
    public DateTime LastBuildChange { get; set; }
    public string AutoProfile { get; set; }
    public bool AutoRestorePoint { get; set; } = true;
    public bool DashboardCustom { get; set; }
    public List<string> DashboardWidgets { get; set; }
    public Dictionary<string, DateTime> MaintenanceDone { get; set; } = new();
    public bool TrayHintShown { get; set; }
    public bool AutoUpdate { get; set; } = true;
    public string SeasonalServer { get; set; }
    public string DiscordName { get; set; }
    // OBS – înregistrare pe YouTube
    public string ObsPrevProfile { get; set; }
    public string ObsPrevProfileDir { get; set; }
    public string ObsPrevCollection { get; set; }
    public string ObsPrevCollectionFile { get; set; }
    public DateTime? ObsYtVerifiedAt { get; set; }
    public string ObsSceneName { get; set; } = "Screen Recorder";
    public bool ObsMic { get; set; } = true;
    public bool ObsGame { get; set; } = true;
    public bool ObsDiscord { get; set; } = true;
    public bool ObsSystem { get; set; }
    public string ObsQuality { get; set; } = "auto";
    public double? LastUploadMbps { get; set; }
    public bool SeasonalOff { get; set; }
    public bool OnboardingDone { get; set; }

    // ---- Game Mode / jocuri ----
    public bool GameModeAuto { get; set; } = true;
    public bool SessionReports { get; set; } = true;
    public bool OverlayEnabled { get; set; }
    /// <summary>"tl" | "tr" | "bl" | "br"</summary>
    public string OverlayCorner { get; set; } = "tl";
    public bool AlertsEnabled { get; set; } = true;
    public List<Services.CustomGame> CustomGames { get; set; } = new();
    public Dictionary<string, Services.GameProfile> GameProfiles { get; set; } = new();
    public string FiveMServer { get; set; }

    private static Settings _current;
    private static string FilePath => Path.Combine(AppConfig.DataDir, "settings.json");

    public static Settings Current => _current ??= Load();

    private static Settings Load()
    {
        try { return JsonSerializer.Deserialize<Settings>(File.ReadAllText(FilePath)) ?? new Settings(); }
        catch { return new Settings(); }
    }

    public static void Save()
    {
        try { File.WriteAllText(FilePath, JsonSerializer.Serialize(Current, new JsonSerializerOptions { WriteIndented = true })); } catch { }
    }
}
