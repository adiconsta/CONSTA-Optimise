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
        _factories = new()
        {
            ["dashboard"] = () => new DashboardViewModel(Navigate),
            ["sensors"] = () => new SensorsViewModel(),
            ["specs"] = () => new SpecsViewModel(),
            ["network"] = () => new NetworkViewModel(),
            ["bench"] = () => new BenchmarkViewModel(),
            ["bios"] = () => new BiosViewModel(),
            ["apps"] = () => new AppsViewModel(),
            ["history"] = () => new HistoryViewModel(),
            ["library"] = () => new LibraryViewModel(),
            ["fivem"] = () => new FiveMViewModel(),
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

    private void RefreshAccount()
    {
        var t = AccountService.Current;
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
        var p = _currentPage;
        CurrentPage = null;
        CurrentPage = p;
    }

    // ---------------- insigna de lângă logo ----------------
    public AsyncRelayCommand UpdateBadgeCommand { get; private set; }
    /// <summary>"checking" | "available" | "uptodate" | "installing" | "" (ascuns)</summary>
    private string _updateState = ""; public string UpdateState { get => _updateState; set { Set(ref _updateState, value); RefreshBadge(); } }
    private string _badgeText; public string UpdateBadgeText { get => _badgeText; set => Set(ref _badgeText, value); }
    private string _badgeIcon; public string UpdateBadgeIcon { get => _badgeIcon; set => Set(ref _badgeIcon, value); }
    private string _badgeTip; public string UpdateBadgeTip { get => _badgeTip; set => Set(ref _badgeTip, value); }

    private void RefreshBadge()
    {
        switch (UpdateState)
        {
            case "checking": UpdateBadgeIcon = "\uE895"; UpdateBadgeText = Loc.T("badge.checking"); UpdateBadgeTip = Loc.T("badge.checking.tip"); break;
            case "available": UpdateBadgeIcon = "\uE896"; UpdateBadgeText = "v" + UpdateVersion; UpdateBadgeTip = Loc.F("badge.available.tip", UpdateVersion); break;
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
        UpdateState = "checking";
        var u = await UpdateService.CheckAsync();
        if (u != null) return; // ShowUpdate setează starea „available”
        if (UpdateService.LastCheckFailed) { UpdateState = "version"; return; }
        UpdateState = "uptodate";
        await Task.Delay(8000);
        if (UpdateState == "uptodate") UpdateState = "version";
    }

    private async Task OnBadgeAsync()
    {
        if (UpdateState == "available")
        {
            if (!Views.ConfirmDialog.Show(Loc.F("upd.whatsnew", UpdateVersion), UpdateNotes + "\n\n" + Loc.T("badge.confirm"), Loc.T("upd.install"))) return;
            await UpdateNowAsync();
        }
        else if (UpdateState is "version" or "uptodate") { await CheckOnStartAsync(); }
    }

    // ---------------- update ----------------
    private bool _updateVisible; public bool UpdateVisible { get => _updateVisible; set => Set(ref _updateVisible, value); }
    private string _updateVersion; public string UpdateVersion { get => _updateVersion; set => Set(ref _updateVersion, value); }
    private string _updateNotes; public string UpdateNotes { get => _updateNotes; set => Set(ref _updateNotes, value); }
    private bool _isUpdating; public bool IsUpdating { get => _isUpdating; set => Set(ref _isUpdating, value); }
    private double _updateProgress; public double UpdateProgress { get => _updateProgress; set => Set(ref _updateProgress, value); }

    private void ShowUpdate(UpdateInfo u)
    {
        UpdateVersion = u.Version;
        UpdateNotes = string.IsNullOrWhiteSpace(u.Notes) ? Loc.T("upd.nonotes") : string.Join("\n", u.Notes.Split('\n').Select(l => "•  " + l.Trim().TrimStart('-', '•', '*').Trim()).Where(l => l.Length > 3));
        UpdateVisible = true;
        UpdateState = "available";
    }

    private async Task UpdateNowAsync()
    {
        IsUpdating = true;
        UpdateState = "installing";
        var progress = new Progress<double>(p => UpdateProgress = p);
        string err = await UpdateService.DownloadAndInstallAsync(progress);
        if (err != null) { Toast.Show(err, ToastKind.Error); IsUpdating = false; UpdateState = "available"; }
    }
}
