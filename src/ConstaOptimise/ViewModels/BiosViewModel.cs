using System.Collections.ObjectModel;
using ConstaOptimise.Core;
using ConstaOptimise.Services;
using ConstaOptimise.Views;

namespace ConstaOptimise.ViewModels;

public sealed class BiosViewModel : ObservableObject, IPageActivated
{
    public ObservableCollection<BiosCheck> Checks { get; } = new();
    private BiosReport _report; public BiosReport Report { get => _report; set => Set(ref _report, value); }
    private bool _loading; public bool IsLoading { get => _loading; set => Set(ref _loading, value); }
    private string _summary; public string Summary { get => _summary; set => Set(ref _summary, value); }

    public BiosViewModel()
    {
        RefreshCommand = new AsyncRelayCommand(LoadAsync);
        RestartCommand = new RelayCommand(() =>
        {
            if (!ConfirmDialog.Show(Loc.T("bios.restart.title"), Loc.T("bios.restart.msg"), Loc.T("bios.restart"))) return;
            try { BiosService.RestartToBios(); } catch (Exception ex) { Toast.Show(ex.Message, ToastKind.Error); }
        });
    }

    public AsyncRelayCommand RefreshCommand { get; }
    public RelayCommand RestartCommand { get; }

    private bool _loaded;
    public void OnActivated() { if (!_loaded) _ = LoadAsync(); }

    private async Task LoadAsync()
    {
        IsLoading = true;
        var r = await Task.Run(BiosService.Run);
        Report = r;
        Checks.Clear();
        foreach (var c in r.Checks.OrderBy(c => c.Level switch { "bad" => 0, "warn" => 1, "info" => 2, _ => 3 })) Checks.Add(c);
        int issues = r.Checks.Count(c => c.Level is "bad" or "warn");
        Summary = issues == 0 ? Loc.T("bios.allgood") : (issues == 1 ? Loc.T("bios.issue1") : Loc.F("bios.issues", issues));
        _loaded = true;
        IsLoading = false;
    }
}
