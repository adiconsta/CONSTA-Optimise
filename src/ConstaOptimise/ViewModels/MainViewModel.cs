using ConstaOptimise.Core;
using ConstaOptimise.Services;

namespace ConstaOptimise.ViewModels;

public interface IPageActivated { void OnActivated(); }

public sealed class MainViewModel : ObservableObject
{
    private readonly Dictionary<string, Func<object>> _factories;
    private readonly Dictionary<string, object> _pages = new();

    public MainViewModel()
    {
        DiscordService.Changed += () => { OnPropertyChanged(nameof(Avatar)); OnPropertyChanged(nameof(HasAvatar)); };
        _ = DiscordService.RefreshAsync();
        AccountService.Changed += () => _ = DiscordService.RefreshAsync();
        _factories = new()
        {
            ["dashboard"] = () => new DashboardViewModel(Navigate),
            ["sensors"] = () => new SensorsViewModel(),
            ["specs"] = () => new SpecsViewModel(),
            ["network"] = () => new NetworkViewModel(),
            ["bench"] = () => new BenchmarkViewModel(),
            ["bios"] = () => new BiosViewModel(),
            ["apps"] = () => new AppsViewModel(),
            ["obs"] = () => IsTrial ? new LockedViewModel("obs") : new ObsViewModel(),
            ["live"] = () => IsTrial ? new LockedViewModel("live") : new LiveViewModel(),
            ["history"] = () => new HistoryViewModel(),
            ["library"] = () => new LibraryViewModel(),
            ["fivem"] = () => new FiveMViewModel(),
            ["gamecheck"] = () => new GameCheckViewModel(Navigate),
            ["stability"] = () => new StabilityViewModel(),
            ["boost"] = () => new BoostViewModel(),
            ["optimize"] = () => new OptimizeViewModel(),
            ["cleaner"] = () => new CleanerViewModel(),
            ["startup"] = () => new StartupViewModel(),
            ["maintenance"] = () => new MaintenanceViewModel(Navigate),
            ["profiles"] = () => new ProfilesViewModel(),
            ["tools"] = () => new ToolsViewModel(),
            ["account"] = () => new AccountViewModel(),
            ["settings"] = () => new SettingsViewModel(),
            ["admin"] = () => new AdminViewModel(),
        };
        NavigateCommand = new RelayCommand(p => Navigate(p as string));
        UpdateCommand = new AsyncRelayCommand(UpdateNowAsync, () => !IsUpdating);
        ShowNotesCommand = new RelayCommand(() => Views.ConfirmDialog.Show(Loc.F("upd.whatsnew", UpdateVersion), UpdateNotes, Loc.T("common.ok"), showCancel: false));
        DismissUpdateCommand = new RelayCommand(() => UpdateVisible = false);
        LangCommand = new RelayCommand(p => Loc.I.SetLanguage(p as string));

        AccountService.Changed += () => System.Windows.Application.Current?.Dispatcher.InvokeAsync(RefreshAccount);
        UpdateService.Found += u => System.Windows.Application.Current?.Dispatcher.InvokeAsync(() => ShowUpdate(u));
        Loc.Changed += () => { RefreshAccount(); Rerender(); };
        RefreshAccount();
        Navigate("dashboard");
        UpdateBadgeCommand = new AsyncRelayCommand(OnBadgeAsync);
        _ = CheckOnStartAsync();
    }

    public RelayCommand NavigateCommand { get; }
    public AsyncRelayCommand UpdateCommand { get; }
    public RelayCommand ShowNotesCommand { get; }
    public RelayCommand DismissUpdateCommand { get; }
    public RelayCommand LangCommand { get; }

    private object _currentPage; public object CurrentPage { get => _currentPage; private set => Set(ref _currentPage, value); }
    private string _currentKey; public string CurrentKey { get => _currentKey; private set => Set(ref _currentKey, value); }

    public string Version => "v" + AppConfig.VersionText;

    private string _userName; public string UserName { get => _userName; set => Set(ref _userName, value); }
    private string _licenseText; public string LicenseText { get => _licenseText; set => Set(ref _licenseText, value); }
    private bool _isAdmin; public bool IsAdmin { get => _isAdmin; set => Set(ref _isAdmin, value); }
    public string Initial => string.IsNullOrEmpty(UserName) ? "?" : UserName.Substring(0, 1).ToUpperInvariant();
    public System.Windows.Media.ImageSource Avatar => DiscordService.Avatar;
    public bool HasAvatar => DiscordService.Avatar != null;

    private bool _trial;
    /// <summary>În perioada de probă LIVESTREAM și înregistrarea OBS sunt blocate.</summary>
    public bool IsTrial => AccountService.Current?.IsTrial == true;

    private void RefreshAccount()
    {
        var t = AccountService.Current;
        // licența s-a schimbat (probă ↔ plătită): reconstruim paginile blocate/deblocate
        if (_factories != null && _trial != IsTrial) { _trial = IsTrial; OnPropertyChanged(nameof(IsTrial)); if (CurrentKey != null) Rerender(); }
        _trial = IsTrial;
        UserName = t?.DisplayName ?? "";
        LicenseText = t?.LicenseLabel ?? "";
        IsAdmin = t?.IsAdmin == true;
        OnPropertyChanged(nameof(Initial));
    }

    public void Navigate(string key)
    {
        if (key == null || !_factories.ContainsKey(key)) return;
        if (key == "admin" && !IsAdmin) return;
        if (!_pages.TryGetValue(key, out var page)) { page = _factories[key](); _pages[key] = page; }
        CurrentKey = key;
        CurrentPage = page;
        if (page is IPageActivated a) a.OnActivated();
    }

    /// <summary>Recreează vizual pagina curentă (după schimbarea limbii).</summary>
    private void Rerender()
    {
        // paginile își calculează multe texte când sunt create (verificări, recomandări, liste):
        // le reconstruim pe toate, ca totul să apară în limba nouă, nu doar etichetele fixe
        foreach (var pg in _pages.Values) if (pg is IDisposable d) { try { d.Dispose(); } catch { } }
        _pages.Clear();
        CurrentPage = null;
        Navigate(CurrentKey ?? "dashboard");
    }

    // ---------------- insigna de lângă logo + actualizare în fundal ----------------
    public AsyncRelayCommand UpdateBadgeCommand { get; private set; }
    /// <summary>"checking" | "available" | "downloading" | "ready" | "installing" | "uptodate" | "version" | ""</summary>
    private string _updateState = ""; public string UpdateState { get => _updateState; set { Set(ref _updateState, value); RefreshBadge(); OnPropertyChanged(nameof(IsReady)); OnPropertyChanged(nameof(IsDownloading)); OnPropertyChanged(nameof(BannerText)); } }
    private string _badgeText; public string UpdateBadgeText { get => _badgeText; set => Set(ref _badgeText, value); }
    private string _badgeIcon; public string UpdateBadgeIcon { get => _badgeIcon; set => Set(ref _badgeIcon, value); }
    private string _badgeTip; public string UpdateBadgeTip { get => _badgeTip; set => Set(ref _badgeTip, value); }
    public bool IsReady => UpdateState == "ready";
    public bool IsDownloading => UpdateState == "downloading";
    public string BannerText => UpdateState switch
    {
        "downloading" => Loc.F("upd.bg.downloading", UpdateVersion, UpdateProgress.ToString("0")),
        "ready" => Loc.F("upd.bg.ready", UpdateVersion),
        _ => Loc.F("upd.bg.available", UpdateVersion),
    };

    private void RefreshBadge()
    {
        switch (UpdateState)
        {
            case "checking": UpdateBadgeIcon = "\uE895"; UpdateBadgeText = Loc.T("badge.checking"); UpdateBadgeTip = Loc.T("badge.checking.tip"); break;
            case "available": UpdateBadgeIcon = "\uE896"; UpdateBadgeText = "v" + UpdateVersion; UpdateBadgeTip = Loc.F("badge.available.tip", UpdateVersion); break;
            case "downloading": UpdateBadgeIcon = "\uE896"; UpdateBadgeText = UpdateProgress.ToString("0") + "%"; UpdateBadgeTip = Loc.F("upd.bg.downloading", UpdateVersion, UpdateProgress.ToString("0")); break;
            case "ready": UpdateBadgeIcon = "\uE72C"; UpdateBadgeText = Loc.T("badge.restart"); UpdateBadgeTip = Loc.F("upd.bg.ready", UpdateVersion); break;
            case "installing": UpdateBadgeIcon = "\uE896"; UpdateBadgeText = Loc.T("badge.installing"); UpdateBadgeTip = Loc.T("upd.installing"); break;
            case "uptodate": UpdateBadgeIcon = "\uE73E"; UpdateBadgeText = Loc.T("badge.uptodate"); UpdateBadgeTip = Loc.F("upd.uptodate", AppConfig.VersionText); break;
            case "version": UpdateBadgeIcon = "\uE946"; UpdateBadgeText = "v" + AppConfig.VersionText; UpdateBadgeTip = Loc.F("upd.uptodate", AppConfig.VersionText); break;
            default: UpdateBadgeText = null; break;
        }
    }

    /// <summary>La fiecare deschidere a aplicației: verifică imediat dacă există o versiune nouă.</summary>
    private async Task CheckOnStartAsync()
    {
        await Task.Delay(800);
        if (UpdateState is "downloading" or "ready" or "installing") return;
        UpdateState = "checking";
        var u = await UpdateService.CheckAsync();
        if (u != null) return; // ShowUpdate se ocupă de rest
        if (UpdateService.LastCheckFailed) { UpdateState = "version"; return; }
        UpdateState = "uptodate";
        await Task.Delay(8000);
        if (UpdateState == "uptodate") UpdateState = "version";
    }

    private async Task OnBadgeAsync()
    {
        switch (UpdateState)
        {
            case "ready": RestartNow(); break;
            case "available": await StartDownloadAsync(); break;
            case "version" or "uptodate": await CheckOnStartAsync(); break;
        }
    }

    // ---------------- banner ----------------
    private bool _updateVisible; public bool UpdateVisible { get => _updateVisible; set => Set(ref _updateVisible, value); }
    private string _updateVersion; public string UpdateVersion { get => _updateVersion; set => Set(ref _updateVersion, value); }
    private string _updateNotes; public string UpdateNotes { get => _updateNotes; set => Set(ref _updateNotes, value); }
    private bool _updateIsMajor; public bool UpdateIsMajor { get => _updateIsMajor; set => Set(ref _updateIsMajor, value); }

    /// <summary>Prima pornire după un update mare: arătăm o dată ce e nou, apoi nu mai apare.</summary>
    /// <summary>
    /// Prima intrare în aplicație: propunem testul „înainte”, ca utilizatorul să vadă la final cât a câștigat.
    /// Apare o singură dată; după aceea rămâne cardul de pe Dashboard.
    /// </summary>
    public void ShowFirstBenchPrompt()
    {
        var s = Settings.Current;
        if (s.FirstBenchAsked || AccountService.Current == null) return;
        s.FirstBenchAsked = true; Settings.Save();
        if (BenchmarkService.Load().Any(r => r.Label == "before")) return;
        if (Views.ConfirmDialog.Show(Loc.T("first.bench.title"), Loc.T("first.bench.msg"), Loc.T("first.bench.go")))
            Navigate("bench");
    }

    public void ShowNotesAfterUpdate()
    {
        var s = Settings.Current;
        if (string.IsNullOrEmpty(s.PendingNotesVersion)) return;
        bool installed = System.Version.TryParse(s.PendingNotesVersion, out var pv) && AppConfig.Version.ToString(3) == pv.ToString(3);
        if (installed && UpdateInfo.IsMajorVersion(s.PendingNotesVersion))
            Views.ConfirmDialog.Show(Loc.F("upd.whatsnew", s.PendingNotesVersion), UpdateInfo.FormatNotes(s.PendingNotes), Loc.T("common.ok"), showCancel: false);
        if (installed || AppConfig.Version >= (pv ?? new Version(0, 0)))
        { s.PendingNotesVersion = null; s.PendingNotes = null; Settings.Save(); }
    }
    private bool _isUpdating; public bool IsUpdating { get => _isUpdating; set { Set(ref _isUpdating, value); System.Windows.Input.CommandManager.InvalidateRequerySuggested(); } }
    private double _updateProgress; public double UpdateProgress { get => _updateProgress; set { Set(ref _updateProgress, value); if (UpdateState == "downloading") { RefreshBadge(); OnPropertyChanged(nameof(BannerText)); } } }

    private void ShowUpdate(UpdateInfo u)
    {
        UpdateVersion = u.Version;
        UpdateNotes = UpdateInfo.FormatNotes(u.Notes);
        UpdateIsMajor = u.IsMajor;
        // le păstrăm ca să le arătăm o singură dată după repornire, doar la update-urile mari
        if (u.IsMajor) { Settings.Current.PendingNotesVersion = u.Version; Settings.Current.PendingNotes = u.Notes; Settings.Save(); }
        UpdateVisible = true;
        if (UpdateService.ReadyPath != null && UpdateService.ReadyVersion == u.Version) { UpdateState = "ready"; return; }
        UpdateState = "available";
        // actualizare automată: se descarcă singură în fundal, fără să întrerupă nimic
        if (Settings.Current.AutoUpdate) _ = StartDownloadAsync();
    }

    /// <summary>Descarcă în fundal; aplicația rămâne complet utilizabilă. La final apare „Repornește”.</summary>
    private async Task StartDownloadAsync()
    {
        if (UpdateState is "downloading" or "ready" or "installing") return;
        UpdateState = "downloading";
        IsUpdating = true;
        void OnProgress(double p) => System.Windows.Application.Current?.Dispatcher.InvokeAsync(() => UpdateProgress = p);
        UpdateService.ProgressChanged += OnProgress;
        string err;
        try { err = await UpdateService.DownloadAsync(); }
        finally { UpdateService.ProgressChanged -= OnProgress; IsUpdating = false; }
        if (err != null) { Toast.Show(err, ToastKind.Error); UpdateState = "available"; return; }
        UpdateState = "ready";
        UpdateVisible = true;
        ((App)System.Windows.Application.Current).OnUpdateReady(UpdateVersion);
    }

    private void RestartNow()
    {
        UpdateState = "installing";
        UpdateService.InstallAndRestart();
    }

    /// <summary>Butonul din banner: descarcă sau, dacă e gata, repornește.</summary>
    private async Task UpdateNowAsync()
    {
        if (UpdateState == "ready") { RestartNow(); return; }
        await StartDownloadAsync();
    }
}
