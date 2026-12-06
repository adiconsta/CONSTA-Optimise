using System.Collections.ObjectModel;
using System.Windows.Media;
using ConstaOptimise.Core;
using ConstaOptimise.Services;
using ConstaOptimise.Views;

namespace ConstaOptimise.ViewModels;

public sealed class LiveThemeVM : ObservableObject
{
    public LiveTheme T { get; init; }
    public string Name => Loc.T("live.theme." + T.Id);
    public Brush Swatch => new LinearGradientBrush((Color)ColorConverter.ConvertFromString(T.Accent), (Color)ColorConverter.ConvertFromString(T.Accent2), 0);
    public Brush Back => new SolidColorBrush((Color)ColorConverter.ConvertFromString(T.Bg));
    private bool _sel; public bool IsSelected { get => _sel; set => Set(ref _sel, value); }
}

public sealed class LiveSceneVM : ObservableObject
{
    public string Id { get; init; }
    public string Name => LiveService.SceneName(Id);
    public string Desc => Loc.T("live.scene." + Id + ".d");
    private bool _on; public bool IsChecked { get => _on; set { if (Set(ref _on, value)) Changed?.Invoke(); } }
    public event Action Changed;
}

public sealed class LiveCheckVM
{
    public string Title { get; init; }
    public string Detail { get; init; }
    public string State { get; init; } // ok | warn | bad
    public string Icon => State == "ok" ? "" : State == "warn" ? "" : "";
    public Brush Color => new SolidColorBrush(State == "ok" ? System.Windows.Media.Color.FromRgb(0x30, 0xD1, 0x58) : State == "warn" ? System.Windows.Media.Color.FromRgb(0xFF, 0xB3, 0x40) : System.Windows.Media.Color.FromRgb(0xFF, 0x45, 0x3A));
}

/// <summary>
/// Pagina „Livestream”: omul alege platforma, scenele, tema, perifericele și sunetul,
/// iar aplicația construiește totul în OBS (profil + scene + scurtături), cu verificare înainte de live.
/// </summary>
public sealed class LiveViewModel : ObservableObject, IPageActivated
{
    public ObservableCollection<LiveThemeVM> Themes { get; } = new();
    public ObservableCollection<LiveSceneVM> Scenes { get; } = new();
    public ObservableCollection<DeviceItem> Mics { get; } = new();
    public ObservableCollection<DeviceItem> Outputs { get; } = new();
    public ObservableCollection<DeviceItem> Cameras { get; } = new();
    public ObservableCollection<LiveCheckVM> Checks { get; } = new();
    public ObservableCollection<LiveHotkey> Hotkeys { get; } = new();

    public LiveViewModel()
    {
        foreach (var t in LiveService.Themes) Themes.Add(new LiveThemeVM { T = t, IsSelected = t.Id == Settings.Current.LiveTheme });
        foreach (var id in LiveService.AllScenes)
        {
            var vm = new LiveSceneVM { Id = id, IsChecked = Settings.Current.LiveScenes.Contains(id) };
            vm.Changed += () => { Settings.Current.LiveScenes = Scenes.Where(x => x.IsChecked).Select(x => x.Id).ToList(); Settings.Save(); RefreshHotkeys(); };
            Scenes.Add(vm);
        }
        ThemeCommand = new RelayCommand(p => { if (p is LiveThemeVM t) { foreach (var x in Themes) x.IsSelected = x == t; Settings.Current.LiveTheme = t.T.Id; Settings.Save(); } });
        PlatformCommand = new RelayCommand(p => Platform = (string)p);
        InstallObsCommand = new AsyncRelayCommand(InstallObsAsync, () => !Busy);
        MeasureCommand = new AsyncRelayCommand(MeasureAsync, () => !Busy);
        CheckCommand = new AsyncRelayCommand(RunChecksAsync, () => !Busy);
        ConfigureCommand = new AsyncRelayCommand(ConfigureAsync, () => !Busy && ObsInstalled && Scenes.Any(s => s.IsChecked));
        UndoCommand = new AsyncRelayCommand(UndoAsync, () => !Busy);
        CloseObsCommand = new AsyncRelayCommand(async () => { Busy = true; await ObsService.CloseAsync(); Busy = false; Refresh(); });
        OpenObsCommand = new RelayCommand(() => { ObsService.Launch(); _ = LaterAsync(); });
        RefreshDevicesCommand = new RelayCommand(LoadDevices);
        OpenPlatformCommand = new RelayCommand(() => AppConfig.OpenUrl(IsKick ? "https://kick.com/dashboard/settings/stream" : "https://www.youtube.com/live_dashboard"));
    }

    public RelayCommand ThemeCommand { get; }
    public RelayCommand PlatformCommand { get; }
    public AsyncRelayCommand InstallObsCommand { get; }
    public AsyncRelayCommand MeasureCommand { get; }
    public AsyncRelayCommand CheckCommand { get; }
    public AsyncRelayCommand ConfigureCommand { get; }
    public AsyncRelayCommand UndoCommand { get; }
    public AsyncRelayCommand CloseObsCommand { get; }
    public RelayCommand OpenObsCommand { get; }
    public RelayCommand RefreshDevicesCommand { get; }
    public RelayCommand OpenPlatformCommand { get; }

    public void OnActivated() { LoadDevices(); Refresh(); _ = RunChecksAsync(); }

    // ---------------- stare ----------------
    private bool _busy; public bool Busy { get => _busy; set { Set(ref _busy, value); System.Windows.Input.CommandManager.InvalidateRequerySuggested(); } }
    private string _status; public string Status { get => _status; set => Set(ref _status, value); }
    private bool _installed; public bool ObsInstalled { get => _installed; set => Set(ref _installed, value); }
    private bool _running; public bool ObsRunning { get => _running; set => Set(ref _running, value); }
    private bool _configured; public bool Configured { get => _configured; set => Set(ref _configured, value); }
    private string _obsText; public string ObsText { get => _obsText; set => Set(ref _obsText, value); }
    private string _plan; public string PlanText { get => _plan; set => Set(ref _plan, value); }
    private string _upload; public string UploadText { get => _upload; set => Set(ref _upload, value); }

    // ---------------- alegeri ----------------
    public string Platform
    {
        get => Settings.Current.LivePlatform;
        set { Settings.Current.LivePlatform = value; Settings.Save(); OnPropertyChanged(); OnPropertyChanged(nameof(IsKick)); OnPropertyChanged(nameof(IsYouTube)); _ = UpdatePlanAsync(); }
    }
    public bool IsKick { get => Platform == "kick"; set { if (value) Platform = "kick"; } }
    public bool IsYouTube { get => Platform == "youtube"; set { if (value) Platform = "youtube"; } }

    public string Channel { get => Settings.Current.LiveChannel ?? Settings.Current.DiscordName ?? ""; set { Settings.Current.LiveChannel = value; Settings.Save(); OnPropertyChanged(); } }
    public string Game { get => Settings.Current.LiveGame; set { Settings.Current.LiveGame = value; Settings.Save(); OnPropertyChanged(); } }

    private DeviceItem _mic; public DeviceItem SelectedMic { get => _mic; set { if (Set(ref _mic, value) && value != null) { Settings.Current.LiveMicId = value.ObsId; Settings.Save(); } } }
    private DeviceItem _out; public DeviceItem SelectedOutput { get => _out; set { if (Set(ref _out, value) && value != null) { Settings.Current.LiveOutputId = value.ObsId; Settings.Save(); } } }
    private DeviceItem _cam; public DeviceItem SelectedCamera { get => _cam; set { if (Set(ref _cam, value) && value != null) { Settings.Current.LiveCamId = value.ObsId; Settings.Save(); } } }

    public bool MicOn { get => Settings.Current.LiveMic; set { Settings.Current.LiveMic = value; Settings.Save(); OnPropertyChanged(); } }
    public bool GameAudio { get => Settings.Current.LiveGameAudio; set { Settings.Current.LiveGameAudio = value; Settings.Save(); OnPropertyChanged(); OnPropertyChanged(nameof(SystemWarn)); } }
    public bool Discord { get => Settings.Current.LiveDiscord; set { Settings.Current.LiveDiscord = value; Settings.Save(); OnPropertyChanged(); OnPropertyChanged(nameof(SystemWarn)); } }
    /// <summary>Deschide pe site previzualizarea animată, cu tema, platforma și numele canalului alese aici.</summary>
    public RelayCommand PreviewCommand => _preview ??= new RelayCommand(() =>
    {
        var o = Options;
        string q = $"theme={Uri.EscapeDataString(o.Theme)}&scene=starting&platform={o.Platform}&channel={Uri.EscapeDataString(o.Channel ?? "")}&lang={(Loc.I.IsEnglish ? "en" : "ro")}";
        AppConfig.OpenUrl(AppConfig.ApiBase + "/overlay-uri?" + q);
    });
    private RelayCommand _preview;

    // ---------- textele personalizate ----------
    public bool CustomTexts { get => Settings.Current.LiveCustomTexts; set { Settings.Current.LiveCustomTexts = value; Settings.Save(); OnPropertyChanged(); } }
    public List<LiveTextField> TextFields { get; } = new()
    {
        new("starting.title", "live.tx.starting.title", "live.title.starting"), new("starting.sub", "live.tx.starting.sub", "live.ov.starting.sub"),
        new("brb.title", "live.tx.brb.title", "live.title.brb"), new("brb.sub", "live.tx.brb.sub", "live.ov.brb.sub"),
        new("ending.title", "live.tx.ending.title", "live.title.ending"), new("ending.sub", "live.tx.ending.sub", "live.ov.ending.sub"),
        new("chatting.title", "live.tx.chatting.title", "live.title.chatting"), new("chatting.sub", "live.tx.chatting.sub", "live.ov.chatting.sub"),
        new("follow.title", "live.tx.follow.title", "live.ov.follow.title"), new("follow.text", "live.tx.follow.text", "live.ov.follow.text"),
    };
    public string CountdownMin { get => Settings.Current.LiveCountdownMin.ToString(); set { if (int.TryParse(value, out var n)) { Settings.Current.LiveCountdownMin = Math.Clamp(n, 1, 60); Settings.Save(); } OnPropertyChanged(); } }
    public string FollowMin { get => Settings.Current.LiveFollowMin.ToString(); set { if (int.TryParse(value, out var n)) { Settings.Current.LiveFollowMin = Math.Clamp(n, 1, 60); Settings.Save(); } OnPropertyChanged(); } }

    public bool Extras { get => Settings.Current.LiveExtras; set { Settings.Current.LiveExtras = value; Settings.Save(); OnPropertyChanged(); } }
    public bool Music { get => Settings.Current.LiveMusic; set { Settings.Current.LiveMusic = value; Settings.Save(); OnPropertyChanged(); OnPropertyChanged(nameof(SystemWarn)); } }
    public bool SystemAudio { get => Settings.Current.LiveSystem; set { Settings.Current.LiveSystem = value; Settings.Save(); OnPropertyChanged(); OnPropertyChanged(nameof(SystemWarn)); } }
    public bool SystemWarn => SystemAudio && (GameAudio || Discord || Music);

    public string Quality
    {
        get => Settings.Current.LiveQuality;
        set { Settings.Current.LiveQuality = value; Settings.Save(); OnPropertyChanged(nameof(IsAuto)); OnPropertyChanged(nameof(Is1080)); OnPropertyChanged(nameof(Is720)); _ = UpdatePlanAsync(); }
    }
    public bool IsAuto { get => Quality == "auto"; set { if (value) Quality = "auto"; } }
    public bool Is1080 { get => Quality == "1080"; set { if (value) Quality = "1080"; } }
    public bool Is720 { get => Quality == "720"; set { if (value) Quality = "720"; } }

    private LiveOptions Options => new()
    {
        Platform = Platform, Channel = Channel, Game = Game,
        Theme = Themes.FirstOrDefault(t => t.IsSelected)?.T.Id ?? "neon",
        Scenes = Scenes.Where(s => s.IsChecked).Select(s => s.Id).ToHashSet(),
        Mic = SelectedMic, Output = SelectedOutput, Camera = SelectedCamera,
        MicOn = MicOn, GameAudio = GameAudio, Discord = Discord, Music = Music, SystemAudio = SystemAudio, Quality = Quality, Extras = Extras,
        Texts = CustomTexts ? new Dictionary<string, string>(Settings.Current.LiveTexts) : new(),
        CountdownMin = CustomTexts ? Settings.Current.LiveCountdownMin : 5, FollowMin = CustomTexts ? Settings.Current.LiveFollowMin : 4,
    };

    // ---------------- logică ----------------
    private void LoadDevices()
    {
        void Fill(ObservableCollection<DeviceItem> col, List<DeviceItem> items) { col.Clear(); foreach (var d in items) col.Add(d); }
        Fill(Mics, DeviceService.Microphones());
        Fill(Outputs, DeviceService.Outputs());
        Fill(Cameras, DeviceService.Cameras());
        SelectedMic = Mics.FirstOrDefault(d => d.ObsId == Settings.Current.LiveMicId) ?? Mics.FirstOrDefault();
        SelectedOutput = Outputs.FirstOrDefault(d => d.ObsId == Settings.Current.LiveOutputId) ?? Outputs.FirstOrDefault();
        SelectedCamera = Cameras.FirstOrDefault(d => d.ObsId == Settings.Current.LiveCamId) ?? Cameras.FirstOrDefault();
    }

    private void Refresh()
    {
        var v = ObsService.InstalledVersion();
        ObsInstalled = v != null && v.Major >= 28;
        ObsText = v == null ? Loc.T("obs.notinstalled") : v.Major < 28 ? Loc.T("obs.s1.old") : Loc.F("obs.installed", $"{v.Major}.{v.Minor}.{v.Build}");
        ObsRunning = ObsService.IsRunning;
        Configured = ObsService.IsConfiguredFor(ObsTarget.Live);
        UploadText = Settings.Current.LastUploadMbps is double u ? Loc.F("obs.upload", u.ToString("0.#")) : Loc.T("obs.upload.none");
        RefreshHotkeys();
        _ = UpdatePlanAsync();
        System.Windows.Input.CommandManager.InvalidateRequerySuggested();
    }

    private void RefreshHotkeys() { Hotkeys.Clear(); foreach (var h in LiveService.Hotkeys(Options)) Hotkeys.Add(h); }

    private async Task LaterAsync() { await Task.Delay(2500); Refresh(); }

    private async Task<ObsPlan> MakePlanAsync()
    {
        string gpu = null;
        try { gpu = (await SystemInfoService.GetAsync()).GpuName; } catch { }
        double sx = 1, sy = 1;
        try { var src = System.Windows.PresentationSource.FromVisual(System.Windows.Application.Current.MainWindow); if (src?.CompositionTarget != null) { sx = src.CompositionTarget.TransformToDevice.M11; sy = src.CompositionTarget.TransformToDevice.M22; } } catch { }
        int w = (int)Math.Round(System.Windows.SystemParameters.PrimaryScreenWidth * sx), h = (int)Math.Round(System.Windows.SystemParameters.PrimaryScreenHeight * sy);
        return ObsService.Plan(Quality, LiveService.MaxKbps(Platform), gpu, Settings.Current.LastUploadMbps, w - w % 2, h - h % 2);
    }

    private async Task UpdatePlanAsync()
    {
        var p = await MakePlanAsync();
        PlanText = Loc.F("obs.plan", $"{p.OutW}×{p.OutH}", p.Fps, p.Kbps.ToString("N0"), p.EncoderName);
    }

    /// <summary>Verificarea dinainte de live: tot ce poate opri sau strica transmisia.</summary>
    private async Task RunChecksAsync()
    {
        var p = await MakePlanAsync();
        var l = new List<LiveCheckVM>();
        var v = ObsService.InstalledVersion();
        l.Add(v == null ? new() { Title = Loc.T("live.chk.obs"), Detail = Loc.T("obs.notinstalled"), State = "bad" }
            : v.Major < 28 ? new() { Title = Loc.T("live.chk.obs"), Detail = Loc.T("obs.s1.old"), State = "bad" }
            : new() { Title = Loc.T("live.chk.obs"), Detail = Loc.F("obs.installed", $"{v.Major}.{v.Minor}.{v.Build}"), State = "ok" });

        double need = p.Kbps / 1000.0 / 0.65;
        if (Settings.Current.LastUploadMbps is double up)
            l.Add(new() { Title = Loc.T("live.chk.net"), Detail = Loc.F("live.chk.net.d", up.ToString("0.#"), need.ToString("0.#")), State = up >= need ? "ok" : up >= need * 0.75 ? "warn" : "bad" });
        else l.Add(new() { Title = Loc.T("live.chk.net"), Detail = Loc.T("live.chk.net.none"), State = "warn" });

        bool micOk = SelectedMic != null && (SelectedMic.ObsId == "default" ? Mics.Count > 1 : Mics.Any(m => m.ObsId == SelectedMic.ObsId));
        l.Add(new() { Title = Loc.T("live.chk.mic"), Detail = micOk ? SelectedMic.Name : Loc.T("live.chk.mic.none"), State = micOk ? "ok" : "bad" });

        try
        {
            var d = new DriveInfo(Path.GetPathRoot(Environment.GetFolderPath(Environment.SpecialFolder.MyVideos)));
            double gb = d.AvailableFreeSpace / 1073741824.0;
            l.Add(new() { Title = Loc.T("live.chk.disk"), Detail = Loc.F("live.chk.disk.d", gb.ToString("0")), State = gb >= 20 ? "ok" : gb >= 5 ? "warn" : "bad" });
        }
        catch { }

        bool conf = ObsService.IsConfiguredFor(ObsTarget.Live);
        bool active = ObsService.ActiveProfile() == ObsTarget.Live.Profile;
        l.Add(new() { Title = Loc.T("live.chk.setup"), Detail = Loc.T(!conf ? "live.chk.setup.no" : active ? "live.chk.setup.ok" : "live.chk.setup.other"), State = !conf ? "bad" : active ? "ok" : "warn" });

        if (conf && IsKick)
        {
            bool key = ObsService.HasStreamKey(ObsTarget.Live);
            l.Add(new() { Title = Loc.T("live.chk.key"), Detail = Loc.T(key ? "live.chk.key.ok" : "live.chk.key.no"), State = key ? "ok" : "warn" });
        }
        if (IsYouTube) l.Add(new() { Title = Loc.T("live.chk.yt"), Detail = Loc.T("live.chk.yt.d"), State = Settings.Current.ObsYtVerifiedAt is DateTime t && t.AddHours(24) <= DateTime.Now ? "ok" : "warn" });

        Checks.Clear(); foreach (var c in l) Checks.Add(c);
    }

    private async Task InstallObsAsync()
    {
        Busy = true; Status = Loc.T("obs.installing");
        var app = AppInstallService.Catalog().First(a => a.Id == "OBSProject.OBSStudio");
        bool ok = await Task.Run(() => AppInstallService.Install(app));
        Status = null; Busy = false;
        Toast.Show(Loc.T(ok ? "obs.installed.ok" : "obs.installed.fail"), ok ? ToastKind.Success : ToastKind.Error);
        Refresh(); await RunChecksAsync();
    }

    private async Task MeasureAsync()
    {
        Busy = true; Status = Loc.T("obs.measuring");
        try { var r = await NetworkService.RunAsync(new Progress<SpeedProgress>(), CancellationToken.None); if (r.UploadMbps > 0) { Settings.Current.LastUploadMbps = r.UploadMbps; Settings.Save(); } }
        catch { Toast.Show(Loc.T("obs.measure.fail"), ToastKind.Warning); }
        Status = null; Busy = false;
        Refresh(); await RunChecksAsync();
    }

    private async Task ConfigureAsync()
    {
        if (ObsService.IsRunning)
        {
            if (!ConfirmDialog.Show(Loc.T("obs.close.title"), Loc.T("obs.close.body"), Loc.T("obs.close.yes"))) return;
            Busy = true; Status = Loc.T("obs.closing");
            if (!await ObsService.CloseAsync()) { Busy = false; Status = null; Toast.Show(Loc.T("obs.close.fail"), ToastKind.Warning); return; }
        }
        Busy = true; Status = Loc.T("live.configuring");
        try
        {
            var plan = await MakePlanAsync();
            var o = Options;
            await Task.Run(() => LiveService.Configure(o, plan));
            Toast.Show(Loc.T("live.done"), ToastKind.Success);
        }
        catch (Exception ex) { Toast.Show(Loc.F("obs.fail", ex.Message), ToastKind.Error); }
        Status = null; Busy = false;
        Refresh(); await RunChecksAsync();
    }

    private async Task UndoAsync()
    {
        if (!ConfirmDialog.Show(Loc.T("live.undo.title"), Loc.T("live.undo.body"), Loc.T("obs.undo.yes"))) return;
        if (ObsService.IsRunning && !await ObsService.CloseAsync()) { Toast.Show(Loc.T("obs.close.fail"), ToastKind.Warning); return; }
        try { ObsService.Undo(ObsTarget.Live); Toast.Show(Loc.T("obs.undone"), ToastKind.Success); }
        catch (Exception ex) { Toast.Show(Loc.F("obs.fail", ex.Message), ToastKind.Error); }
        Refresh(); await RunChecksAsync();
    }
}

/// <summary>Un text din overlay pe care omul îl poate schimba. Gol = textul implicit (arătat ca exemplu în câmp).</summary>
public sealed class LiveTextField : ObservableObject
{
    public LiveTextField(string key, string labelKey, string defaultKey) { Key = key; LabelKey = labelKey; DefaultKey = defaultKey; }
    public string Key { get; }
    private string LabelKey { get; }
    private string DefaultKey { get; }
    public string Label => Loc.T(LabelKey);
    public string Placeholder => Loc.T(DefaultKey);
    public string Value
    {
        get => Settings.Current.LiveTexts.TryGetValue(Key, out var v) ? v : "";
        set
        {
            if (string.IsNullOrWhiteSpace(value)) Settings.Current.LiveTexts.Remove(Key); else Settings.Current.LiveTexts[Key] = value;
            Settings.Save(); OnPropertyChanged();
        }
    }
}
