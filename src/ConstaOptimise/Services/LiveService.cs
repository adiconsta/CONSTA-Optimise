using System.Text.Json.Nodes;

namespace ConstaOptimise.Services;

/// <summary>Ce a ales omul pentru live.</summary>
public sealed class LiveOptions
{
    public string Platform { get; init; } = "kick";   // kick | youtube
    public string Channel { get; init; } = "";
    public string Game { get; init; } = "";
    public string Theme { get; init; } = "neon";
    public HashSet<string> Scenes { get; init; } = new() { "starting", "game", "chatting", "brb", "ending" };
    public DeviceItem Mic { get; init; }
    public DeviceItem Output { get; init; }
    public DeviceItem Camera { get; init; }
    public bool MicOn { get; init; } = true;
    public bool GameAudio { get; init; } = true;
    public bool Discord { get; init; } = true;
    public bool Music { get; init; } = true;
    public bool SystemAudio { get; init; }
    public string Quality { get; init; } = "auto";
    public bool Extras { get; init; } = true;
    /// <summary>Textele scrise de om (doar cele completate); restul rămân implicite.</summary>
    public Dictionary<string, string> Texts { get; init; } = new();
    public int CountdownMin { get; init; } = 5;
    public int FollowMin { get; init; } = 4;
}

/// <summary>O temă de scene: fundal, accent și culoarea textului.</summary>
public sealed record LiveTheme(string Id, string Bg, string Accent, string Accent2, string Text);

/// <summary>Scurtătură de taste din OBS (afișată în aplicație și scrisă în OBS).</summary>
public sealed record LiveHotkey(string Keys, string What);

/// <summary>
/// Construiește în OBS un set complet pentru live: profilul „CONSTA Live” (calitate după platformă, PC și internet)
/// și colecția de scene „CONSTA Live” (scenele alese, în tema aleasă, cu perifericele alese și scurtături de taste).
/// Merge pentru orice joc: captura jocului e pe ecranul întreg, iar FiveM / GTA V sunt recunoscute direct.
/// </summary>
public static class LiveService
{
    public static readonly LiveTheme[] Themes =
    {
        new("neon", "#0B0620", "#FF2BD6", "#00E5FF", "#FFFFFF"),
        new("consta", "#05070F", "#0A84FF", "#5E5CE6", "#FFFFFF"),
        new("gaming", "#070D0A", "#00FF88", "#B6FF00", "#FFFFFF"),
        new("fire", "#120606", "#FF3B30", "#FF9F0A", "#FFFFFF"),
        new("pastel", "#241B35", "#FFB3D9", "#B5E8FF", "#FFFFFF"),
        new("minimal", "#101010", "#FFFFFF", "#8E8E93", "#FFFFFF"),
    };

    /// <summary>Scenele disponibile, în ordinea din OBS, cu tasta fiecăreia (Ctrl + F1…F6).</summary>
    public static readonly string[] AllScenes = { "starting", "game", "chatting", "desktop", "brb", "ending" };

    public static List<LiveHotkey> Hotkeys(LiveOptions o)
    {
        var l = new List<LiveHotkey>();
        int f = 1;
        foreach (var s in AllScenes.Where(o.Scenes.Contains)) l.Add(new($"Ctrl + F{f++}", Core.Loc.F("live.hk.scene", SceneName(s))));
        l.Add(new("Ctrl + F9", Core.Loc.T("live.hk.mic")));
        l.Add(new("Ctrl + F10", Core.Loc.T("live.hk.discord")));
        l.Add(new("Ctrl + F11", Core.Loc.T("live.hk.stream")));
        l.Add(new("Ctrl + F12", Core.Loc.T("live.hk.record")));
        return l;
    }

    public static string SceneName(string id) => Core.Loc.T("live.scene." + id);

    public static int MaxKbps(string platform) => platform == "kick" ? 8000 : 9000;

    public static void Configure(LiveOptions o, ObsPlan p)
    {
        var col = Build(o, p);
        ObsService.Write(ObsTarget.Live, p, ObsService.Service(o.Platform), col, ProfileHotkeys());
    }

    // ---------------- construcția colecției ----------------

    private static JsonObject Build(LiveOptions o, ObsPlan p)
    {
        var th = Themes.FirstOrDefault(t => t.Id == o.Theme) ?? Themes[0];
        int W = p.BaseW, H = p.BaseH;
        var sources = new JsonArray();
        JsonObject Add(JsonObject s) { sources.Add(s); return s; }

        // surse comune, folosite în mai multe scene (aceeași sursă, nu copii)
        var bg = Add(ObsService.Source("color_source_v3", "Fundal", new JsonObject { ["color"] = Abgr(th.Bg), ["width"] = W, ["height"] = H }, audio: false));
        var game = Add(ObsService.Source("game_capture", "Game Capture", new JsonObject
        {
            // FiveM și GTA V au fereastra de clasă „grcWindow”; pentru alte jocuri, OBS prinde jocul din prim-plan
            ["capture_mode"] = IsGta(o.Game) ? "window" : "any_fullscreen",
            ["window"] = "Grand Theft Auto V:grcWindow:GTA5.exe", ["priority"] = 0,
            ["capture_cursor"] = false, ["allow_transparency"] = false, ["anti_cheat_hook"] = true, ["capture_audio"] = false,
        }, audio: false));
        JsonObject cam = null;
        if (!string.IsNullOrEmpty(o.Camera?.ObsId))
            cam = Add(ObsService.Source("dshow_input", "Webcam", new JsonObject { ["video_device_id"] = o.Camera.ObsId, ["active"] = true, ["res_type"] = 0, ["deactivate_when_not_showing"] = false }, audio: false));
        JsonObject desk = o.Scenes.Contains("desktop") ? Add(ObsService.Source("monitor_capture", "Ecran", new JsonObject { ["monitor"] = 0, ["capture_cursor"] = true }, audio: false)) : null;

        // audio: fiecare pe canalul lui, cu tastă de mut pentru microfon și Discord
        var mic = Add(ObsService.Source("wasapi_input_capture", "MIC", new JsonObject { ["device_id"] = o.Mic?.ObsId ?? "default" }, muted: !o.MicOn, filters: ObsService.MicFilters()));
        mic["hotkeys"] = new JsonObject { ["libobs.mute"] = Key("F9"), ["libobs.unmute"] = Key("F9") };
        var aGame = Add(ObsService.Source("wasapi_process_output_capture", "AUDIO — JOC", GameAudio(o.Game), muted: !o.GameAudio));
        var aDisc = Add(ObsService.Source("wasapi_process_output_capture", "AUDIO — DISCORD", new JsonObject { ["window"] = ":Chrome_WidgetWin_1:Discord.exe", ["priority"] = 2 }, muted: !o.Discord));
        aDisc["hotkeys"] = new JsonObject { ["libobs.mute"] = Key("F10"), ["libobs.unmute"] = Key("F10") };
        var aMusic = Add(ObsService.Source("wasapi_process_output_capture", "AUDIO — MUZICĂ", new JsonObject { ["window"] = ":Chrome_WidgetWin_0:Spotify.exe", ["priority"] = 2 }, muted: !o.Music));
        var aSys = Add(ObsService.Source("wasapi_output_capture", "AUDIO — TOT PC-UL", new JsonObject { ["device_id"] = o.Output?.ObsId ?? "default" }, muted: !o.SystemAudio));
        var audio = new[] { mic, aGame, aDisc, aMusic, aSys };

        // camera: mică în dreapta jos peste joc / desktop, mare în centru la Just chatting
        double cw = W * 0.22, chh = cw * 9 / 16;
        var camSmall = (x: W - cw - W * 0.02, y: H - chh - H * 0.03, w: cw, h: chh);
        var camBig = (x: W * 0.2, y: H * 0.12, w: W * 0.6, h: W * 0.6 * 9 / 16);
        JsonObject Ov(string scene, string layer, (double x, double y, double w, double h)? c) =>
            Add(Overlay(o, th, scene, layer, cam != null ? c : null, W, H));

        var order = new JsonArray();
        var sceneSources = new List<JsonObject>();
        int f = 1;
        foreach (var id in AllScenes.Where(o.Scenes.Contains))
        {
            var items = new Items();
            switch (id)
            {
                case "game":
                case "desktop":
                    // jocul (sau ecranul), camera, apoi overlay-ul transparent cu rama camerei și elementele animate
                    items.Fill(id == "game" ? game : desk, W, H);
                    if (cam != null) items.Box(cam, camSmall.x, camSmall.y, camSmall.w, camSmall.h);
                    items.Fill(Ov(id, "fg", camSmall), W, H);
                    break;
                case "chatting":
                    // fundal animat, camera mare în centru, apoi rama animată deasupra
                    items.Fill(bg, W, H);
                    items.Fill(Ov(id, "bg", camBig), W, H);
                    if (cam != null) items.Box(cam, camBig.x, camBig.y, camBig.w, camBig.h);
                    items.Fill(Ov(id, "fg", camBig), W, H);
                    break;
                default: // începem curând, pauză, final: overlay animat pe tot ecranul (culoarea de fundal rămâne ca rezervă)
                    items.Fill(bg, W, H);
                    items.Fill(Ov(id, "bg", null), W, H);
                    break;
            }
            foreach (var a in audio) items.Audio(a);

            string name = SceneName(id);
            var sc = ObsService.Source("scene", name, new JsonObject { ["id_counter"] = items.Count, ["custom_size"] = false, ["items"] = items.Array }, audio: false);
            sc["mixers"] = 0;
            sc["hotkeys"] = new JsonObject { ["OBSBasic.SelectScene"] = Key("F" + f++) };
            sceneSources.Add(sc);
            order.Add(new JsonObject { ["name"] = name });
        }
        for (int i = sceneSources.Count - 1; i >= 0; i--) sources.Insert(0, sceneSources[i]);

        string first = sceneSources.Count > 0 ? sceneSources[0]["name"]!.GetValue<string>() : "Scene";
        return new JsonObject
        {
            ["name"] = ObsTarget.Live.Collection,
            ["current_scene"] = first, ["current_program_scene"] = first,
            ["scene_order"] = order, ["sources"] = sources,
            ["groups"] = new JsonArray(), ["quick_transitions"] = new JsonArray(), ["saved_projectors"] = new JsonArray(),
            ["transitions"] = new JsonArray(), ["current_transition"] = "Fade", ["transition_duration"] = 400,
            ["preview_locked"] = false, ["scaling_enabled"] = false, ["scaling_level"] = 0, ["scaling_off_x"] = 0.0, ["scaling_off_y"] = 0.0,
            ["modules"] = new JsonObject(),
        };
    }

    /// <summary>Tastele de pornire/oprire live și înregistrare de rezervă (în profil). Aceeași tastă = pornește / oprește.</summary>
    private static string ProfileHotkeys()
    {
        static string K(string k) => "{\"bindings\":[{\"control\":true,\"key\":\"OBS_KEY_" + k + "\"}]}";
        return "[Hotkeys]\nOBSBasic.StartStreaming=" + K("F11") + "\nOBSBasic.StopStreaming=" + K("F11") +
               "\nOBSBasic.StartRecording=" + K("F12") + "\nOBSBasic.StopRecording=" + K("F12") + "\n";
    }

    private static JsonArray Key(string k) => new(new JsonObject { ["control"] = true, ["key"] = "OBS_KEY_" + k });

    private static bool IsGta(string game) => string.IsNullOrWhiteSpace(game) || game.Contains("GTA", StringComparison.OrdinalIgnoreCase)
        || game.Contains("Grand Theft", StringComparison.OrdinalIgnoreCase) || game.Contains("FiveM", StringComparison.OrdinalIgnoreCase);

    private static JsonObject GameAudio(string game) => IsGta(game)
        ? new JsonObject { ["window"] = "Grand Theft Auto V:grcWindow:GTA5.exe", ["priority"] = 0 }
        : new JsonObject { ["window"] = "", ["priority"] = 2 }; // alt joc: omul alege fereastra o dată, din OBS

    private static string _tpl;
    private static string Template()
    {
        if (_tpl != null) return _tpl;
        using var st = typeof(LiveService).Assembly.GetManifestResourceStream("overlay.html")!;
        using var rd = new StreamReader(st);
        return _tpl = rd.ReadToEnd();
    }

    /// <summary>Scrie overlay-ul animat (HTML) pentru o scenă și îl întoarce ca Browser Source pentru OBS.</summary>
    private static JsonObject Overlay(LiveOptions o, LiveTheme th, string scene, string layer, (double x, double y, double w, double h)? cam, int W, int H)
    {
        string dir = Path.Combine(Core.AppConfig.DataDir, "overlays");
        Directory.CreateDirectory(dir);
        string T(string k) => Core.Loc.T(k);
        var t = new JsonObject
        {
            ["live"] = T("live.ov.live"), ["playing"] = T("live.ov.playing"), ["now"] = T("live.ov.now"),
            ["title"] = Core.Strings.Has("live.title." + scene) ? T("live.title." + scene) : "",
            ["eyebrow"] = Core.Strings.Has("live.ov." + scene + ".eye") ? T("live.ov." + scene + ".eye") : "",
            ["sub"] = Core.Strings.Has("live.ov." + scene + ".sub") ? T("live.ov." + scene + ".sub") : "",
            ["cardLabel"] = Core.Strings.Has("live.ov." + scene + ".card") ? T("live.ov." + scene + ".card") : "",
            ["followTitle"] = T("live.ov.follow.title"), ["followText"] = T("live.ov.follow.text"),
        };
        // textele omului au prioritate: „starting.title”, „brb.sub”, „follow.title” etc.
        foreach (var (k, v) in o.Texts)
        {
            if (string.IsNullOrWhiteSpace(v)) continue;
            var parts = k.Split('.');
            if (parts.Length != 2) continue;
            if (parts[0] == "follow") t[parts[1] == "title" ? "followTitle" : "followText"] = v.Trim();
            else if (parts[0] == scene) t[parts[1] switch { "eye" => "eyebrow", "card" => "cardLabel", var x => x }] = v.Trim();
        }
        var cfg = new JsonObject
        {
            ["scene"] = scene, ["layer"] = layer,
            ["theme"] = new JsonObject { ["bg"] = th.Bg, ["accent"] = th.Accent, ["accent2"] = th.Accent2, ["text"] = th.Text },
            ["channel"] = (o.Channel ?? "").Trim(), ["game"] = (o.Game ?? "").Trim(), ["platform"] = o.Platform,
            ["t"] = t, ["extras"] = o.Extras, ["countdown"] = Math.Clamp(o.CountdownMin, 1, 60) * 60, ["followEvery"] = Math.Clamp(o.FollowMin, 1, 60) * 60,
        };
        if (cam is { } c)
        {
            double k = 1920.0 / W; // overlay-ul lucrează pe 1920×1080 și se scalează singur
            cfg["cam"] = new JsonObject { ["x"] = Math.Round(c.x * k), ["y"] = Math.Round(c.y * k), ["w"] = Math.Round(c.w * k), ["h"] = Math.Round(c.h * k) };
        }
        string file = Path.Combine(dir, $"{scene}-{layer}.html");
        File.WriteAllText(file, Template().Replace("/*__CFG__*/", "window.CFG=" + cfg.ToJsonString() + ";"), new System.Text.UTF8Encoding(false));
        string name = layer == "fg" ? $"Overlay {Core.Loc.T("live.scene." + scene)}" : $"Fundal animat {Core.Loc.T("live.scene." + scene)}";
        return ObsService.Source("browser_source", name, new JsonObject
        {
            ["is_local_file"] = true, ["local_file"] = file.Replace('\\', '/'),
            ["width"] = W, ["height"] = H, ["fps_custom"] = true, ["fps"] = 30, ["reroute_audio"] = false,
            // fundalurile repornesc când intri pe scenă (numărătoarea inversă începe de la capăt)
            ["restart_when_active"] = layer == "bg", ["shutdown"] = layer == "bg",
            ["css"] = "body { background-color: rgba(0, 0, 0, 0); margin: 0px auto; overflow: hidden; }",
        }, audio: false);
    }

    private static JsonObject Text(string name, string text, int size, string hex, bool bold) =>
        ObsService.Source("text_gdiplus_v2", name, new JsonObject
        {
            ["text"] = text, ["color"] = Abgr(hex), ["align"] = "center", ["valign"] = "center",
            ["font"] = new JsonObject { ["face"] = "Segoe UI", ["size"] = size, ["style"] = bold ? "Bold" : "Regular", ["flags"] = bold ? 1 : 0 },
            ["outline"] = false, ["extents"] = false, ["antialiasing"] = true,
        }, audio: false);

    /// <summary>OBS ține culorile ca 0xAABBGGRR.</summary>
    private static long Abgr(string hex)
    {
        hex = hex.TrimStart('#');
        int r = Convert.ToInt32(hex[..2], 16), g = Convert.ToInt32(hex[2..4], 16), b = Convert.ToInt32(hex[4..6], 16);
        return 0xFF000000L | ((long)b << 16) | ((long)g << 8) | (long)r;
    }

    /// <summary>Elementele unei scene: poziție, aliniere și încadrare.</summary>
    private sealed class Items
    {
        public JsonArray Array { get; } = new();
        public int Count { get; private set; }

        private void Push(JsonObject src, double x, double y, int align, int boundsType, double bw, double bh, bool locked = true) =>
            Array.Add(new JsonObject
            {
                ["name"] = src["name"]!.GetValue<string>(), ["source_uuid"] = src["uuid"]!.GetValue<string>(),
                ["visible"] = true, ["locked"] = locked, ["rot"] = 0.0,
                ["pos"] = ObsService.Vec(x, y), ["scale"] = ObsService.Vec(1, 1),
                ["align"] = align, ["bounds_type"] = boundsType, ["bounds_align"] = 0, ["bounds"] = ObsService.Vec(bw, bh),
                ["crop_left"] = 0, ["crop_top"] = 0, ["crop_right"] = 0, ["crop_bottom"] = 0,
                ["id"] = ++Count, ["group_item_backup"] = false,
                ["scale_filter"] = "disable", ["blend_method"] = "default", ["blend_type"] = "normal",
                ["show_transition"] = new JsonObject { ["duration"] = 0 }, ["hide_transition"] = new JsonObject { ["duration"] = 0 },
                ["private_settings"] = new JsonObject(),
            });

        public void Fill(JsonObject s, int w, int h) => Push(s, 0, 0, 5, 2, w, h);              // tot ecranul, păstrând proporțiile
        public void Box(JsonObject s, double x, double y, double w, double h) => Push(s, x, y, 5, 2, w, h, locked: false);
        public void Center(JsonObject s, double x, double y) => Push(s, x, y, 0, 0, 0, 0);    // centrat în punct
        public void At(JsonObject s, double x, double y) => Push(s, x, y, 5, 0, 0, 0);
        public void Audio(JsonObject s) => Push(s, 0, 0, 5, 0, 0, 0);
    }
}
