using System.Collections.ObjectModel;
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
            ["memory"] = () => new MemoryViewModel(),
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
            ["shaders"] = () => new ShadersViewModel(),
            ["gamecheck"] = () => new GameCheckViewModel(Navigate),
            ["gamesettings"] = () => new GameSettingsViewModel(Navigate),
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
            ["cloth"] = () => new ClothStudioViewModel(),
            ["fivemserver"] = () => new FiveMServerViewModel(),
        };
        NavigateCommand = new RelayCommand(p => Navigate(p as string));
        NavigateGroupCommand = new RelayCommand(p => NavigateGroup(p as string));
        UpdateCommand = new AsyncRelayCommand(UpdateNowAsync, () => !IsUpdating);
        ShowNotesCommand = new RelayCommand(() => Views.ConfirmDialog.Show(Loc.F("upd.whatsnew", UpdateVersion), UpdateNotes, Loc.T("common.ok"), showCancel: false));
        DismissUpdateCommand = new RelayCommand(() => UpdateVisible = false);
        LangCommand = new RelayCommand(p => Loc.I.SetLanguage(p as string));

        AccountService.Changed += () => System.Windows.Application.Current?.Dispatcher.InvokeAsync(RefreshAccount);
        UpdateService.Found += u => System.Windows.Application.Current?.Dispatcher.InvokeAsync(() => ShowUpdate(u));
        UpdateService.ClothAccessChanged += () => System.Windows.Application.Current?.Dispatcher.InvokeAsync(RefreshAccount);
        Loc.Changed += () => { RefreshAccount(); Rerender(); };
        RefreshAccount();
        Navigate("dashboard");
        UpdateBadgeCommand = new AsyncRelayCommand(OnBadgeAsync);
        _ = CheckOnStartAsync();
    }

    public RelayCommand NavigateCommand { get; }
    public RelayCommand NavigateGroupCommand { get; }

    // ---------------- meniul pe grupuri + taburi ----------------
    /// <summary>
    /// Meniul are puține intrări; paginile înrudite apar ca taburi sus, deasupra paginii.
    /// „Întreținere” apare în meniu doar în modul avansat (paginile rămân accesibile de oriunde).
    /// </summary>
    public static readonly (string group, string[] pages)[] Groups =
    {
        ("home", new[] { "dashboard" }),
        ("games", new[] { "library", "gamesettings", "gamecheck", "fivem", "shaders" }),
        ("optimize", new[] { "boost", "optimize", "startup", "cleaner", "apps" }),
        ("bench", new[] { "bench" }),
        ("monitor", new[] { "sensors", "memory", "specs", "network" }),
        ("live", new[] { "live", "obs" }),
        ("care", new[] { "maintenance", "stability", "bios", "profiles", "tools", "history" }),
        ("settings", new[] { "settings" }),
        ("account", new[] { "account" }),
        ("admin", new[] { "admin" }),
        ("cloth", new[] { "cloth" }),
        ("fivemserver", new[] { "fivemserver" }),
    };

    public static string GroupOf(string key) => Groups.FirstOrDefault(g => g.pages.Contains(key)).group;
    private readonly Dictionary<string, string> _lastInGroup = new();

    public ObservableCollection<NavTab> Tabs { get; } = new();
    private bool _hasTabs; public bool HasTabs { get => _hasTabs; set => Set(ref _hasTabs, value); }
    private string _currentGroup; public string CurrentGroup { get => _currentGroup; private set => Set(ref _currentGroup, value); }

    public bool Advanced
    {
        get => Settings.Current.AdvancedMode;
        set { Settings.Current.AdvancedMode = value; Settings.Save(); OnPropertyChanged(); }
    }

    /// <summary>Intră în grup pe pagina folosită ultima dată acolo (sau pe prima).</summary>
    public void NavigateGroup(string group)
    {
        if (group == "cloth" && !CanCloth) return;
        if (group == "fivemserver" && !IsAdmin) return;
        var g = Groups.FirstOrDefault(x => x.group == group);
        if (g.pages == null) return;
        Navigate(_lastInGroup.TryGetValue(group, out var last) ? last : g.pages[0]);
    }

    private void UpdateTabs()
    {
        string group = GroupOf(CurrentKey);
        if (group != null) _lastInGroup[group] = CurrentKey;
        var pages = Groups.FirstOrDefault(x => x.group == group).pages ?? Array.Empty<string>();
        if (group != CurrentGroup || Tabs.Count != pages.Length)
        {
            Tabs.Clear();
            foreach (var p in pages) Tabs.Add(new NavTab { Key = p, Title = Loc.T(p == "optimize" ? "nav.windows" : "nav." + p) });
        }
        foreach (var t in Tabs) t.IsActive = t.Key == CurrentKey;
        CurrentGroup = group;
        HasTabs = Tabs.Count > 1;
    }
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
    /// <summary>Cloth Studio: administratorii și cei cărora adminul le-a dat acces (doar în build-ul care îl conține).</summary>
    private bool _canCloth; public bool CanCloth { get => _canCloth; set => Set(ref _canCloth, value); }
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
        // tokenul spune ce era la ultima reîmprospătare; serverul (canalul de update) are ultimul cuvânt
        bool cloth = t != null && (t.IsAdmin || (UpdateService.ClothChecked ? UpdateService.ClothAccess : t.HasCloth));
        CanCloth = cloth && UpdateService.IsClothBuild;
        if (!CanCloth && _factories != null && (_pages.ContainsKey("cloth") || CurrentKey == "cloth")) CloseClothStudio();
        OnPropertyChanged(nameof(Initial));
    }

    /// <summary>Ieși din Cloth Studio: înapoi unde erai înainte și tot editorul se închide, ca să nu consume resurse.</summary>
    public void CloseClothStudio()
    {
        var back = _beforeCloth != null && _beforeCloth != "cloth" && _factories.ContainsKey(_beforeCloth) ? _beforeCloth : null;
        if (back != null) Navigate(back); else NavigateGroup("home");
        if (_pages.Remove("cloth", out var p) && p is IDisposable d) { try { d.Dispose(); } catch { } }
        // memoria WebView2 și a arhivelor GTA se întoarce sistemului
        GC.Collect();
        GC.WaitForPendingFinalizers();
        GC.Collect();
    }
    private string _beforeCloth;

    public void Navigate(string key)
    {
        if (key == "cloth" && CurrentKey != "cloth") _beforeCloth = CurrentKey;
        if (key == null || !_factories.ContainsKey(key)) return;
        if (key == "admin" && !IsAdmin) return;
        if (key == "fivemserver" && !IsAdmin) return; // „Serverul meu FiveM”: deocamdată doar administratorii (etapa de test)
        if (key == "cloth" && !CanCloth) return; // Cloth Studio: adminul și cei cărora le-a dat acces
        if (!_pages.TryGetValue(key, out var page)) { page = _factories[key](); _pages[key] = page; }
        CurrentKey = key;
        UpdateTabs();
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
        CurrentGroup = null; // titlurile taburilor în limba nouă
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

    /// <summary>După restart, dacă testul cu repornire așteaptă partea a doua: îl continuăm din pagina Benchmark.</summary>
    public async void ShowRestartTestPrompt()
    {
        if (!RestartTest.Pending || !RestartTest.Rebooted || AccountService.Current == null) return;
        Navigate("bench");
        if (_pages.TryGetValue("bench", out var p) && p is BenchmarkViewModel b)
        {
            try { await b.ContinueRestartTestAsync(); } catch { }
        }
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
        UpdateVersion = string.IsNullOrEmpty(u.Title) ? u.Version : $"{u.Version} · {u.Title}";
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

/// <summary>Un tab din banda de sus (o pagină din grupul curent).</summary>
public sealed class NavTab : ObservableObject
{
    public string Key { get; init; }
    public string Title { get; init; }
    private bool _isActive; public bool IsActive { get => _isActive; set => Set(ref _isActive, value); }
}
