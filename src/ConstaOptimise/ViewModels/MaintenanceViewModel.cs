using System.Collections.ObjectModel;
using ConstaOptimise.Core;
using ConstaOptimise.Services;

namespace ConstaOptimise.ViewModels;

public sealed class MaintenanceViewModel : ObservableObject, IPageActivated
{
    private readonly Action<string> _navigate;
    public ObservableCollection<MaintTask> Tasks { get; } = new();
    public ObservableCollection<HealthCheck> Checks { get; } = new();

    public MaintenanceViewModel(Action<string> navigate)
    {
        _navigate = navigate;
        foreach (var t in MaintenanceService.CreateTasks(navigate)) Tasks.Add(t);
        RunCommand = new AsyncRelayCommand(async p =>
        {
            if (p is not MaintTask t || t.Action == null) return;
            t.Busy = true;
            try { await t.Action(); } finally { t.Busy = false; t.Refresh(); UpdateSummary(); }
        });
        MarkCommand = new RelayCommand(p => { if (p is MaintTask t) { MaintenanceService.MarkDone(t.Id); t.Refresh(); UpdateSummary(); } });
        FixCommand = new AsyncRelayCommand(async p => { if (p is HealthCheck h && h.Fix != null) { await h.Fix(); await CheckAsync(); } });
        RecheckCommand = new AsyncRelayCommand(CheckAsync, () => !Checking);
        MaintenanceService.Done += _ => System.Windows.Application.Current?.Dispatcher.InvokeAsync(() => { foreach (var t in Tasks) t.Refresh(); UpdateSummary(); });
        Loc.Changed += UpdateSummary;
    }

    public AsyncRelayCommand RunCommand { get; }
    public RelayCommand MarkCommand { get; }
    public AsyncRelayCommand FixCommand { get; }
    public AsyncRelayCommand RecheckCommand { get; }

    private bool _checking; public bool Checking { get => _checking; set => Set(ref _checking, value); }
    private string _summary; public string Summary { get => _summary; set => Set(ref _summary, value); }
    private string _checkSummary; public string CheckSummary { get => _checkSummary; set => Set(ref _checkSummary, value); }
    private bool _loaded;

    public void OnActivated()
    {
        foreach (var t in Tasks) t.Refresh();
        UpdateSummary();
        if (!_loaded) { _loaded = true; _ = CheckAsync(); }
    }

    private void UpdateSummary()
    {
        int due = Tasks.Count(t => t.IsDue);
        Summary = due == 0 ? Loc.T("mt.allok") : Loc.F("mt.due", due);
    }

    private async Task CheckAsync()
    {
        Checking = true;
        var list = await MaintenanceService.RunChecksAsync(_navigate);
        Checks.Clear(); foreach (var c in list) Checks.Add(c);
        int issues = list.Count(c => c.Level != "ok");
        CheckSummary = issues == 0 ? Loc.T("hc.allok") : Loc.F("hc.issues", issues, list.Count);
        Checking = false;
    }
}
