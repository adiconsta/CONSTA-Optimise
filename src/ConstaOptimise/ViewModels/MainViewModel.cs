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
    }

    private async Task UpdateNowAsync()
    {
        IsUpdating = true;
        var progress = new Progress<double>(p => UpdateProgress = p);
        string err = await UpdateService.DownloadAndInstallAsync(progress);
        if (err != null) { Toast.Show(err, ToastKind.Error); IsUpdating = false; }
    }
}
