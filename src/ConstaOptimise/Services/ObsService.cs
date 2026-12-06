using System.Diagnostics;
using System.Text;
using System.Text.Json.Nodes;
using ConstaOptimise.Core;
using Microsoft.Win32;

namespace ConstaOptimise.Services;

/// <summary>Ce vrea utilizatorul în înregistrare.</summary>
public sealed class ObsOptions
{
    public string SceneName { get; init; } = "Screen Recorder";
    public bool Mic { get; init; } = true;
    public bool Game { get; init; } = true;
    public bool Discord { get; init; } = true;
    public bool System { get; init; }
    /// <summary>"auto" | "1080" | "720"</summary>
    public string Quality { get; init; } = "auto";
}

/// <summary>Setările calculate pentru PC-ul și internetul omului.</summary>
public sealed class ObsPlan
{
    public int BaseW, BaseH, OutW, OutH, Fps, Kbps;
    public string Encoder;      // id OBS „Simple”: nvenc / amd / qsv / x264
    public string EncoderName;  // pentru afișare
}

/// <summary>
/// Configurează OBS Studio pentru înregistrare FiveM direct pe YouTube (live Unlisted).
/// Creează un profil și o colecție de scene NOI („CONSTA Recorder”), fără să atingă ce are omul deja,
/// și le face active la următoarea pornire a OBS. Totul se poate anula.
/// </summary>
public static class ObsService
{
    public const string ProfileName = "CONSTA Recorder";
    public const string ProfileDir = "CONSTA_Recorder";
    public const string CollectionName = "CONSTA Recorder";
    public const string CollectionFile = "CONSTA_Recorder";

    public static string ConfigDir => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "obs-studio");
    private static string ProfilePath => Path.Combine(ConfigDir, "basic", "profiles", ProfileDir);
    private static string ScenePath => Path.Combine(ConfigDir, "basic", "scenes", CollectionFile + ".json");

    // ---------------- detectare ----------------

    public static string ExePath()
    {
        try
        {
            using var k = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64).OpenSubKey(@"SOFTWARE\OBS Studio");
            if (k?.GetValue("") is string dir)
            {
                var exe = Path.Combine(dir, "bin", "64bit", "obs64.exe");
                if (File.Exists(exe)) return exe;
            }
        }
        catch { }
        foreach (var root in new[] { Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86) })
        {
            var exe = Path.Combine(root, "obs-studio", "bin", "64bit", "obs64.exe");
            if (File.Exists(exe)) return exe;
        }
        return null;
    }

    public static Version InstalledVersion()
    {
        var exe = ExePath(); if (exe == null) return null;
        try { var v = FileVersionInfo.GetVersionInfo(exe); return new Version(v.FileMajorPart, v.FileMinorPart, v.FileBuildPart); } catch { return null; }
    }

    public static bool IsRunning => Process.GetProcessesByName("obs64").Length > 0;
    public static bool IsConfigured => File.Exists(ScenePath) && Directory.Exists(ProfilePath);

    /// <summary>Închide OBS frumos (ca și cum ai apăsa X), ca să-și salveze singur ce avea deschis.</summary>
    public static async Task<bool> CloseAsync()
    {
        foreach (var p in Process.GetProcessesByName("obs64")) { try { p.CloseMainWindow(); } catch { } }
        for (int i = 0; i < 40 && IsRunning; i++) await Task.Delay(250);
        return !IsRunning;
    }

    public static void Launch()
    {
        var exe = ExePath(); if (exe == null) return;
        // OBS trebuie pornit din folderul lui, altfel nu-și găsește fișierele
        Process.Start(new ProcessStartInfo(exe) { WorkingDirectory = Path.GetDirectoryName(exe), UseShellExecute = true });
    }

    // ---------------- calitate ----------------

    public static ObsPlan Plan(ObsOptions o, string gpuName, double? uploadMbps, int screenW, int screenH)
    {
        string g = (gpuName ?? "").ToUpperInvariant();
        var p = new ObsPlan { BaseW = Math.Max(1280, screenW), BaseH = Math.Max(720, screenH) };
        (p.Encoder, p.EncoderName) =
            g.Contains("NVIDIA") || g.Contains("GEFORCE") || g.Contains("RTX") || g.Contains("GTX") ? ("nvenc", "NVIDIA NVENC") :
            g.Contains("AMD") || g.Contains("RADEON") ? ("amd", "AMD AMF") :
            g.Contains("INTEL") || g.Contains("ARC") ? ("qsv", "Intel QuickSync") : ("x264", "x264 (procesor)");

        double up = uploadMbps is > 0 ? uploadMbps.Value : 10;               // fără test: presupunem o conexiune obișnuită
        int kbps = (int)Math.Round(Math.Min(12000, up * 1000 * 0.65) / 500) * 500; // 35% marjă, ca să nu se piardă bucăți
        kbps = Math.Max(2500, kbps);

        bool hw = p.Encoder != "x264";
        int target = o.Quality switch { "1080" => 1080, "720" => 720, _ => kbps >= 7500 && hw ? 1080 : 720 };
        p.Fps = o.Quality == "auto" && kbps < 3500 ? 30 : 60;
        if (o.Quality == "1080") kbps = Math.Max(kbps, 6000);

        // păstrăm forma ecranului (16:9, 16:10, ultrawide), cu laturi pare
        double ratio = (double)p.BaseW / p.BaseH;
        p.OutH = Math.Min(target, p.BaseH);
        p.OutW = (int)Math.Round(p.OutH * ratio / 2) * 2;
        p.Kbps = kbps;
        return p;
    }

    // ---------------- configurare ----------------

    /// <summary>Scrie profilul, colecția de scene și le face active. OBS trebuie să fie închis.</summary>
    public static void Configure(ObsOptions o, ObsPlan p)
    {
        if (IsRunning) throw new InvalidOperationException("OBS rulează");
        Directory.CreateDirectory(ProfilePath);
        Directory.CreateDirectory(Path.GetDirectoryName(ScenePath));
        Backup(ScenePath);
        Backup(Path.Combine(ProfilePath, "basic.ini"));

        File.WriteAllText(Path.Combine(ProfilePath, "basic.ini"), ProfileIni(p), new UTF8Encoding(false));
        // YouTube prin RTMPS: omul apasă „Connect Account” în OBS; cheia de stream nu o atingem noi
        var service = new JsonObject
        {
            ["type"] = "rtmp_common",
            ["settings"] = new JsonObject { ["service"] = "YouTube - RTMPS", ["server"] = "rtmps://a.rtmps.youtube.com:443/live2", ["protocol"] = "RTMPS", ["bwtest"] = false },
        };
        File.WriteAllText(Path.Combine(ProfilePath, "service.json"), service.ToJsonString(), new UTF8Encoding(false));
        File.WriteAllText(ScenePath, Collection(o, p).ToJsonString(new System.Text.Json.JsonSerializerOptions { WriteIndented = true }), new UTF8Encoding(false));

        MakeActive();
    }

    /// <summary>Pune înapoi profilul și scenele pe care le folosea omul și șterge ce am creat.</summary>
    public static void Undo()
    {
        if (IsRunning) throw new InvalidOperationException("OBS rulează");
        var s = Settings.Current;
        foreach (var ini in UserInis())
        {
            if (s.ObsPrevProfile != null) { IniSet(ini, "Basic", "Profile", s.ObsPrevProfile); IniSet(ini, "Basic", "ProfileDir", s.ObsPrevProfileDir); }
            if (s.ObsPrevCollection != null) { IniSet(ini, "Basic", "SceneCollection", s.ObsPrevCollection); IniSet(ini, "Basic", "SceneCollectionFile", s.ObsPrevCollectionFile); }
        }
        try { Directory.Delete(ProfilePath, true); } catch { }
        try { File.Delete(ScenePath); } catch { }
        s.ObsPrevProfile = s.ObsPrevProfileDir = s.ObsPrevCollection = s.ObsPrevCollectionFile = null;
        Settings.Save();
    }

    private static void MakeActive()
    {
        var s = Settings.Current;
        var inis = UserInis().ToList();
        if (inis.Count == 0) { Directory.CreateDirectory(ConfigDir); inis.Add(Path.Combine(ConfigDir, "user.ini")); }
        foreach (var ini in inis)
        {
            // ținem minte ce avea înainte, o singură dată (ca „Anulează” să-l ducă exact unde era)
            if (s.ObsPrevProfile == null)
            {
                var prof = IniGet(ini, "Basic", "Profile");
                if (prof != null && prof != ProfileName)
                {
                    s.ObsPrevProfile = prof; s.ObsPrevProfileDir = IniGet(ini, "Basic", "ProfileDir") ?? prof;
                    s.ObsPrevCollection = IniGet(ini, "Basic", "SceneCollection"); s.ObsPrevCollectionFile = IniGet(ini, "Basic", "SceneCollectionFile");
                }
            }
            IniSet(ini, "Basic", "Profile", ProfileName);
            IniSet(ini, "Basic", "ProfileDir", ProfileDir);
            IniSet(ini, "Basic", "SceneCollection", CollectionName);
            IniSet(ini, "Basic", "SceneCollectionFile", CollectionFile);
        }
        Settings.Save();
    }

    /// <summary>OBS 31+ ține alegerile în user.ini, versiunile vechi în global.ini. Le actualizăm pe cele care există.</summary>
    private static IEnumerable<string> UserInis() =>
        new[] { "user.ini", "global.ini" }.Select(f => Path.Combine(ConfigDir, f)).Where(File.Exists);

    private static void Backup(string file)
    {
        if (File.Exists(file)) try { File.Copy(file, file + ".bak", true); } catch { }
    }

    private static string ProfileIni(ObsPlan p)
    {
        string videos = Environment.GetFolderPath(Environment.SpecialFolder.MyVideos);
        var sb = new StringBuilder();
        sb.AppendLine("[General]").AppendLine("Name=" + ProfileName).AppendLine();
        sb.AppendLine("[Video]")
          .AppendLine($"BaseCX={p.BaseW}").AppendLine($"BaseCY={p.BaseH}")
          .AppendLine($"OutputCX={p.OutW}").AppendLine($"OutputCY={p.OutH}")
          .AppendLine("FPSType=0").AppendLine($"FPSCommon={p.Fps}")
          .AppendLine("ScaleType=lanczos").AppendLine("ColorFormat=NV12").AppendLine("ColorSpace=709").AppendLine("ColorRange=Partial").AppendLine();
        sb.AppendLine("[Output]").AppendLine("Mode=Simple").AppendLine();
        sb.AppendLine("[SimpleOutput]")
          .AppendLine($"VBitrate={p.Kbps}").AppendLine("ABitrate=160")
          .AppendLine($"StreamEncoder={p.Encoder}").AppendLine($"RecEncoder={p.Encoder}")
          .AppendLine("RecQuality=Stream").AppendLine("RecFormat2=mkv").AppendLine("FilePath=" + videos)
          .AppendLine("NVENCPreset2=p5").AppendLine("AMDPreset=quality").AppendLine("QSVPreset=balanced").AppendLine("Preset=veryfast")
          .AppendLine("UseAdvanced=false").AppendLine();
        sb.AppendLine("[Audio]").AppendLine("SampleRate=48000").AppendLine("ChannelSetup=Stereo");
        return sb.ToString();
    }

    // ---------------- colecția de scene ----------------

    private static JsonObject Collection(ObsOptions o, ObsPlan p)
    {
        var sources = new JsonArray();
        var items = new JsonArray();
        int id = 0;

        void Add(JsonObject src, bool onCanvas)
        {
            sources.Add(src);
            items.Add(new JsonObject
            {
                ["name"] = src["name"]!.GetValue<string>(),
                ["source_uuid"] = src["uuid"]!.GetValue<string>(),
                ["visible"] = true, ["locked"] = onCanvas, ["rot"] = 0.0,
                ["pos"] = Vec(0, 0), ["scale"] = Vec(1, 1),
                ["align"] = 5, ["bounds_type"] = onCanvas ? 2 : 0, ["bounds_align"] = 0, ["bounds"] = Vec(onCanvas ? p.BaseW : 0, onCanvas ? p.BaseH : 0),
                ["crop_left"] = 0, ["crop_top"] = 0, ["crop_right"] = 0, ["crop_bottom"] = 0,
                ["id"] = ++id, ["group_item_backup"] = false,
                ["scale_filter"] = "disable", ["blend_method"] = "default", ["blend_type"] = "normal",
                ["show_transition"] = new JsonObject { ["duration"] = 0 }, ["hide_transition"] = new JsonObject { ["duration"] = 0 },
                ["private_settings"] = new JsonObject(),
            });
        }

        // jocul: fereastra GTA V / FiveM are clasa „grcWindow”, indiferent de build sau numele serverului
        Add(Source("game_capture", "Game Capture", new JsonObject
        {
            ["capture_mode"] = "window",
            ["window"] = "Grand Theft Auto V:grcWindow:GTA5.exe",
            ["priority"] = 0,
            ["capture_cursor"] = false, ["allow_transparency"] = false, ["anti_cheat_hook"] = true, ["capture_audio"] = false,
        }, audio: false), true);

        // mixerul audio: fiecare canal separat, cu mut/pornit după alegerea omului
        Add(Source("wasapi_input_capture", "MIC", new JsonObject { ["device_id"] = "default" }, muted: !o.Mic, filters: MicFilters()), false);
        Add(Source("wasapi_process_output_capture", "AUDIO — JOC", new JsonObject { ["window"] = "Grand Theft Auto V:grcWindow:GTA5.exe", ["priority"] = 0 }, muted: !o.Game), false);
        Add(Source("wasapi_process_output_capture", "AUDIO — DISCORD", new JsonObject { ["window"] = ":Chrome_WidgetWin_1:Discord.exe", ["priority"] = 2 }, muted: !o.Discord), false);
        Add(Source("wasapi_output_capture", "AUDIO — SISTEM", new JsonObject { ["device_id"] = "default" }, muted: !o.System), false);

        string scene = string.IsNullOrWhiteSpace(o.SceneName) ? "Screen Recorder" : o.SceneName.Trim();
        var sceneSrc = Source("scene", scene, new JsonObject { ["id_counter"] = id, ["custom_size"] = false, ["items"] = items }, audio: false);
        sceneSrc["mixers"] = 0;
        sources.Insert(0, sceneSrc);

        return new JsonObject
        {
            ["name"] = CollectionName,
            ["current_scene"] = scene, ["current_program_scene"] = scene,
            ["scene_order"] = new JsonArray(new JsonObject { ["name"] = scene }),
            ["sources"] = sources,
            ["groups"] = new JsonArray(), ["quick_transitions"] = new JsonArray(), ["saved_projectors"] = new JsonArray(),
            ["transitions"] = new JsonArray(), ["current_transition"] = "Fade", ["transition_duration"] = 300,
            ["preview_locked"] = false, ["scaling_enabled"] = false, ["scaling_level"] = 0, ["scaling_off_x"] = 0.0, ["scaling_off_y"] = 0.0,
            ["modules"] = new JsonObject(),
        };
    }

    private static JsonArray MicFilters() => new(
        Filter("noise_suppress_filter_v2", "Reducere zgomot", new JsonObject { ["method"] = "rnnoise" }),
        Filter("noise_gate_filter", "Noise gate", new JsonObject { ["open_threshold"] = -26.0, ["close_threshold"] = -32.0, ["attack_time"] = 25, ["hold_time"] = 200, ["release_time"] = 150 }),
        Filter("compressor_filter", "Compresor", new JsonObject { ["ratio"] = 4.0, ["threshold"] = -18.0, ["attack_time"] = 6, ["release_time"] = 60, ["output_gain"] = 3.0 }),
        Filter("limiter_filter", "Limiter", new JsonObject { ["threshold"] = -3.0, ["release_time"] = 60 }));

    private static JsonObject Filter(string kind, string name, JsonObject settings) => new()
    {
        ["id"] = kind, ["versioned_id"] = kind, ["name"] = name, ["uuid"] = Guid.NewGuid().ToString(),
        ["enabled"] = true, ["settings"] = settings, ["mixers"] = 0, ["flags"] = 0, ["volume"] = 1.0, ["muted"] = false,
    };

    private static JsonObject Source(string kind, string name, JsonObject settings, bool muted = false, bool audio = true, JsonArray filters = null)
    {
        var s = new JsonObject
        {
            ["id"] = kind, ["versioned_id"] = kind, ["name"] = name, ["uuid"] = Guid.NewGuid().ToString(),
            ["settings"] = settings, ["enabled"] = true,
            ["mixers"] = audio ? 255 : 0, ["sync"] = 0, ["flags"] = 0, ["volume"] = 1.0, ["balance"] = 0.5,
            ["muted"] = muted, ["push-to-talk"] = false, ["push-to-mute"] = false,
            ["monitoring_type"] = 0, ["deinterlace_mode"] = 0, ["deinterlace_field_order"] = 0,
            ["hotkeys"] = new JsonObject(), ["private_settings"] = new JsonObject(),
        };
        if (filters != null) s["filters"] = filters;
        return s;
    }

    private static JsonObject Vec(double x, double y) => new() { ["x"] = x, ["y"] = y };

    // ---------------- INI (păstrează restul fișierului neatins) ----------------

    private static string IniGet(string file, string section, string key)
    {
        string cur = null;
        foreach (var raw in File.ReadAllLines(file))
        {
            var l = raw.Trim();
            if (l.StartsWith('[') && l.EndsWith(']')) { cur = l[1..^1]; continue; }
            if (cur == section && l.StartsWith(key + "=")) return l[(key.Length + 1)..];
        }
        return null;
    }

    private static void IniSet(string file, string section, string key, string value)
    {
        var lines = File.Exists(file) ? File.ReadAllLines(file).ToList() : new List<string>();
        int secStart = -1, secEnd = lines.Count;
        for (int i = 0; i < lines.Count; i++)
        {
            var l = lines[i].Trim();
            if (l.StartsWith('[') && l.EndsWith(']'))
            {
                if (secStart >= 0) { secEnd = i; break; }
                if (l[1..^1] == section) secStart = i;
            }
        }
        if (secStart < 0)
        {
            if (lines.Count > 0 && lines[^1].Trim().Length > 0) lines.Add("");
            lines.Add($"[{section}]"); lines.Add($"{key}={value}");
        }
        else
        {
            int found = -1;
            for (int i = secStart + 1; i < secEnd; i++) if (lines[i].TrimStart().StartsWith(key + "=")) { found = i; break; }
            if (found >= 0) lines[found] = $"{key}={value}";
            else
            {
                int at = secEnd; while (at > secStart + 1 && lines[at - 1].Trim().Length == 0) at--;
                lines.Insert(at, $"{key}={value}");
            }
        }
        File.WriteAllLines(file, lines, new UTF8Encoding(false));
    }
}
