using System.Diagnostics;
using ConstaOptimise.Core;
using ConstaOptimise.Services;
using ConstaOptimise.Views;

namespace ConstaOptimise.ViewModels;

/// <summary>
/// Pagina „OBS – Înregistrare FiveM”: ghid în 6 pași pentru înregistrare direct pe YouTube (live Unlisted),
/// cu configurarea automată a OBS (o scenă, captura jocului, mixer audio, calitate după PC și internet).
/// </summary>
public sealed class ObsViewModel : ObservableObject, IPageActivated
{
    public ObsViewModel()
    {
        InstallObsCommand = new AsyncRelayCommand(InstallObsAsync, () => !Busy);
        OpenStudioCommand = new RelayCommand(() => AppConfig.OpenUrl("https://www.youtube.com/live_dashboard"));
        OpenVerifyCommand = new RelayCommand(() => AppConfig.OpenUrl("https://www.youtube.com/verify"));
        MarkVerifiedCommand = new RelayCommand(() => { Settings.Current.ObsYtVerifiedAt = DateTime.Now; Settings.Save(); RefreshYt(); });
        ResetVerifiedCommand = new RelayCommand(() => { Settings.Current.ObsYtVerifiedAt = null; Settings.Save(); RefreshYt(); });
        MeasureCommand = new AsyncRelayCommand(MeasureAsync, () => !Busy);
        CloseObsCommand = new AsyncRelayCommand(async () => { Busy = true; await ObsService.CloseAsync(); Busy = false; Refresh(); });
        ConfigureCommand = new AsyncRelayCommand(ConfigureAsync, () => !Busy && ObsInstalled);
        OpenObsCommand = new RelayCommand(() => { ObsService.Launch(); _ = RefreshLaterAsync(); });
        UndoCommand = new AsyncRelayCommand(UndoAsync, () => !Busy);
        OpenVideosCommand = new RelayCommand(() => AppConfig.OpenUrl("https://studio.youtube.com/"));
        HelpCommand = new RelayCommand(p => Help = Help == (string)p ? null : (string)p);
        QualityCommand = new RelayCommand(p => Quality = (string)p);
    }

    public AsyncRelayCommand InstallObsCommand { get; }
    public RelayCommand OpenStudioCommand { get; }
    public RelayCommand OpenVerifyCommand { get; }
    public RelayCommand MarkVerifiedCommand { get; }
    public RelayCommand ResetVerifiedCommand { get; }
    public AsyncRelayCommand MeasureCommand { get; }
    public AsyncRelayCommand CloseObsCommand { get; }
    public AsyncRelayCommand ConfigureCommand { get; }
    public RelayCommand OpenObsCommand { get; }
    public AsyncRelayCommand UndoCommand { get; }
    public RelayCommand OpenVideosCommand { get; }
    public RelayCommand HelpCommand { get; }
    public RelayCommand QualityCommand { get; }

    public void OnActivated() => Refresh();

    // ---------------- stare ----------------

    private bool _busy; public bool Busy { get => _busy; set { Set(ref _busy, value); System.Windows.Input.CommandManager.InvalidateRequerySuggested(); } }
    private string _status; public string Status { get => _status; set => Set(ref _status, value); }

    private bool _installed; public bool ObsInstalled { get => _installed; set => Set(ref _installed, value); }
    private string _obsVersion; public string ObsVersionText { get => _obsVersion; set => Set(ref _obsVersion, value); }
    private bool _tooOld; public bool ObsTooOld { get => _tooOld; set => Set(ref _tooOld, value); }
    private bool _running; public bool ObsRunning { get => _running; set => Set(ref _running, value); }
    private bool _configured; public bool Configured { get => _configured; set => Set(ref _configured, value); }

    private bool _ytReady; public bool YtReady { get => _ytReady; set => Set(ref _ytReady, value); }
    private bool _ytWaiting; public bool YtWaiting { get => _ytWaiting; set => Set(ref _ytWaiting, value); }
    private string _ytText; public string YtText { get => _ytText; set => Set(ref _ytText, value); }

    private string _help; public string Help { get => _help; set { Set(ref _help, value); OnPropertyChanged(nameof(HelpKey)); } }
    public string HelpKey => _help; // folosit de convertoare în XAML

    // ---------------- alegeri ----------------

    public string SceneName { get => Settings.Current.ObsSceneName; set { Settings.Current.ObsSceneName = value; Settings.Save(); OnPropertyChanged(); } }
    public bool Mic { get => Settings.Current.ObsMic; set { Settings.Current.ObsMic = value; Settings.Save(); OnPropertyChanged(); } }
    public bool Game { get => Settings.Current.ObsGame; set { Settings.Current.ObsGame = value; Settings.Save(); OnPropertyChanged(); } }
    public bool Discord { get => Settings.Current.ObsDiscord; set { Settings.Current.ObsDiscord = value; Settings.Save(); OnPropertyChanged(); } }
    public bool SystemAudio { get => Settings.Current.ObsSystem; set { Settings.Current.ObsSystem = value; Settings.Save(); OnPropertyChanged(); OnPropertyChanged(nameof(SystemWarn)); } }
    public bool SystemWarn => SystemAudio && (Game || Discord);
    public string Quality
    {
        get => Settings.Current.ObsQuality;
        set { Settings.Current.ObsQuality = value; Settings.Save(); OnPropertyChanged(); OnPropertyChanged(nameof(IsAuto)); OnPropertyChanged(nameof(Is1080)); OnPropertyChanged(nameof(Is720)); _ = UpdatePlanAsync(); }
    }
    public bool IsAuto { get => Quality == "auto"; set { if (value) Quality = "auto"; } }
    public bool Is1080 { get => Quality == "1080"; set { if (value) Quality = "1080"; } }
    public bool Is720 { get => Quality == "720"; set { if (value) Quality = "720"; } }

    private string _plan; public string PlanText { get => _plan; set => Set(ref _plan, value); }
    private string _upload; public string UploadText { get => _upload; set => Set(ref _upload, value); }

    private ObsOptions Options => new()
    {
        SceneName = SceneName, Mic = Mic, Game = Game, Discord = Discord, System = SystemAudio, Quality = Quality,
    };

    // ---------------- logică ----------------

    private void Refresh()
    {
        var v = ObsService.InstalledVersion();
        ObsInstalled = v != null;
        ObsTooOld = v != null && v.Major < 28; // captura sunetului pe aplicații a apărut în OBS 28
        ObsVersionText = v == null ? Loc.T("obs.notinstalled") : Loc.F("obs.installed", $"{v.Major}.{v.Minor}.{v.Build}");
        ObsRunning = ObsService.IsRunning;
        Configured = ObsService.IsConfigured;
        RefreshYt();
        UploadText = Settings.Current.LastUploadMbps is double u ? Loc.F("obs.upload", u.ToString("0.#")) : Loc.T("obs.upload.none");
        _ = UpdatePlanAsync();
        System.Windows.Input.CommandManager.InvalidateRequerySuggested();
    }

    private async Task RefreshLaterAsync() { await Task.Delay(2500); Refresh(); }

    private void RefreshYt()
    {
        var at = Settings.Current.ObsYtVerifiedAt;
        if (at == null) { YtReady = false; YtWaiting = false; YtText = Loc.T("obs.yt.todo"); return; }
        var left = at.Value.AddHours(24) - DateTime.Now;
        YtReady = left <= TimeSpan.Zero;
        YtWaiting = !YtReady;
        YtText = YtReady ? Loc.T("obs.yt.ready") : Loc.F("obs.yt.wait", Math.Ceiling(left.TotalHours));
    }

    private async Task<ObsPlan> MakePlanAsync()
    {
        string gpu = null;
        try { gpu = (await SystemInfoService.GetAsync()).GpuName; } catch { }
        var (w, h) = ScreenSize();
        return ObsService.Plan(Options, gpu, Settings.Current.LastUploadMbps, w, h);
    }

    private async Task UpdatePlanAsync()
    {
        var p = await MakePlanAsync();
        PlanText = Loc.F("obs.plan", $"{p.OutW}×{p.OutH}", p.Fps, p.Kbps.ToString("N0"), p.EncoderName);
    }

    /// <summary>Rezoluția reală a ecranului principal (în pixeli, nu scalată de DPI).</summary>
    private static (int, int) ScreenSize()
    {
        double sx = 1, sy = 1;
        try
        {
            var src = System.Windows.PresentationSource.FromVisual(System.Windows.Application.Current.MainWindow);
            if (src?.CompositionTarget != null) { sx = src.CompositionTarget.TransformToDevice.M11; sy = src.CompositionTarget.TransformToDevice.M22; }
        }
        catch { }
        int w = (int)Math.Round(System.Windows.SystemParameters.PrimaryScreenWidth * sx);
        int h = (int)Math.Round(System.Windows.SystemParameters.PrimaryScreenHeight * sy);
        return (w - w % 2, h - h % 2);
    }

    private async Task InstallObsAsync()
    {
        Busy = true; Status = Loc.T("obs.installing");
        var app = AppInstallService.Catalog().First(a => a.Id == "OBSProject.OBSStudio");
        bool ok = await Task.Run(() => AppInstallService.Install(app));
        Status = null; Busy = false;
        Toast.Show(Loc.T(ok ? "obs.installed.ok" : "obs.installed.fail"), ok ? ToastKind.Success : ToastKind.Error);
        Refresh();
    }

    private async Task MeasureAsync()
    {
        Busy = true; Status = Loc.T("obs.measuring");
        try
        {
            var r = await NetworkService.RunAsync(new Progress<SpeedProgress>(), CancellationToken.None);
            if (r.UploadMbps > 0) { Settings.Current.LastUploadMbps = r.UploadMbps; Settings.Save(); }
        }
        catch { Toast.Show(Loc.T("obs.measure.fail"), ToastKind.Warning); }
        Status = null; Busy = false;
        Refresh();
    }

    private async Task ConfigureAsync()
    {
        if (ObsService.IsRunning)
        {
            if (!ConfirmDialog.Show(Loc.T("obs.close.title"), Loc.T("obs.close.body"), Loc.T("obs.close.yes"))) return;
            Busy = true; Status = Loc.T("obs.closing");
            if (!await ObsService.CloseAsync()) { Busy = false; Status = null; Toast.Show(Loc.T("obs.close.fail"), ToastKind.Warning); return; }
        }
        Busy = true; Status = Loc.T("obs.configuring");
        try
        {
            var plan = await MakePlanAsync();
            var o = Options;
            await Task.Run(() => ObsService.Configure(o, plan));
            Toast.Show(Loc.T("obs.done"), ToastKind.Success);
        }
        catch (Exception ex) { Toast.Show(Loc.F("obs.fail", ex.Message), ToastKind.Error); }
        Status = null; Busy = false;
        Refresh();
    }

    private async Task UndoAsync()
    {
        if (!ConfirmDialog.Show(Loc.T("obs.undo.title"), Loc.T("obs.undo.body"), Loc.T("obs.undo.yes"))) return;
        if (ObsService.IsRunning && !await ObsService.CloseAsync()) { Toast.Show(Loc.T("obs.close.fail"), ToastKind.Warning); return; }
        try { ObsService.Undo(); Toast.Show(Loc.T("obs.undone"), ToastKind.Success); }
        catch (Exception ex) { Toast.Show(Loc.F("obs.fail", ex.Message), ToastKind.Error); }
        Refresh();
    }
}
