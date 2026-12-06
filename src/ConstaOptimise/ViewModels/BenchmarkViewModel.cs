using System.Collections.ObjectModel;
using System.Media;
using System.Windows;
using ConstaOptimise.Core;
using ConstaOptimise.Services;
using ConstaOptimise.Views;

namespace ConstaOptimise.ViewModels;

public sealed class BenchRunVM
{
    public BenchRun R { get; init; }
    public string Game => R.Game;
    public string LabelText => Loc.T("bench." + R.Label);
    public bool IsAfter => R.Label == "after";
    public string When => R.When.ToString("dd.MM.yyyy  HH:mm");
    public string Avg => R.AvgFps.ToString("0");
    public string Low1 => R.Low1.ToString("0");
    public string Low01 => R.Low01.ToString("0");
    public string FrameTime => R.AvgFrameTime.ToString("0.0") + " ms";
}

/// <summary>Un indicator din comparația înainte/după.</summary>
public sealed class BenchDelta
{
    public string Title { get; init; }
    public string Before { get; init; }
    public string After { get; init; }
    public string Delta { get; init; }
    /// <summary>"ok" (mai bine) | "warn" (la fel) | "bad" (mai rău)</summary>
    public string Level { get; init; }
}

public sealed class BenchmarkViewModel : ObservableObject
{
    private readonly List<BenchRun> _runs = BenchmarkService.Load();
    public ObservableCollection<BenchRunVM> Runs { get; } = new();
    public ObservableCollection<BenchDelta> Deltas { get; } = new();
    private CancellationTokenSource _cts;

    public BenchmarkViewModel()
    {
        StartCommand = new AsyncRelayCommand(RunAsync, () => !IsRunning && BenchmarkService.Available);
        CancelCommand = new RelayCommand(() => _cts?.Cancel(), () => IsRunning);
        DeleteCommand = new RelayCommand(p =>
        {
            if (p is not BenchRunVM v) return;
            _runs.RemoveAll(r => r.Id == v.R.Id);
            BenchmarkService.Save(_runs);
            Refresh();
        });
        SceneCommand = new AsyncRelayCommand(RunSceneAsync, () => !IsRunning && BenchmarkService.SceneAvailable);
        GoBoostCommand = new RelayCommand(() => (Application.Current.MainWindow?.DataContext as MainViewModel)?.Navigate("boost"));
        Refresh();
    }

    public AsyncRelayCommand StartCommand { get; }
    public RelayCommand CancelCommand { get; }
    public RelayCommand DeleteCommand { get; }
    public RelayCommand GoBoostCommand { get; }
    public AsyncRelayCommand SceneCommand { get; }

    private bool _extreme; public bool Extreme { get => _extreme; set { Set(ref _extreme, value); OnPropertyChanged(nameof(Normal)); } }
    public bool Normal { get => !_extreme; set { if (value) Extreme = false; } }
    private string _sceneScore; public string SceneScore { get => _sceneScore; set => Set(ref _sceneScore, value); }
    private string _sceneDetail; public string SceneDetail { get => _sceneDetail; set => Set(ref _sceneDetail, value); }

    private async Task RunSceneAsync()
    {
        if (!ConfirmDialog.Show(Loc.T("bench.scene.confirm.title"), Loc.F("bench.scene.confirm.msg", _duration, Loc.T(Extreme ? "bench.q.extreme" : "bench.q.normal"), Loc.T(IsAfter ? "bench.after" : "bench.before")), Loc.T("bench.scene.start"))) return;
        IsRunning = true;
        string label = IsAfter ? "after" : "before";
        try
        {
            Status = Loc.T("bench.scene.running");
            var run = await BenchmarkService.RunSceneAsync(_duration, Extreme, label);
            ((App)Application.Current).ShowFromTray();
            if (run == null) { Status = Loc.T("bench.cancelled"); return; }
            _runs.Insert(0, run);
            BenchmarkService.Save(_runs);
            Refresh();
            ShowScene(run);
            _ = SubmitAsync(run);
            Status = Loc.F("bench.result", run.Game, run.AvgFps.ToString("0"), run.Low1.ToString("0"));
            Toast.Show(Loc.F("bench.scene.done", BenchmarkService.Score(run)), ToastKind.Success);
            if (!IsAfter) IsAfter = true;
        }
        catch (Exception ex) { Status = Loc.T("bench.failed") + " " + ex.Message; Toast.Show(Status, ToastKind.Error); }
        finally { IsRunning = false; }
    }

    public ObservableCollection<LeaderRow> Leaders { get; } = new();
    public ObservableCollection<GpuBar> GpuBars { get; } = new();
    private bool _hasLeader; public bool HasLeader { get => _hasLeader; set => Set(ref _hasLeader, value); }
    private string _leaderText; public string LeaderText { get => _leaderText; set => Set(ref _leaderText, value); }
    public RelayCommand OpenLeaderboardCommand => new(() => AppConfig.OpenUrl(AppConfig.ApiBase + "/clasament"));

    private async Task SubmitAsync(BenchRun run)
    {
        var lr = await BenchmarkService.SubmitAsync(run);
        if (lr == null) return;
        Leaders.Clear(); foreach (var x in lr.Top) Leaders.Add(x);
        GpuBars.Clear(); foreach (var g in lr.Gpus) GpuBars.Add(g);
        LeaderText = lr.SameCount > 1 ? Loc.F("lb.pct", 100 - lr.Percentile <= 0 ? 1 : 100 - lr.Percentile, lr.Gpu, lr.SameCount, lr.RankAll, lr.TotalAll)
                                      : Loc.F("lb.first", lr.Gpu, lr.RankAll, lr.TotalAll);
        HasLeader = true;
    }

    private void ShowScene(BenchRun r)
    {
        SceneScore = BenchmarkService.Score(r).ToString("N0");
        SceneDetail = Loc.F("bench.scene.detail", r.AvgFps.ToString("0"), r.Low1.ToString("0"), r.Game);
    }

    public bool ToolMissing => !BenchmarkService.Available;

    // ---------------- setări captură ----------------
    private bool _isAfter; public bool IsAfter { get => _isAfter; set { Set(ref _isAfter, value); OnPropertyChanged(nameof(IsBefore)); } }
    public bool IsBefore { get => !_isAfter; set { if (value) IsAfter = false; } }
    private int _duration = 60;
    public bool D30 { get => _duration == 30; set { if (value) { _duration = 30; OnPropertyChanged(nameof(D60)); OnPropertyChanged(nameof(D90)); } } }
    public bool D60 { get => _duration == 60; set { if (value) { _duration = 60; OnPropertyChanged(nameof(D30)); OnPropertyChanged(nameof(D90)); } } }
    public bool D90 { get => _duration == 90; set { if (value) { _duration = 90; OnPropertyChanged(nameof(D30)); OnPropertyChanged(nameof(D60)); } } }

    // ---------------- stare ----------------
    private bool _isRunning; public bool IsRunning { get => _isRunning; set { Set(ref _isRunning, value); System.Windows.Input.CommandManager.InvalidateRequerySuggested(); } }
    private string _status; public string Status { get => _status ?? Loc.T("bench.ready"); set => Set(ref _status, value); }
    private double _progress; public double Progress { get => _progress; set => Set(ref _progress, value); }
    private string _countdown; public string Countdown { get => _countdown; set => Set(ref _countdown, value); }

    // ---------------- comparație ----------------
    private bool _hasCompare; public bool HasCompare { get => _hasCompare; set => Set(ref _hasCompare, value); }
    private string _compareTitle; public string CompareTitle { get => _compareTitle; set => Set(ref _compareTitle, value); }
    private string _headline; public string Headline { get => _headline; set => Set(ref _headline, value); }
    private double[] _beforeSeries; public double[] BeforeSeries { get => _beforeSeries; set => Set(ref _beforeSeries, value); }
    private double[] _afterSeries; public double[] AfterSeries { get => _afterSeries; set => Set(ref _afterSeries, value); }
    private double _seriesMax = 100; public double SeriesMax { get => _seriesMax; set => Set(ref _seriesMax, value); }
    private bool _hasRuns; public bool HasRuns { get => _hasRuns; set => Set(ref _hasRuns, value); }

    private async Task RunAsync()
    {
        IsRunning = true;
        _cts = new CancellationTokenSource();
        string label = IsAfter ? "after" : "before";
        try
        {
            for (int i = 10; i > 0; i--)
            {
                Countdown = i.ToString();
                Status = Loc.T("bench.switch");
                await Task.Delay(1000, _cts.Token);
            }
            Countdown = null;
            SystemSounds.Asterisk.Play();
            Status = Loc.F("bench.capturing", _duration);
            var prog = new Progress<double>(p => { Progress = p; Status = Loc.F("bench.capturing", Math.Max(0, (int)Math.Ceiling(_duration * (1 - p)))); });
            var run = await BenchmarkService.CaptureAsync(_duration, label, prog, _cts.Token);
            SystemSounds.Exclamation.Play();
            if (run == null)
            {
                Status = Loc.T("bench.nogame");
                Toast.Show(Loc.T("bench.nogame"), ToastKind.Warning);
                return;
            }
            _runs.Insert(0, run);
            BenchmarkService.Save(_runs);
            Refresh();
            Status = Loc.F("bench.result", run.Game, run.AvgFps.ToString("0"), run.Low1.ToString("0"));
            Toast.Show(Status, ToastKind.Success);
            ((App)Application.Current).ShowFromTray();
            if (!IsAfter) IsAfter = true; // următorul pas firesc: optimizezi, apoi testezi „după”
        }
        catch (OperationCanceledException) { Status = Loc.T("bench.cancelled"); }
        catch (Exception ex) { Status = Loc.T("bench.failed") + " " + ex.Message; Toast.Show(Status, ToastKind.Error); }
        finally { IsRunning = false; Countdown = null; Progress = 0; }
    }

    private static string Pct(double before, double after, bool lowerIsBetter = false)
    {
        if (before <= 0) return "—";
        double d = (after - before) / before * 100;
        if (lowerIsBetter) d = -d;
        return (d >= 0 ? "+" : "") + d.ToString("0.#") + "%";
    }

    private static string Level(double before, double after, bool lowerIsBetter = false)
    {
        double d = before > 0 ? (after - before) / before * 100 : 0;
        if (lowerIsBetter) d = -d;
        return d >= 2 ? "ok" : d <= -2 ? "bad" : "warn";
    }

    private void Refresh()
    {
        Runs.Clear();
        foreach (var r in _runs) Runs.Add(new BenchRunVM { R = r });
        HasRuns = _runs.Count > 0;
        var lastScene = _runs.FirstOrDefault(r => r.Game?.StartsWith("CONSTA Bench") == true);
        if (lastScene != null) ShowScene(lastScene);

        // comparația: cel mai recent „după” și cel mai recent „înainte” pentru același joc
        var after = _runs.FirstOrDefault(r => r.Label == "after");
        var before = after == null ? null : _runs.FirstOrDefault(r => r.Label == "before" && r.Game == after.Game && r.When < after.When)
                                          ?? _runs.FirstOrDefault(r => r.Label == "before" && r.Game == after.Game);
        Deltas.Clear();
        HasCompare = after != null && before != null;
        if (!HasCompare) return;

        CompareTitle = Loc.F("bench.compare.title", after.Game);
        Deltas.Add(new BenchDelta { Title = Loc.T("bench.avg"), Before = before.AvgFps.ToString("0"), After = after.AvgFps.ToString("0"), Delta = Pct(before.AvgFps, after.AvgFps), Level = Level(before.AvgFps, after.AvgFps) });
        Deltas.Add(new BenchDelta { Title = Loc.T("bench.low1"), Before = before.Low1.ToString("0"), After = after.Low1.ToString("0"), Delta = Pct(before.Low1, after.Low1), Level = Level(before.Low1, after.Low1) });
        Deltas.Add(new BenchDelta { Title = Loc.T("bench.low01"), Before = before.Low01.ToString("0"), After = after.Low01.ToString("0"), Delta = Pct(before.Low01, after.Low01), Level = Level(before.Low01, after.Low01) });
        Deltas.Add(new BenchDelta { Title = Loc.T("bench.ft"), Before = before.AvgFrameTime.ToString("0.0"), After = after.AvgFrameTime.ToString("0.0"), Delta = Pct(before.AvgFrameTime, after.AvgFrameTime, true), Level = Level(before.AvgFrameTime, after.AvgFrameTime, true) });

        double d = before.AvgFps > 0 ? (after.AvgFps - before.AvgFps) / before.AvgFps * 100 : 0;
        double dl = before.Low1 > 0 ? (after.Low1 - before.Low1) / before.Low1 * 100 : 0;
        Headline = d >= 2 || dl >= 2 ? Loc.F("bench.headline.up", d.ToString("+0.#;-0.#"), dl.ToString("+0.#;-0.#"))
                 : d <= -2 ? Loc.T("bench.headline.down") : Loc.T("bench.headline.same");

        BeforeSeries = before.FpsSeries; AfterSeries = after.FpsSeries;
        SeriesMax = Math.Max(30, Math.Max(before.FpsSeries.DefaultIfEmpty(0).Max(), after.FpsSeries.DefaultIfEmpty(0).Max()) * 1.1);
    }
}
