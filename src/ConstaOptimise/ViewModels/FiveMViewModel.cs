using System.Collections.ObjectModel;
using System.Windows;
using ConstaOptimise.Core;
using ConstaOptimise.Services;
using ConstaOptimise.Views;

namespace ConstaOptimise.ViewModels;

public sealed class FiveMViewModel : ObservableObject, IPageActivated
{
    public ObservableCollection<CacheFolder> Folders { get; } = new();

    public FiveMViewModel()
    {
        CleanCommand = new AsyncRelayCommand(CleanAsync, () => !IsBusy);
        PresetCommand = new AsyncRelayCommand(async p =>
        {
            string preset = p as string;
            if (FiveMService.Running) { Toast.Show(Loc.T("fm.closefirst"), ToastKind.Warning); return; }
            if (FiveMService.SettingsFiles().Count == 0)
            {
                if (ConfirmDialog.Show(Loc.T("fm.nosettings.q"), Loc.T("fm.nosettings.go"), Loc.T("fm.nosettings.btn")))
                    (Application.Current.MainWindow?.DataContext as MainViewModel)?.Navigate("gamecheck");
                return;
            }
            if (!ConfirmDialog.Show(Loc.F("fm.confirm.title", Loc.T("fm.preset." + preset)), Loc.T("fm.preset." + preset + ".d") + "\n\n" + Loc.T(FiveMService.HasBackup() ? "fm.confirm.hasbackup" : "fm.confirm.backup"), Loc.T("fm.apply"))) return;
            int n;
            try { n = await Task.Run(() => FiveMService.ApplyPreset(preset)); }
            catch (UnauthorizedAccessException) { Toast.Show(Loc.T("gc.c.readonly"), ToastKind.Warning); return; }
            catch (Exception ex) { Toast.Show(Loc.T("err.generic") + ex.Message, ToastKind.Error); return; }
            HistoryService.RecordOther("fivem", Loc.F("fm.hist.preset", Loc.T("fm.preset." + preset)));
            Toast.Show(Loc.F("fm.preset.done", Loc.T("fm.preset." + preset), n), ToastKind.Success);
            OnPropertyChanged(nameof(HasBackup));
        });
        RestoreCommand = new RelayCommand(() =>
        {
            if (FiveMService.Running) { Toast.Show(Loc.T("fm.closefirst"), ToastKind.Warning); return; }
            if (!ConfirmDialog.Show(Loc.T("fm.restore"), Loc.T("fm.confirm.restore"), Loc.T("fm.restore"))) return;
            int n = FiveMService.RestoreBackup();
            Toast.Show(n > 0 ? Loc.T("fm.restored") : Loc.T("fm.nobackup"), n > 0 ? ToastKind.Success : ToastKind.Info);
            OnPropertyChanged(nameof(HasBackup));
        });
        PingCommand = new AsyncRelayCommand(PingAsync, () => !string.IsNullOrWhiteSpace(Server) && !Pinging);
        LaunchCommand = new RelayCommand(() =>
        {
            var g = GameLibraryService.All().FirstOrDefault(x => x.Id == "fivem");
            if (g != null) GameLibraryService.Launch(g);
        });
        OpenFolderCommand = new RelayCommand(() => AppConfig.OpenUrl(FiveMService.AppDir));
        GoGamesCommand = new RelayCommand(() => (Application.Current.MainWindow?.DataContext as MainViewModel)?.Navigate("library"));
        GoCheckCommand = new RelayCommand(() => (Application.Current.MainWindow?.DataContext as MainViewModel)?.Navigate("gamecheck"));
    }

    public AsyncRelayCommand CleanCommand { get; }
    public AsyncRelayCommand PresetCommand { get; }
    public RelayCommand RestoreCommand { get; }
    public AsyncRelayCommand PingCommand { get; }
    public RelayCommand LaunchCommand { get; }
    public RelayCommand OpenFolderCommand { get; }
    public RelayCommand GoGamesCommand { get; }
    public RelayCommand GoCheckCommand { get; }

    public bool Installed => FiveMService.Installed;
    public bool NotInstalled => !Installed;
    public string GtaDir => FiveMService.GtaDir ?? Loc.T("fm.gta.notfound");
    public string SettingsInfo => FiveMService.SettingsFiles().Count == 0 ? Loc.T("fm.nosettings") : string.Join("\n", FiveMService.SettingsFiles());
    public bool HasBackup => FiveMService.HasBackup();
    private bool _busy; public bool IsBusy { get => _busy; set { Set(ref _busy, value); System.Windows.Input.CommandManager.InvalidateRequerySuggested(); } }
    private string _totalText = "—"; public string TotalText { get => _totalText; set => Set(ref _totalText, value); }

    // ---------------- comutatoare Windows ----------------
    private bool _gpu; public bool GpuPref { get => _gpu; set { if (!Set(ref _gpu, value)) return; try { FiveMService.SetGpuPref(value); HistoryService.RecordOther("fivem", Loc.T(value ? "fm.hist.gpu.on" : "fm.hist.gpu.off")); } catch (Exception ex) { Toast.Show(ex.Message, ToastKind.Error); } } }
    private bool _fso; public bool Fso { get => _fso; set { if (!Set(ref _fso, value)) return; try { FiveMService.SetFsoOff(value); HistoryService.RecordOther("fivem", Loc.T(value ? "fm.hist.fso.on" : "fm.hist.fso.off")); } catch (Exception ex) { Toast.Show(ex.Message, ToastKind.Error); } } }
    public bool Priority
    {
        get => GameLibraryService.ProfileFor("fivem").HighPriority;
        set { var p = GameLibraryService.ProfileFor("fivem"); p.HighPriority = value; GameLibraryService.SaveProfile("fivem", p); OnPropertyChanged(); }
    }
    public bool PCores
    {
        get => GameLibraryService.ProfileFor("fivem").PCoresOnly;
        set { var p = GameLibraryService.ProfileFor("fivem"); p.PCoresOnly = value; GameLibraryService.SaveProfile("fivem", p); OnPropertyChanged(); }
    }
    public bool Hybrid => CpuTopology.IsHybrid;

    // ---------------- ping ----------------
    public string Server { get => Settings.Current.FiveMServer ?? ""; set { Settings.Current.FiveMServer = value; Settings.Save(); OnPropertyChanged(); System.Windows.Input.CommandManager.InvalidateRequerySuggested(); } }
    private bool _pinging; public bool Pinging { get => _pinging; set { Set(ref _pinging, value); System.Windows.Input.CommandManager.InvalidateRequerySuggested(); } }
    private FiveMServerInfo _ping; public FiveMServerInfo PingResult { get => _ping; set { Set(ref _ping, value); OnPropertyChanged(nameof(HasPing)); OnPropertyChanged(nameof(PingLevel)); OnPropertyChanged(nameof(PingVerdict)); } }
    public bool HasPing => PingResult != null;
    public string PingLevel => PingResult == null ? "ok" : PingResult.Lost > 1 || PingResult.PingMs > 90 ? "bad" : PingResult.PingMs > 50 || PingResult.JitterMs > 10 ? "warn" : "ok";
    public string PingVerdict => PingResult == null ? "" : Loc.T("fm.ping.v." + PingLevel);

    private bool _loaded;
    public void OnActivated()
    {
        if (!_loaded)
        {
            _loaded = true;
            foreach (var f in FiveMService.CacheFolders()) Folders.Add(f);
        }
        _ = RefreshAsync();
    }

    private async Task RefreshAsync()
    {
        var (gpu, fso) = await Task.Run(() => (FiveMService.GpuPrefOn(), FiveMService.FsoOff()));
        _gpu = gpu; _fso = fso; OnPropertyChanged(nameof(GpuPref)); OnPropertyChanged(nameof(Fso));
        foreach (var f in Folders) f.Size = await Task.Run(() => FiveMService.SizeOf(f.Path));
        TotalText = Fmt.Bytes(Folders.Sum(f => f.Size));
        OnPropertyChanged(nameof(HasBackup)); OnPropertyChanged(nameof(SettingsInfo));
    }

    private async Task CleanAsync()
    {
        if (FiveMService.Running) { Toast.Show(Loc.T("fm.closefirst"), ToastKind.Warning); return; }
        var sel = Folders.Where(f => f.IsChecked).ToList();
        if (sel.Count == 0) return;
        if (!ConfirmDialog.Show(Loc.T("fm.clean.title"), Loc.T("fm.clean.msg"), Loc.T("fm.clean"))) return;
        IsBusy = true;
        long freed = await Task.Run(() => FiveMService.Clean(sel));
        HistoryService.RecordOther("fivem", Loc.F("fm.hist.clean", Fmt.Bytes(freed)));
        Toast.Show(Loc.F("fm.cleaned", Fmt.Bytes(freed)), ToastKind.Success);
        IsBusy = false;
        await RefreshAsync();
    }

    private async Task PingAsync()
    {
        Pinging = true;
        try { PingResult = await FiveMService.PingServerAsync(Server); }
        catch (Exception ex) { Toast.Show(ex.Message, ToastKind.Error); }
        finally { Pinging = false; }
    }
}
