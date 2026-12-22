using ConstaOptimise.Core;
using ConstaOptimise.Services;
using ConstaOptimise.Views;

namespace ConstaOptimise.ViewModels;

/// <summary>Pagina CONSTA Shaders: blocată fără acces dat de admin; altfel instalare, acordul FiveM pentru ReShade și dezinstalare.</summary>
public sealed class ShadersViewModel : ObservableObject, IPageActivated, IDisposable
{
    public ShadersViewModel()
    {
        InstallCommand = new AsyncRelayCommand(InstallAsync, () => !IsBusy);
        UninstallCommand = new RelayCommand(Uninstall, () => !IsBusy);
        AcceptCommand = new RelayCommand(Accept, () => !IsBusy);
        RequestCommand = new RelayCommand(() => AppConfig.OpenUrl(AppConfig.ApiBase + "/#contact"));
        ShotsCommand = new RelayCommand(() => { Directory.CreateDirectory(ShadersService.ShotsDir); AppConfig.OpenUrl(ShadersService.ShotsDir); });
        LaunchCommand = new RelayCommand(() => { var g = GameLibraryService.All().FirstOrDefault(x => x.Id == "fivem"); if (g != null) GameLibraryService.Launch(g); });
        DumpCommand = new AsyncRelayCommand(DumpAsync, () => !IsBusy);
        FogFilesCommand = new AsyncRelayCommand(FogFilesAsync, () => !IsBusy);
        FogRestoreCommand = new RelayCommand(() => { var e = ConstaOptimise.ClothStudio.TimecycleFog.Remove(); if (e != null) Toast.Show(e, ToastKind.Error); else Toast.Show("Ceața jocului e pusă la loc. Repornește FiveM.", ToastKind.Success); OnPropertyChanged(nameof(FogFilesActive)); OnPropertyChanged(nameof(FogFilesText)); }, () => !IsBusy);
        AccountService.Changed += OnAccount;
        Refresh();
    }

    public AsyncRelayCommand InstallCommand { get; }
    public RelayCommand UninstallCommand { get; }
    public RelayCommand AcceptCommand { get; }
    public RelayCommand RequestCommand { get; }
    public RelayCommand ShotsCommand { get; }
    public RelayCommand LaunchCommand { get; }
    public AsyncRelayCommand DumpCommand { get; }
    public AsyncRelayCommand FogFilesCommand { get; }
    public RelayCommand FogRestoreCommand { get; }
    public bool FogFilesActive => ConstaOptimise.ClothStudio.TimecycleFog.Active;
    public string FogFilesText => FogFilesActive ? "Activ: ceața e scoasă din fișierele de vreme. Repornește FiveM după fiecare schimbare." : "Pune densitatea ceții pe zero direct în fișierele de vreme ale jocului (ca pachetele „No Fog”). Cere repornirea FiveM.";

    private async Task FogFilesAsync()
    {
        IsBusy = true;
        try
        {
            var err = await ConstaOptimise.ClothStudio.TimecycleFog.ApplyAsync(0f, new Progress<string>(s => Progress = s));
            if (err != null) Toast.Show(err, ToastKind.Error); else Toast.Show("Ceața e scoasă din fișierele jocului. Pornește FiveM din nou.", ToastKind.Success);
        }
        catch (Exception ex) { Toast.Show(ex.Message, ToastKind.Error); }
        finally { Progress = null; IsBusy = false; OnPropertyChanged(nameof(FogFilesActive)); OnPropertyChanged(nameof(FogFilesText)); }
    }
    public bool CanDump => AccountService.Current?.IsAdmin == true && ConstaOptimise.ClothStudio.GtaShaderDump.Available;

    private async Task DumpAsync()
    {
        IsBusy = true;
        try
        {
            var err = await ConstaOptimise.ClothStudio.GtaShaderDump.RunAsync(new Progress<string>(s => Progress = s));
            if (err != null) Toast.Show(err, ToastKind.Error);
            else { Toast.Show("Analiza e gata: CONSTA-Analiza\\gta-shaders.json.gz", ToastKind.Success); AppConfig.OpenUrl(ConstaOptimise.ClothStudio.GtaShaderDump.OutDir); }
        }
        catch (Exception ex) { Toast.Show(ex.Message, ToastKind.Error); }
        finally { Progress = null; IsBusy = false; }
    }

    private bool _busy; public bool IsBusy { get => _busy; set { Set(ref _busy, value); System.Windows.Input.CommandManager.InvalidateRequerySuggested(); } }
    private string _progress; public string Progress { get => _progress; set => Set(ref _progress, value); }
    public bool HasAccess => ShadersService.CanUse;
    public bool NoAccess => !HasAccess;
    public bool IsAdmin => AccountService.Current?.IsAdmin == true && ShadersService.DevBundleOk;
    private bool _dev; public bool DevMode { get => _dev; set => Set(ref _dev, value); }

    public bool FiveMFound { get; private set; }
    public bool Installed { get; private set; }
    public bool NotInstalled => !Installed;
    public bool AckDone { get; private set; }
    public string AckLine { get; private set; }
    public bool NeedsFirstRun => Installed && !AckDone && AckLine == null;
    public bool NeedsConsent => Installed && !AckDone && AckLine != null;
    public bool Ready => Installed && AckDone;
    public string InstallText => Loc.T(Installed ? "sh.update" : "sh.install");
    public string StatusTitle => !FiveMFound ? Loc.T("sh.st.nofivem") : !Installed ? Loc.T("sh.st.notinstalled") : NeedsFirstRun ? Loc.T("sh.st.firstrun") : NeedsConsent ? Loc.T("sh.st.consent") : Loc.T("sh.st.ready");
    public string StatusBody => !FiveMFound ? Loc.T("sh.st.nofivem.d") : !Installed ? Loc.T("sh.st.notinstalled.d") : NeedsFirstRun ? Loc.T("sh.st.firstrun.d") : NeedsConsent ? Loc.T("sh.st.consent.d") : Loc.T("sh.st.ready.d");
    public string Step1 => Installed ? "✓" : "1";
    public string Step2 => AckDone ? "✓" : "2";
    public bool ReplacedOther => ShadersService.ReplacedOther;

    public void OnActivated() => Refresh();
    private void OnAccount() => System.Windows.Application.Current?.Dispatcher.BeginInvoke(Refresh);

    private void Refresh()
    {
        FiveMFound = ShadersService.FiveMFound;
        Installed = ShadersService.Installed;
        AckLine = Installed ? ShadersService.AckLineFromLogs() : null;
        AckDone = Installed && ShadersService.AckDone();
        if (Installed) DevMode = ShadersService.InstalledDev;
        OnPropertyChanged(null);
    }

    private async Task InstallAsync()
    {
        IsBusy = true;
        try
        {
            var err = await ShadersService.InstallAsync(DevMode, new Progress<string>(s => Progress = s));
            if (err != null) { Toast.Show(err, ToastKind.Error); return; }
            Refresh();
            Toast.Show(Loc.T(AckDone ? "sh.ok.ready" : "sh.ok.installed"), ToastKind.Success);
            if (NeedsConsent) Accept(); // confirmarea FiveM pentru ReShade se face tot din „Reinstalează”
        }
        finally { Progress = null; IsBusy = false; }
    }

    private void Accept()
    {
        if (AckLine == null) { Refresh(); return; }
        if (!ConfirmDialog.Show(Loc.T("sh.ack.title"), Loc.T("sh.ack.msg"), Loc.T("sh.ack.ok"))) return;
        if (ShadersService.FiveMRunning) { Toast.Show(Loc.T("sh.err.running"), ToastKind.Warning); return; }
        try { ShadersService.WriteAck(AckLine); Refresh(); Toast.Show(Loc.T("sh.ok.ready"), ToastKind.Success); }
        catch (Exception ex) { Toast.Show(Loc.F("sh.err.other", ex.Message), ToastKind.Error); }
    }

    private void Uninstall()
    {
        if (!ConfirmDialog.Show(Loc.T("sh.uninstall"), Loc.T("sh.uninstall.msg"), Loc.T("sh.uninstall"))) return;
        var err = ShadersService.Uninstall();
        if (err != null) Toast.Show(err, ToastKind.Error); else Toast.Show(Loc.T("sh.ok.removed"), ToastKind.Success);
        Refresh();
    }

    public void Dispose() => AccountService.Changed -= OnAccount;
}
