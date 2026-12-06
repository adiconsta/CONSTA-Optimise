using System.Collections.ObjectModel;
using System.Windows;
using ConstaOptimise.Core;
using ConstaOptimise.Services;
using ConstaOptimise.Views;

namespace ConstaOptimise.ViewModels;

public sealed class HistoryRow : ObservableObject
{
    public HistoryEntry E { get; init; }
    public string Title
    {
        get
        {
            if (E.Kind == "tweak")
            {
                string name = Loc.T($"tw.{E.TweakId}.n");
                return Loc.F(E.Value ? "hist.on" : "hist.off", name);
            }
            if (E.Kind == "app") return Loc.F("hist.app", E.Label);
            return E.Label;
        }
    }
    public string Icon => E.Kind == "app" ? "" : E.Value ? "" : "";
    public string Time => E.When.ToString("HH:mm");
    public string SourceText => Loc.T("hist.src." + E.Source);
    public bool CanUndo => HistoryService.CanUndo(E);
    public bool Undone => E.Undone;
    public void Refresh() { OnPropertyChanged(nameof(CanUndo)); OnPropertyChanged(nameof(Undone)); }
}

public sealed class HistoryDay
{
    public string Title { get; init; }
    public ObservableCollection<HistoryRow> Rows { get; } = new();
}

public sealed class HistoryViewModel : ObservableObject, IPageActivated
{
    public ObservableCollection<HistoryDay> Days { get; } = new();
    private bool _isEmpty = true; public bool IsEmpty { get => _isEmpty; set => Set(ref _isEmpty, value); }
    private string _summary; public string Summary { get => _summary; set => Set(ref _summary, value); }

    public HistoryViewModel()
    {
        UndoCommand = new AsyncRelayCommand(async p =>
        {
            if (p is not HistoryRow r) return;
            bool ok = await Task.Run(() => HistoryService.Undo(r.E));
            Toast.Show(ok ? Loc.F("hist.undone", r.Title) : Loc.T("hist.undofail"), ok ? ToastKind.Success : ToastKind.Error);
            Load();
        });
        UndoDayCommand = new AsyncRelayCommand(async p =>
        {
            if (p is not HistoryDay d) return;
            var rows = d.Rows.Where(r => r.CanUndo).ToList();
            if (rows.Count == 0) return;
            if (!ConfirmDialog.Show(Loc.T("hist.undoday.title"), Loc.F("hist.undoday.msg", rows.Count, d.Title), Loc.T("hist.undo"))) return;
            int n = await Task.Run(() => rows.Count(r => HistoryService.Undo(r.E)));
            Toast.Show(Loc.F("hist.undoday.done", n), ToastKind.Success);
            Load();
        });
        RestoreCommand = new RelayCommand(() => { try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("rstrui.exe") { UseShellExecute = true }); } catch { } });
        ClearCommand = new RelayCommand(() =>
        {
            if (!ConfirmDialog.Show(Loc.T("hist.clear.title"), Loc.T("hist.clear.msg"), Loc.T("hist.clear"))) return;
            HistoryService.Clear(); Load();
        });
        HistoryService.Changed += () => Application.Current?.Dispatcher.InvokeAsync(Load);
    }

    public AsyncRelayCommand UndoCommand { get; }
    public AsyncRelayCommand UndoDayCommand { get; }
    public RelayCommand RestoreCommand { get; }
    public RelayCommand ClearCommand { get; }

    public void OnActivated() => Load();

    private void Load()
    {
        Days.Clear();
        var all = HistoryService.All;
        foreach (var g in all.GroupBy(e => e.When.Date))
        {
            string title = g.Key == DateTime.Today ? Loc.T("hist.today") : g.Key == DateTime.Today.AddDays(-1) ? Loc.T("hist.yesterday") : g.Key.ToString("dd.MM.yyyy");
            var day = new HistoryDay { Title = title };
            foreach (var e in g) day.Rows.Add(new HistoryRow { E = e });
            Days.Add(day);
        }
        IsEmpty = all.Count == 0;
        Summary = Loc.F("hist.summary", all.Count, all.Count(e => HistoryService.CanUndo(e)));
    }
}
