using System.Collections.ObjectModel;
using ConstaOptimise.Core;
using ConstaOptimise.Services;
using ConstaOptimise.Views;
using Microsoft.Win32;

namespace ConstaOptimise.ViewModels;

public sealed class ToolsViewModel : ObservableObject, IPageActivated, IDisposable
{
    public ObservableCollection<ProcessItem> Processes { get; } = new();
    public ObservableCollection<InfoItem> OsInfo { get; } = new();
    public ObservableCollection<FileEntry> LargeFiles { get; } = new();
    private CancellationTokenSource _scanCts;
    private System.Windows.Threading.DispatcherTimer _timer;
    public void Dispose() => _timer?.Stop();

    public ToolsViewModel()
    {
        SelectCommand = new RelayCommand(p => Tab = p as string ?? "processes");
        KillCommand = new AsyncRelayCommand(async p =>
        {
            if (p is not ProcessItem i || !ConfirmDialog.Show(Loc.T("boost.kill.title"), Loc.F("boost.kill.msg", i.Name), Loc.T("boost.kill.ok"))) return;
            int n = await Task.Run(() => BoostService.KillByName(i.Name));
            Toast.Show(n > 0 ? Loc.F("boost.killed", i.Name) : Loc.F("boost.killfail", i.Name), n > 0 ? ToastKind.Success : ToastKind.Warning);
        });
        RevealKeyCommand = new AsyncRelayCommand(async () => { ProductKey = await Task.Run(ToolsService.ProductKey) ?? Loc.T("os.nokey"); KeyRevealed = true; });
        CopyKeyCommand = new RelayCommand(() => { try { System.Windows.Clipboard.SetText(ProductKey ?? ""); Toast.Show(Loc.T("common.copied"), ToastKind.Success); } catch { } });
        ScanCommand = new AsyncRelayCommand(ScanLargeAsync);
        CancelScanCommand = new RelayCommand(() => _scanCts?.Cancel());
        BrowseCommand = new RelayCommand(() =>
        {
            var d = new OpenFolderDialog { InitialDirectory = ScanRoot };
            if (d.ShowDialog() == true) ScanRoot = d.FolderName;
        });
        OpenFileCommand = new RelayCommand(p => { if (p is FileEntry f) ToolsService.ShowInExplorer(f.Path); });
        RecycleFileCommand = new RelayCommand(p =>
        {
            if (p is not FileEntry f || !ConfirmDialog.Show(Loc.T("tools.recycle"), Loc.F("tools.recycle.msg", f.Name, f.SizeText), Loc.T("tools.recycle"))) return;
            if (ToolsService.Recycle(f.Path)) { LargeFiles.Remove(f); Toast.Show(Loc.T("tools.recycled"), ToastKind.Success); }
            else Toast.Show(Loc.T("tools.recyclefail"), ToastKind.Error);
        });
        ShredCommand = new AsyncRelayCommand(async () =>
        {
            var d = new OpenFileDialog { Multiselect = true, Title = Loc.T("tools.shred.pick") };
            if (d.ShowDialog() != true) return;
            if (!ConfirmDialog.Show(Loc.T("tools.shred"), Loc.F("tools.shred.msg", d.FileNames.Length), Loc.T("tools.shred.ok"))) return;
            int n = await ToolsService.ShredAsync(d.FileNames);
            Toast.Show(Loc.F("tools.shredded", n), ToastKind.Success);
        });
        TracesCommand = new AsyncRelayCommand(async () =>
        {
            int n = await ToolsService.ClearTracesAsync();
            Toast.Show(Loc.F("tools.traces.done", n), ToastKind.Success);
        });
    }

    public RelayCommand SelectCommand { get; }
    public AsyncRelayCommand KillCommand { get; }
    public AsyncRelayCommand RevealKeyCommand { get; }
    public RelayCommand CopyKeyCommand { get; }
    public AsyncRelayCommand ScanCommand { get; }
    public RelayCommand CancelScanCommand { get; }
    public RelayCommand BrowseCommand { get; }
    public RelayCommand OpenFileCommand { get; }
    public RelayCommand RecycleFileCommand { get; }
    public AsyncRelayCommand ShredCommand { get; }
    public AsyncRelayCommand TracesCommand { get; }

    private string _tab = "processes";
    public string Tab
    {
        get => _tab;
        set
        {
            if (!Set(ref _tab, value)) return;
            foreach (var n in new[] { nameof(IsProcesses), nameof(IsSystem), nameof(IsFiles), nameof(IsPrivacy) }) OnPropertyChanged(n);
            OnTab();
        }
    }
    public bool IsProcesses { get => Tab == "processes"; set { if (value) Tab = "processes"; } }
    public bool IsSystem { get => Tab == "system"; set { if (value) Tab = "system"; } }
    public bool IsFiles { get => Tab == "files"; set { if (value) Tab = "files"; } }
    public bool IsPrivacy { get => Tab == "privacy"; set { if (value) Tab = "privacy"; } }

    private string _productKey; public string ProductKey { get => _productKey; set => Set(ref _productKey, value); }
    private bool _keyRevealed; public bool KeyRevealed { get => _keyRevealed; set => Set(ref _keyRevealed, value); }
    private string _scanRoot = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile); public string ScanRoot { get => _scanRoot; set => Set(ref _scanRoot, value); }
    private bool _scanning; public bool Scanning { get => _scanning; set => Set(ref _scanning, value); }
    private string _scanStatus; public string ScanStatus { get => _scanStatus; set => Set(ref _scanStatus, value); }
    private bool _osLoaded;

    public void OnActivated()
    {
        if (_timer == null)
        {
            _timer = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromSeconds(3) };
            _timer.Tick += async (_, _) => { if (IsProcesses) await LoadProcessesAsync(); };
        }
        _timer.Start();
        OnTab();
    }

    private async void OnTab()
    {
        if (IsProcesses) await LoadProcessesAsync();
        if (IsSystem && !_osLoaded)
        {
            _osLoaded = true;
            foreach (var i in await ToolsService.OsInfoAsync()) OsInfo.Add(i);
        }
    }

    private bool _loadingProcs;
    private async Task LoadProcessesAsync()
    {
        if (_loadingProcs) return;
        _loadingProcs = true;
        var list = await Task.Run(() => BoostService.Processes(40));
        Processes.Clear(); foreach (var p in list) Processes.Add(p);
        _loadingProcs = false;
    }

    private async Task ScanLargeAsync()
    {
        _scanCts = new CancellationTokenSource();
        Scanning = true; LargeFiles.Clear(); ScanStatus = Loc.T("tools.scanning");
        var progress = new Progress<string>(d => ScanStatus = d);
        try
        {
            var list = await ToolsService.LargeFilesAsync(ScanRoot, 100L * 1048576, progress, _scanCts.Token);
            foreach (var f in list) LargeFiles.Add(f);
            ScanStatus = Loc.F("tools.scanresult", list.Count, Fmt.Bytes(list.Sum(f => f.Size)));
        }
        catch (OperationCanceledException) { ScanStatus = Loc.T("tools.cancelled"); }
        Scanning = false;
    }
}
