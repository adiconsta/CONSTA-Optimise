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
    /// <summary>Profilul și scenele de dinainte, pe set CONSTA (Recorder / Live): [profil, dir, colecție, fișier].</summary>
    public Dictionary<string, string[]> ObsPrev { get; set; } = new();
    public DateTime? ObsYtVerifiedAt { get; set; }
    /// <summary>Noutățile unui update mare, arătate o singură dată după instalare.</summary>
    public string PendingNotesVersion { get; set; }
    public string PendingNotes { get; set; }
    public string ObsSceneName { get; set; } = "Screen Recorder";
    public bool ObsMic { get; set; } = true;
    public bool ObsGame { get; set; } = true;
    public bool ObsDiscord { get; set; } = true;
    public bool ObsSystem { get; set; }
    public string ObsQuality { get; set; } = "auto";
    public double? LastUploadMbps { get; set; }
    // Livestream
    public string LivePlatform { get; set; } = "kick";
    public string LiveChannel { get; set; }
    public string LiveTheme { get; set; } = "neon";
    public string LiveGame { get; set; } = "Grand Theft Auto V";
    public bool LiveMic { get; set; } = true;
    public bool LiveGameAudio { get; set; } = true;
    public bool LiveDiscord { get; set; } = true;
    public bool LiveMusic { get; set; } = true;
    /// <summary>Elementele animate din overlay: insigna LIVE cu timpul, cardul „Dă follow”, eticheta care se schimbă.</summary>
    public bool LiveExtras { get; set; } = true;
    /// <summary>Textele personalizate din overlay (cheie → text). Un câmp gol înseamnă textul implicit.</summary>
    public bool LiveCustomTexts { get; set; }
    public Dictionary<string, string> LiveTexts { get; set; } = new();
    public int LiveCountdownMin { get; set; } = 5;
    public int LiveFollowMin { get; set; } = 4;
    public bool LiveSystem { get; set; }
    public string LiveQuality { get; set; } = "auto";
    public string LiveMicId { get; set; }
    public string LiveOutputId { get; set; }
    public string LiveCamId { get; set; }
    public List<string> LiveScenes { get; set; } = new() { "starting", "game", "chatting", "brb", "ending" };
    public bool SeasonalOff { get; set; }
    public bool OnboardingDone { get; set; }
    /// <summary>Am propus deja testul „înainte” la prima intrare?</summary>
    public bool FirstBenchAsked { get; set; }
    /// <summary>Testul cu repornire în desfășurare: „înainte” făcut, optimizările aplicate, se așteaptă restartul.</summary>
    public RestartTestState RestartTest { get; set; }
    /// <summary>„Max Frame Rate” NVIDIA de dinainte de plafonul pus de aplicație (ca să-l putem pune la loc).</summary>
    public uint? FpsCapPrev { get; set; }
    public bool FpsCapSaved { get; set; }
    /// <summary>Mod avansat: arată în meniu și „Întreținere” (BIOS, stabilitate, profiluri, unelte, istoric).</summary>
    public bool AdvancedMode { get; set; }
    /// <summary>Nivelul testului complet: "auto" (după placa video), "1080p", "1440p" sau "4k".</summary>
    public string BenchPreset { get; set; } = "auto";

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
    /// <summary>Fișierele de setări alese manual (id joc → cale), când nu le găsim automat.</summary>
    public Dictionary<string, string> GameConfigPaths { get; set; } = new();
    /// <summary>Folderele jocurilor alese manual (id joc → folder).</summary>
    public Dictionary<string, string> GameInstallPaths { get; set; } = new();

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

public sealed class RestartTestState
{
    public DateTime Started { get; set; }
    public string Preset { get; set; }
    public List<string> Applied { get; set; } = new();
    /// <summary>Starea de dinainte a fiecărei optimizări aplicate (ca s-o putem pune la loc).</summary>
    public Dictionary<string, bool> Saved { get; set; } = new();
}
