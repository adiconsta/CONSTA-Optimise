using System.Collections.ObjectModel;
using ConstaOptimise.Core;
using ConstaOptimise.Services;
using ConstaOptimise.Views;

namespace ConstaOptimise.ViewModels;

public sealed class BoostViewModel : ObservableObject, IPageActivated
{
    public ObservableCollection<TweakItem> Tweaks { get; } = new(TweakCatalog.In(TweakCategory.Fps));
    public ObservableCollection<ProcessItem> Processes { get; } = new();

    public BoostViewModel()
    {
        BoostAllCommand = new AsyncRelayCommand(BoostAllAsync);
        FreeRamCommand = new AsyncRelayCommand(FreeRamAsync);
        FlushDnsCommand = new AsyncRelayCommand(async () => { await Task.Run(BoostService.FlushDns); Toast.Show(Loc.T("boost.dnsdone"), ToastKind.Success); });
        RefreshCommand = new AsyncRelayCommand(LoadProcessesAsync);
        KillCommand = new AsyncRelayCommand(async p =>
        {
            if (p is not ProcessItem item) return;
            if (!ConfirmDialog.Show(Loc.T("boost.kill.title"), Loc.F("boost.kill.msg", item.Name), Loc.T("boost.kill.ok"))) return;
            int n = await Task.Run(() => BoostService.KillByName(item.Name));
            Toast.Show(n > 0 ? Loc.F("boost.killed", item.Name) : Loc.F("boost.killfail", item.Name), n > 0 ? ToastKind.Success : ToastKind.Warning);
            await LoadProcessesAsync();
        });
    }

    public AsyncRelayCommand BoostAllCommand { get; }
    public AsyncRelayCommand FreeRamCommand { get; }
    public AsyncRelayCommand FlushDnsCommand { get; }
    public AsyncRelayCommand RefreshCommand { get; }
    public AsyncRelayCommand KillCommand { get; }

    private string _ramResult; public string RamResult { get => _ramResult ?? Loc.T("boost.ram.desc"); set => Set(ref _ramResult, value); }
    private int _activeCount; public int ActiveCount { get => _activeCount; set { Set(ref _activeCount, value); OnPropertyChanged(nameof(ActiveText)); } }
    public string ActiveText => Loc.F("boost.active", ActiveCount, Tweaks.Count);

    private bool _hooked;

    public void OnActivated()
    {
        _ = SafetyService.EnsureRestorePointAsync();
        _ = RefreshAsync();
    }

    private async Task RefreshAsync()
    {
        await Task.Run(() => { foreach (var t in Tweaks) t.Refresh(); });
        ActiveCount = Tweaks.Count(t => t.IsOn);
        if (!_hooked)
        {
            _hooked = true;
            foreach (var t in Tweaks) t.PropertyChanged += (_, e) => { if (e.PropertyName == nameof(TweakItem.IsOn)) ActiveCount = Tweaks.Count(x => x.IsOn); };
        }
        await LoadProcessesAsync();
    }

    private async Task LoadProcessesAsync()
    {
        var list = await Task.Run(() => BoostService.Processes(12));
        Processes.Clear();
        foreach (var p in list) Processes.Add(p);
    }

    private async Task FreeRamAsync()
    {
        var (before, after) = await Task.Run(BoostService.FreeRam);
        double diff = before - after;
        RamResult = diff > 50 * 1048576 ? Loc.F("boost.ramresult", Fmt.Bytes(diff), Fmt.Bytes(before), Fmt.Bytes(after)) : Loc.T("boost.ramalready");
        Toast.Show(RamResult, ToastKind.Success);
        await LoadProcessesAsync();
    }

    private async Task BoostAllAsync()
    {
        var todo = TweakCatalog.In(TweakCategory.Fps).Where(t => t.Recommended && !t.IsOn).Select(t => "•  " + t.Name).ToList();
        string list = todo.Count == 0 ? Loc.T("boost.confirm.none") : string.Join("\n", todo);
        if (!ConfirmDialog.Show(Loc.T("boost.confirm.title"), Loc.F("boost.confirm.msg", list), Loc.T("boost.oneclick"))) return;
        await SafetyService.EnsureRestorePointAsync();
        int n = await Task.Run(() => { using (HistoryService.Source("boost")) return TweakCatalog.ApplyRecommended(TweakCategory.Fps); });
        await Task.Run(BoostService.FlushDns);
        await FreeRamAsync();
        ActiveCount = Tweaks.Count(t => t.IsOn);
        Toast.Show(Loc.F("boost.done", n), ToastKind.Success);
    }
}
