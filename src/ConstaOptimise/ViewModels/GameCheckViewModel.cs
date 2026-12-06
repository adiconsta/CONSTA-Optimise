using System.Collections.ObjectModel;
using System.IO;
using ConstaOptimise.Core;
using ConstaOptimise.Services;
using Microsoft.Win32;

namespace ConstaOptimise.ViewModels;

/// <summary>
/// „Verificare jocuri”: găsește automat unde sunt instalate jocurile și unde își țin setările
/// (GTA V Legacy / Enhanced, FiveM Legacy / Enhanced, CS2, VALORANT). Ce nu găsim, utilizatorul alege manual.
/// </summary>
public sealed class GameCheckViewModel : ObservableObject, IPageActivated
{
    private readonly Action<string> _navigate;
    public ObservableCollection<GameTarget> Games { get; } = new();

    public GameCheckViewModel(Action<string> navigate)
    {
        _navigate = navigate;
        RescanCommand = new AsyncRelayCommand(ScanAsync, () => !Scanning);
        PickConfigCommand = new RelayCommand(p => { if (p is GameTarget t) PickConfig(t); });
        PickInstallCommand = new RelayCommand(p => { if (p is GameTarget t) PickInstall(t); });
        ResetCommand = new RelayCommand(p =>
        {
            if (p is not GameTarget t) return;
            GameConfigService.SetManualConfig(t.Id, null);
            GameConfigService.SetManualInstall(t.Id, null);
            _ = RecheckAsync(t);
            Toast.Show(Loc.T("gc.reset.done"), ToastKind.Info);
        });
        OpenFolderCommand = new RelayCommand(p =>
        {
            if (p is not GameTarget t) return;
            string dir = t.HasConfig ? Path.GetDirectoryName(t.ConfigPath) : t.InstallDir;
            if (dir != null && Directory.Exists(dir)) AppConfig.OpenUrl(dir);
        });
        PresetsCommand = new RelayCommand(p =>
        {
            if (p is GameTarget t && t.Id is "gta-legacy" or "fivem-legacy") _navigate?.Invoke("fivem");
        });
        Loc.Changed += () => { foreach (var g in Games) g.RefreshTexts(); OnPropertyChanged(nameof(Summary)); OnPropertyChanged(nameof(GpuText)); };
    }

    public AsyncRelayCommand RescanCommand { get; }
    public RelayCommand PickConfigCommand { get; }
    public RelayCommand PickInstallCommand { get; }
    public RelayCommand ResetCommand { get; }
    public RelayCommand OpenFolderCommand { get; }
    public RelayCommand PresetsCommand { get; }

    private bool _scanning; public bool Scanning { get => _scanning; set { Set(ref _scanning, value); System.Windows.Input.CommandManager.InvalidateRequerySuggested(); } }

    // ---------------- placa video ----------------
    private GpuCaps _gpu; public GpuCaps Gpu { get => _gpu; set { Set(ref _gpu, value); OnPropertyChanged(nameof(GpuText)); OnPropertyChanged(nameof(HasGpu)); } }
    public bool HasGpu => Gpu?.Name != null;
    public string GpuText => Gpu == null ? "" : Gpu.Name == null ? Loc.T("gc.gpu.unknown")
        : Gpu.Dlss ? Loc.T(Gpu.DlssFrameGen ? "gc.gpu.rtxfg" : "gc.gpu.rtx")
        : Gpu.Xess ? Loc.T("gc.gpu.arc") : Loc.T("gc.gpu.fsr");

    public string Summary
    {
        get
        {
            int found = Games.Count(g => g.HasConfig), installed = Games.Count(g => g.Installed);
            return Games.Count == 0 ? "" : Loc.F("gc.summary", found, installed);
        }
    }

    private bool _loaded;
    public void OnActivated()
    {
        if (_loaded) { _ = ScanAsync(); return; }
        _loaded = true;
        foreach (var id in GameConfigService.Ids) Games.Add(GameConfigService.Create(id));
        _ = ScanAsync();
    }

    private async Task ScanAsync()
    {
        Scanning = true;
        try
        {
            Gpu ??= await Task.Run(GameConfigService.Gpu);
            await Task.Run(() => GameLibraryService.All(refresh: true));
            foreach (var g in Games) await Task.Run(() => GameConfigService.Detect(g));
            OnPropertyChanged(nameof(Summary));
        }
        catch (Exception ex) { Toast.Show(Loc.T("err.generic") + ex.Message, ToastKind.Error); }
        finally { Scanning = false; }
    }

    private async Task RecheckAsync(GameTarget t)
    {
        await Task.Run(() => GameConfigService.Detect(t));
        OnPropertyChanged(nameof(Summary));
    }

    private void PickConfig(GameTarget t)
    {
        string start = t.HasConfig ? Path.GetDirectoryName(t.ConfigPath) : t.Id.StartsWith("fivem") ? Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData)
            : t.Id.StartsWith("gta") ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Rockstar Games")
            : t.Id == "valorant" ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "VALORANT") : null;
        string ext = Path.GetExtension(t.ConfigFileName);
        var d = new OpenFileDialog
        {
            Title = Loc.F("gc.pick.config.title", t.Name + (t.HasVariant ? " " + t.Variant : "")),
            Filter = $"{t.ConfigFileName}|{t.ConfigFileName}|{Loc.T("gc.pick.all")} (*{ext})|*{ext}",
        };
        if (start != null && Directory.Exists(start)) d.InitialDirectory = start;
        if (d.ShowDialog() != true) return;
        string err = GameConfigService.ValidateConfig(t.Id, d.FileName);
        if (err != null) { Toast.Show(Loc.F("gc.err.config", t.ConfigFileName) + " " + err, ToastKind.Warning); return; }
        GameConfigService.SetManualConfig(t.Id, d.FileName);
        _ = RecheckAsync(t);
        Toast.Show(Loc.T("gc.saved"), ToastKind.Success);
    }

    private void PickInstall(GameTarget t)
    {
        var d = new OpenFolderDialog { Title = Loc.F("gc.pick.install.title", t.Name + (t.HasVariant ? " " + t.Variant : "")) };
        if (t.HasInstall && Directory.Exists(t.InstallDir)) d.InitialDirectory = t.InstallDir;
        if (d.ShowDialog() != true) return;
        string dir = GameConfigService.ValidateInstall(t, d.FolderName);
        if (dir == null) { Toast.Show(Loc.F("gc.err.install", string.Join(" / ", t.ExeNames.Select(Path.GetFileName))), ToastKind.Warning); return; }
        GameConfigService.SetManualInstall(t.Id, dir);
        _ = RecheckAsync(t);
        Toast.Show(Loc.T("gc.saved"), ToastKind.Success);
    }
}
