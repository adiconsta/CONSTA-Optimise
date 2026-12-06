using ConstaOptimise.Core;
using ConstaOptimise.Services;
using ConstaOptimise.Views;

namespace ConstaOptimise.ViewModels;

public sealed class AccountViewModel : ObservableObject, IPageActivated
{
    public AccountViewModel()
    {
        LogoutCommand = new AsyncRelayCommand(async () =>
        {
            if (!ConfirmDialog.Show(Loc.T("acc.logout"), Loc.T("acc.logout.msg"), Loc.T("acc.logout"))) return;
            await AccountService.LogoutAsync();
            ((App)System.Windows.Application.Current).ShowLoginAfterLogout();
        });
        SiteCommand = new RelayCommand(() => AppConfig.OpenUrl(AppConfig.ApiBase + "/account"));
        DiscordCommand = new RelayCommand(() => AppConfig.OpenUrl(AppConfig.ApiBase + "/account#discord"));
        CheckUpdateCommand = new AsyncRelayCommand(async () =>
        {
            UpdateStatus = Loc.T("upd.checking");
            var u = await UpdateService.CheckAsync();
            UpdateStatus = u == null ? Loc.F("upd.uptodate", AppConfig.VersionText) : Loc.F("upd.available", u.Version);
        });
        CopyIdCommand = new RelayCommand(() => { try { System.Windows.Clipboard.SetText(MachineId.Current); Toast.Show(Loc.T("common.copied"), ToastKind.Success); } catch { } });
        RefreshCommand = new AsyncRelayCommand(async () =>
        {
            var (o, m) = await AccountService.RefreshAsync();
            Toast.Show(o == AuthOutcome.Ok ? Loc.T("acc.synced") : m ?? Loc.T("api.offline"), o == AuthOutcome.Ok ? ToastKind.Success : ToastKind.Warning);
            if (o == AuthOutcome.Rejected) ((App)System.Windows.Application.Current).ShowLoginAfterLogout(m);
            Notify();
        });
        AccountService.Changed += () => System.Windows.Application.Current?.Dispatcher.InvokeAsync(Notify);
        DiscordService.Changed += () => { foreach (var n in new[] { nameof(DiscordLinked), nameof(DiscordName), nameof(Avatar), nameof(HasAvatar), nameof(DiscordButton) }) OnPropertyChanged(n); };
    }

    public AsyncRelayCommand LogoutCommand { get; }
    public RelayCommand SiteCommand { get; }
    public RelayCommand DiscordCommand { get; }
    public AsyncRelayCommand CheckUpdateCommand { get; }
    public RelayCommand CopyIdCommand { get; }
    public AsyncRelayCommand RefreshCommand { get; }

    public string Email => AccountService.Current?.Email;
    public string Name => AccountService.Current?.DisplayName;
    public string Initial => string.IsNullOrEmpty(Name) ? "?" : Name.Substring(0, 1).ToUpperInvariant();
    public string License => AccountService.Current?.LicenseLabel;
    public string LicenseId => AccountService.Current?.LicenseId;
    public string OfflineUntil => AccountService.Current == null ? "" :
        DateTimeOffset.FromUnixTimeMilliseconds(AccountService.Current.Expires).LocalDateTime.ToString("dd.MM.yyyy HH:mm");
    public string Machine => MachineId.Current;
    public string Version => AppConfig.VersionText;
    private string _updateStatus; public string UpdateStatus { get => _updateStatus; set => Set(ref _updateStatus, value); }

    public void OnActivated() { Notify(); _ = DiscordService.RefreshAsync(); }

    public bool DiscordLinked => DiscordService.Linked;
    public string DiscordName => DiscordService.Username;
    public System.Windows.Media.ImageSource Avatar => DiscordService.Avatar;
    public bool HasAvatar => DiscordService.Avatar != null;
    public string DiscordButton => Loc.T(DiscordService.Linked ? "acc.discord.manage" : "acc.discord");
    private void Notify() => OnPropertyChanged(null);
}

public sealed class SettingsViewModel : ObservableObject
{
    public sealed class AccentOption : ObservableObject
    {
        public string Key { get; init; }
        public string Hex { get; init; }
        public string Name => Loc.T(Key);
        public System.Windows.Media.Brush Brush => new System.Windows.Media.SolidColorBrush((System.Windows.Media.Color)System.Windows.Media.ColorConverter.ConvertFromString(Hex));
        private bool _sel; public bool Selected { get => _sel; set => Set(ref _sel, value); }
    }

    public List<AccentOption> Accents { get; } = ThemeService.Accents.Select(a => new AccentOption { Key = a.Key, Hex = a.Hex }).ToList();

    public SettingsViewModel()
    {
        PickAccentCommand = new RelayCommand(p =>
        {
            if (p is not AccentOption a) return;
            ThemeService.Apply(a.Hex);
            foreach (var x in Accents) x.Selected = x == a;
        });
        foreach (var a in Accents) a.Selected = string.Equals(a.Hex, Settings.Current.Accent, StringComparison.OrdinalIgnoreCase);
        RestoreNowCommand = new AsyncRelayCommand(async () => await SafetyService.CreateAsync());
        ResetDashboardCommand = new RelayCommand(() => { Settings.Current.DashboardWidgets = null; Settings.Current.DashboardCustom = false; Settings.Save(); Toast.Show(Loc.T("set.dashreset"), ToastKind.Success); });
        OpenDataCommand = new RelayCommand(() => AppConfig.OpenUrl(AppConfig.DataDir));
        CheckUpdateCommand = new AsyncRelayCommand(CheckUpdateAsync, () => !IsChecking && !IsUpdating);
        InstallUpdateCommand = new AsyncRelayCommand(InstallUpdateAsync, () => !IsUpdating);
        ShowUpdateNotesCommand = new RelayCommand(() => Views.ConfirmDialog.Show(Loc.F("upd.whatsnew", Update?.Version), UpdateService.FormatNotes(Update?.Notes), Loc.T("common.ok"), showCancel: false));
        UpdateService.Found += u => System.Windows.Application.Current?.Dispatcher.InvokeAsync(() => SetUpdate(u));
        if (UpdateService.Available != null) SetUpdate(UpdateService.Available);
        else _ = CheckUpdateAsync();
    }

    // ---------------- actualizări ----------------
    public AsyncRelayCommand CheckUpdateCommand { get; }
    public AsyncRelayCommand InstallUpdateCommand { get; }
    public RelayCommand ShowUpdateNotesCommand { get; }
    public string CurrentVersion => "v" + AppConfig.VersionText;

    private UpdateInfo _update; public UpdateInfo Update { get => _update; private set { Set(ref _update, value); OnPropertyChanged(nameof(HasUpdate)); OnPropertyChanged(nameof(HasMajorUpdate)); OnPropertyChanged(nameof(UpdateStatus)); } }
    public bool HasUpdate => Update != null;
    /// <summary>„Ce e nou” apare doar la update-urile mari.</summary>
    public bool HasMajorUpdate => Update?.IsMajor == true;
    private bool _isChecking; public bool IsChecking { get => _isChecking; set { Set(ref _isChecking, value); OnPropertyChanged(nameof(UpdateStatus)); } }
    private bool _isUpdating; public bool IsUpdating { get => _isUpdating; set => Set(ref _isUpdating, value); }
    private double _updateProgress; public double UpdateProgress { get => _updateProgress; set => Set(ref _updateProgress, value); }
    private bool _checkFailed;
    public string UpdateStatus =>
        IsChecking ? Loc.T("upd.checking")
        : HasUpdate ? Loc.F("upd.available", Update.Version) + (Update.Size > 0 ? " · " + Update.SizeText : "")
        : _checkFailed ? Loc.T("upd.offline")
        : Loc.F("upd.uptodate", AppConfig.VersionText);

    private void SetUpdate(UpdateInfo u) { _checkFailed = false; Update = u; }

    private async Task CheckUpdateAsync()
    {
        IsChecking = true;
        try
        {
            var u = await UpdateService.CheckAsync();
            _checkFailed = u == null && UpdateService.LastCheckFailed;
            Update = u ?? UpdateService.Available;
        }
        finally { IsChecking = false; }
    }

    public bool UpdateReady => UpdateService.ReadyPath != null;
    public string InstallText => Loc.T(UpdateReady ? "upd.restart" : "upd.install");

    /// <summary>Descarcă în fundal; după descărcare butonul devine „Repornește aplicația”.</summary>
    private async Task InstallUpdateAsync()
    {
        if (UpdateReady) { UpdateService.InstallAndRestart(); return; }
        IsUpdating = true;
        void P(double p) => System.Windows.Application.Current?.Dispatcher.InvokeAsync(() => UpdateProgress = p);
        UpdateService.ProgressChanged += P;
        string err;
        try { err = await UpdateService.DownloadAsync(); }
        finally { UpdateService.ProgressChanged -= P; IsUpdating = false; }
        if (err != null) Toast.Show(err, ToastKind.Error);
        OnPropertyChanged(nameof(UpdateReady)); OnPropertyChanged(nameof(InstallText));
    }

    public RelayCommand PickAccentCommand { get; }
    public AsyncRelayCommand RestoreNowCommand { get; }
    public RelayCommand ResetDashboardCommand { get; }
    public RelayCommand OpenDataCommand { get; }

    public bool IsRomanian { get => !Loc.I.IsEnglish; set { if (value) Loc.I.SetLanguage("ro"); OnPropertyChanged(); OnPropertyChanged(nameof(IsEnglish)); } }
    public bool IsEnglish { get => Loc.I.IsEnglish; set { if (value) Loc.I.SetLanguage("en"); OnPropertyChanged(); OnPropertyChanged(nameof(IsRomanian)); } }
    public bool Alerts { get => Settings.Current.AlertsEnabled; set { Settings.Current.AlertsEnabled = value; Settings.Save(); OnPropertyChanged(); } }
    public bool CornerTL { get => Settings.Current.OverlayCorner == "tl"; set { if (value) SetCorner("tl"); } }
    public bool CornerTR { get => Settings.Current.OverlayCorner == "tr"; set { if (value) SetCorner("tr"); } }
    public bool CornerBL { get => Settings.Current.OverlayCorner == "bl"; set { if (value) SetCorner("bl"); } }
    public bool CornerBR { get => Settings.Current.OverlayCorner == "br"; set { if (value) SetCorner("br"); } }
    private void SetCorner(string c) { Settings.Current.OverlayCorner = c; Settings.Save(); foreach (var n in new[] { nameof(CornerTL), nameof(CornerTR), nameof(CornerBL), nameof(CornerBR) }) OnPropertyChanged(n); }
    public bool SeasonalAvailable => SeasonalTheme.Server == "christmas";
    public bool SeasonalOn { get => !Settings.Current.SeasonalOff; set { SeasonalTheme.SetOptOut(!value); OnPropertyChanged(); } }
    public bool AutoUpdate { get => Settings.Current.AutoUpdate; set { Settings.Current.AutoUpdate = value; Settings.Save(); OnPropertyChanged(); } }
    public bool AutoRestore { get => Settings.Current.AutoRestorePoint; set { Settings.Current.AutoRestorePoint = value; Settings.Save(); OnPropertyChanged(); } }
}
