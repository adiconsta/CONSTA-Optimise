using System.Collections.ObjectModel;
using ConstaOptimise.Core;
using ConstaOptimise.Services;
using ConstaOptimise.Views;

namespace ConstaOptimise.ViewModels;

public sealed class CleanerViewModel : ObservableObject, IPageActivated
{
    public ObservableCollection<CleanCategory> Categories { get; } = new(CleanerService.CreateCategories());

    public CleanerViewModel()
    {
        ScanCommand = new AsyncRelayCommand(ScanAsync, () => !IsBusy);
        CleanCommand = new AsyncRelayCommand(CleanAsync, () => !IsBusy && Categories.Any(c => c.IsChecked));
        ToggleAllCommand = new RelayCommand(() => { bool all = Categories.All(c => c.IsChecked); foreach (var c in Categories) c.IsChecked = !all; });
        foreach (var c in Categories) c.PropertyChanged += (_, e) => { if (e.PropertyName is nameof(CleanCategory.IsChecked) or nameof(CleanCategory.Size)) UpdateTotal(); };
    }

    public AsyncRelayCommand ScanCommand { get; }
    public AsyncRelayCommand CleanCommand { get; }
    public RelayCommand ToggleAllCommand { get; }

    private bool _isBusy; public bool IsBusy { get => _isBusy; set => Set(ref _isBusy, value); }
    private double _progress; public double Progress { get => _progress; set => Set(ref _progress, value); }
    private string _status; public string Status { get => _status ?? Loc.T("cl.hint"); set => Set(ref _status, value); }
    private string _total = "0 B"; public string Total { get => _total; set => Set(ref _total, value); }
    private string _freedTotal = "0 B"; public string FreedTotal { get => _freedTotal; set => Set(ref _freedTotal, value); }
    private bool _scannedOnce;

    public void OnActivated() { if (!_scannedOnce && !IsBusy) ScanCommand.Execute(null); }

    private void UpdateTotal() => Total = Fmt.Bytes(Categories.Where(c => c.IsChecked && c.Scanned).Sum(c => c.Size));

    private async Task ScanAsync()
    {
        IsBusy = true; _scannedOnce = true; Progress = 0; int i = 0;
        foreach (var c in Categories)
        {
            Status = Loc.F("cl.scanning", c.Name);
            await Task.Run(() => CleanerService.Scan(c));
            Progress = ++i * 100.0 / Categories.Count;
        }
        UpdateTotal();
        long all = Categories.Sum(c => c.Size);
        Status = all == 0 ? Loc.T("cl.nothing") : Loc.F("cl.foundall", Fmt.Bytes(all));
        IsBusy = false;
    }

    private async Task CleanAsync()
    {
        var sel = Categories.Where(c => c.IsChecked).ToList();
        if (!ConfirmDialog.Show(Loc.T("cl.confirm.title"), Loc.F("cl.confirm.msg", sel.Count), Loc.T("cl.cleannow"))) return;
        IsBusy = true; Progress = 0; long freed = 0; int i = 0;
        foreach (var c in sel)
        {
            Status = Loc.F("cl.cleaning", c.Name);
            freed += await Task.Run(() => CleanerService.Clean(c));
            Progress = ++i * 100.0 / sel.Count;
        }
        FreedTotal = Fmt.Bytes(freed); UpdateTotal();
        Status = Loc.F("cl.done", Fmt.Bytes(freed));
        Toast.Show(Loc.F("cl.toast", Fmt.Bytes(freed)), ToastKind.Success);
        MaintenanceService.MarkDone("cleanup");
        IsBusy = false;
    }
}
