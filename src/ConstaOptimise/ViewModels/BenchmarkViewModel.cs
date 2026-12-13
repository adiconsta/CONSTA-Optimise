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
    /// <summary>Lățimea relativă a barelor (0..1) pentru etape.</summary>
    public double BeforeFrac { get; init; }
    public double AfterFrac { get; init; }
    /// <summary>Diferența în procente (pozitiv = mai bine).</summary>
    public double Value { get; init; }
    /// <summary>Pragul de zgomot pentru această etapă (%).</summary>
    public double Threshold { get; init; } = 3;
}

/// <summary>O etapă a testului complet, cu descrierea și ultimul rezultat.</summary>
public sealed class StageRow
{
    public string Index { get; init; }
    public string Title { get; init; }
    public string Desc { get; init; }
    public string Load { get; init; }
    public string Result { get; init; }
    public bool HasResult => !string.IsNullOrEmpty(Result);
}

/// <summary>Un joc pe care îl poți testa ghidat, pe etape.</summary>
public sealed class GameChoice
{
    public string Id { get; init; }
    public string Name { get; init; }
    public override string ToString() => Name;
}

public sealed class BenchmarkViewModel : ObservableObject, IPageActivated
{
    private readonly List<BenchRun> _runs = BenchmarkService.Load();
    public ObservableCollection<BenchRunVM> Runs { get; } = new();
    public ObservableCollection<BenchDelta> Deltas { get; } = new();
    public ObservableCollection<BenchDelta> StageDeltas { get; } = new();
    public ObservableCollection<FairItem> Fair { get; } = new();
    public ObservableCollection<string> Changes { get; } = new();
    public ObservableCollection<FairItem> PreChecks { get; } = new();
    public ObservableCollection<StageRow> FullStages { get; } = new();
    public ObservableCollection<StageRow> GameStages { get; } = new();
    public ObservableCollection<AuditItem> AuditItems { get; } = new();
    public List<GameChoice> GameChoices { get; } = new()
    {
        new() { Id = "fivem", Name = "FiveM" }, new() { Id = "gta", Name = "GTA V" }, new() { Id = "cs2", Name = "Counter-Strike 2" },
        new() { Id = "valorant", Name = "VALORANT" }, new() { Id = "other", Name = Loc.T("bench.g.other") },
    };
    private CancellationTokenSource _cts;
    private BenchRun _cmpBefore, _cmpAfter;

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
        FullCommand = new AsyncRelayCommand(RunFullAsync, () => !IsRunning && BenchmarkService.SceneAvailable);
        GoBoostCommand = new RelayCommand(() => Nav("boost"));
        GoPresetsCommand = new RelayCommand(() => Nav("gamecheck"));
        GoCheckCommand = new RelayCommand(() => Nav("gamecheck"));
        SaveCardCommand = new RelayCommand(SaveCard, () => HasCompare);
        BoostCommand = new AsyncRelayCommand(RunBoostAsync, () => !IsRunning && BenchmarkService.SceneAvailable);
        RestartTestCommand = new AsyncRelayCommand(StartRestartTestAsync, () => !IsRunning && BenchmarkService.SceneAvailable);
        GameAbCommand = new AsyncRelayCommand(RunGameAbAsync, () => !IsRunning);
        _ = Task.Run(() => { var c = BenchFairness.Capture(); var g = GameConfigService.Gpu(); return (c, g); }).ContinueWith(t =>
        {
            if (t.IsFaulted) return;
            _screen = (t.Result.c.Width, t.Result.c.Height); _gpuName = t.Result.g?.Name;
            OnPropertyChanged(nameof(PresetText));
        }, TaskScheduler.FromCurrentSynchronizationContext());
        _game = GameChoices[0];
        BuildFullStages();
        BuildGameStages();
        Refresh();
        // ai făcut deja „înainte” și încă nu „după”: următorul test e cel de după
        _isAfter = StepNow is 2 or 3;
    }

    private static void Nav(string key) => (Application.Current.MainWindow?.DataContext as MainViewModel)?.Navigate(key);

    public AsyncRelayCommand StartCommand { get; }
    public RelayCommand CancelCommand { get; }
    public RelayCommand DeleteCommand { get; }
    public RelayCommand GoBoostCommand { get; }
    public RelayCommand GoCheckCommand { get; }
    public RelayCommand SaveCardCommand { get; }
    public AsyncRelayCommand BoostCommand { get; }

    // ---------------- nivelul testului (ca la 3DMark: rezoluție fixă, aleasă după placa video) ----------------
    private (int w, int h) _screen; private string _gpuName;
    public BenchPreset AutoPreset => BenchPreset.Auto(_gpuName);
    public BenchPreset Preset => Settings.Current.BenchPreset is "1080p" or "1440p" or "4k" ? BenchPreset.ById(Settings.Current.BenchPreset) : AutoPreset;
    private void SetPreset(string id, bool on)
    {
        if (!on) return;
        Settings.Current.BenchPreset = id; Settings.Save();
        foreach (var n in new[] { nameof(PAuto), nameof(P1080), nameof(P1440), nameof(P4K), nameof(PresetText) }) OnPropertyChanged(n);
    }
    public bool PAuto { get => Settings.Current.BenchPreset is not ("1080p" or "1440p" or "4k"); set => SetPreset("auto", value); }
    public bool P1080 { get => Settings.Current.BenchPreset == "1080p"; set => SetPreset("1080p", value); }
    public bool P1440 { get => Settings.Current.BenchPreset == "1440p"; set => SetPreset("1440p", value); }
    public bool P4K { get => Settings.Current.BenchPreset == "4k"; set => SetPreset("4k", value); }
    public string PresetText => Loc.F(PAuto ? "bench.preset.auto" : "bench.preset.manual",
        _screen.w > 0 ? $"{_screen.w}×{_screen.h}" : "—", _gpuName ?? "—", Preset.Title, $"{Preset.W}×{Preset.H}");

    // ---------------- testul FPS Boost automat (2 etape) ----------------
    private async Task RunBoostAsync()
    {
        await EnsureSceneAsync();
        if (!await HandleHeavyAsync(false)) return;
        if (!ConfirmDialog.Show(Loc.T("boost.ab.title"), Loc.F("boost.ab.msg", Preset.Title, $"{Preset.W}×{Preset.H}", Math.Round(BoostAbTest.EstimatedSeconds / 60.0)), Loc.T("boost.ab.go"))) return;
        IsRunning = true;
        try
        {
            var res = await BoostAbTest.RunAsync(Preset, (n, text) => Status = Loc.F("boost.ab.stage", n) + " · " + text);
            ((App)Application.Current).ShowFromTray();
            if (res == null) { Status = Loc.T("bench.cancelled"); return; }
            _runs.Insert(0, res.Without);
            _runs.Insert(0, res.With);
            BenchmarkService.Save(_runs);
            Refresh();
            Tab = "ba";
            Status = Headline;
            Toast.Show(Loc.F("boost.ab.done", BigDelta), ToastKind.Success);
        }
        catch (Exception ex) { Status = Loc.T("bench.failed") + " " + ex.Message; Toast.Show(Status, ToastKind.Error); }
        finally { IsRunning = false; }
    }

    // ---------------- testul FPS Boost în joc (A-B-B-A, în aceeași sesiune) ----------------
    // Înainte / după în sesiuni diferite înseamnă alți jucători, altă oră, alt loc: zgomot mare. Aici stai în același loc,
    // iar aplicația oprește și pornește FPS Boost singură: fără, cu, cu, fără, câte 20 s. Condițiile sunt aceleași, doar FPS Boost diferă.
    public AsyncRelayCommand GameAbCommand { get; }
    private const int AbSegment = 20, AbSettle = 4;

    private async Task RunGameAbAsync()
    {
        if (!ConfirmDialog.Show(Loc.T("gab.title"), Loc.F("gab.msg", AbSegment, (AbSegment + AbSettle) * 4 / 60 + 1), Loc.T("bench.start"))) return;
        IsRunning = true;
        _cts = new CancellationTokenSource();
        BenchPromptWindow prompt = null;
        var power = BoostService.CapturePower();
        var gm = GameModeService.Instance;
        System.Diagnostics.Process game = null;
        System.Diagnostics.ProcessPriorityClass? prio0 = null;
        BackgroundGuard guard = null;
        try
        {
            prompt = new BenchPromptWindow();
            prompt.Show();
            for (int s = 10; s > 0; s--)
            {
                Countdown = s.ToString(); Status = Loc.T("gab.prep");
                prompt.Set(Loc.T("gab.title"), Loc.T("gab.stand"), Loc.T("gab.stand.d"), s, 0);
                await Task.Delay(1000, _cts.Token);
            }
            Countdown = null;
            // jocul: cel urmărit de Game Mode sau fereastra din față
            int pid = gm.ActivePid;
            if (pid == 0) { Native.GetWindowThreadProcessId(Native.GetForegroundWindow(), out uint fp); pid = (int)fp; }
            try { game = System.Diagnostics.Process.GetProcessById(pid); prio0 = game.PriorityClass; } catch { }
            if (game == null || game.ProcessName.StartsWith("ConstaOptimise", StringComparison.OrdinalIgnoreCase)) { Toast.Show(Loc.T("bench.nogame"), ToastKind.Warning); return; }

            void State(bool boost)
            {
                try { BoostService.SetPerformancePlan(boost); } catch { }
                try { game.PriorityClass = boost ? System.Diagnostics.ProcessPriorityClass.AboveNormal : System.Diagnostics.ProcessPriorityClass.Normal; } catch { }
                gm.SetGuardPaused(!boost);
                guard?.Dispose(); guard = null;
                // dacă Game Mode nu urmărește jocul, paznicul îl pornim noi
                if (boost && gm.ActiveGame == null) { guard = new BackgroundGuard(game.Id, game.ProcessName, null); guard.Start(); }
            }

            var order = new[] { false, true, true, false };
            var runs = new List<BenchRun>();
            for (int i = 0; i < order.Length; i++)
            {
                bool boost = order[i];
                string step = Loc.F("gab.step", i + 1, order.Length), what = Loc.T(boost ? "gab.on" : "gab.off");
                State(boost);
                for (int s = AbSettle; s > 0; s--) { prompt.Set(step, what, Loc.T("gab.stand.d"), s, 0); Status = step + " · " + what; await Task.Delay(1000, _cts.Token); }
                int idx = i;
                var prog = new Progress<double>(p => { Progress = (idx + p) / order.Length; prompt.Set(step + " · " + Loc.T("bench.g.measuring"), what, Loc.T("gab.stand.d"), Math.Max(0, (int)Math.Ceiling(AbSegment * (1 - p))), p); });
                var r = await BenchmarkService.CaptureAsync(AbSegment, boost ? "after" : "before", prog, _cts.Token);
                if (r == null) { Status = Loc.T("bench.nogame"); Toast.Show(Status, ToastKind.Warning); return; }
                if (runs.Count > 0 && r.Game != runs[0].Game) { Status = Loc.T("bench.g.switched"); Toast.Show(Status, ToastKind.Warning); return; }
                runs.Add(r);
            }
            SystemSounds.Exclamation.Play();
            prompt.Close(); prompt = null;
            var before = BoostAbTest.Average(runs[0], runs[3], "before");
            var after = BoostAbTest.Average(runs[1], runs[2], "after");
            string name = runs[0].Game + " · " + Loc.T("gab.tag");
            before.Game = after.Game = name; before.Mode = after.Mode = "game";
            before.When = runs[0].When; after.When = runs[2].When;
            var cond = await Task.Run(BenchFairness.Capture);
            before.Cond = after.Cond = cond;
            after.BoostApplied = new List<string> { TweakCatalog.All.First(t => t.Id == "power").Name, Loc.T("boost.ab.prio"), Loc.T("gm.did.guard") };
            _runs.Insert(0, before);
            _runs.Insert(0, after);
            BenchmarkService.Save(_runs);
            Refresh();
            Tab = "ba";
            Status = Headline;
            ((App)Application.Current).ShowFromTray();
        }
        catch (OperationCanceledException) { Status = Loc.T("bench.cancelled"); }
        catch (Exception ex) { Status = Loc.T("bench.failed") + " " + ex.Message; Toast.Show(Status, ToastKind.Error); }
        finally
        {
            prompt?.Close();
            guard?.Dispose();
            // totul revine cum era: planul, prioritatea jocului, paznicul Game Mode
            try { BoostService.RestorePower(power); } catch { }
            try { if (game != null && prio0.HasValue && !game.HasExited) game.PriorityClass = prio0.Value; } catch { }
            gm.SetGuardPaused(false);
            game?.Dispose();
            IsRunning = false;
        }
    }

    // ---------------- testul cu repornire ----------------
    public AsyncRelayCommand RestartTestCommand { get; }
    public RelayCommand GoPresetsCommand { get; }

    private async Task StartRestartTestAsync()
    {
        if (RestartTest.Pending)
        {
            // un test început și neterminat: îl continuăm (după restart) sau îl anulăm
            if (RestartTest.Rebooted) { await ContinueRestartTestAsync(); return; }
            if (ConfirmDialog.Show(Loc.T("rt.title"), Loc.T("rt.pending"), Loc.T("rt.restart.now"))) RestartPc();
            return;
        }
        bool vbs = await Task.Run(PcCheckService.VbsRunning)
                   && ConfirmDialog.Show(Loc.T("rt.vbs.title"), Loc.T("rt.vbs.msg"), Loc.T("rt.vbs.yes"));
        var list = RestartTest.Candidates(vbs);
        if (list.Count == 0) { Toast.Show(Loc.T("rt.none"), ToastKind.Info); return; }
        await EnsureSceneAsync();
        if (!await HandleHeavyAsync(false)) return;
        string names = string.Join("\n", list.Select(t => "• " + t.Name));
        if (!ConfirmDialog.Show(Loc.T("rt.title"), Loc.F("rt.msg", names, Preset.Title, $"{Preset.W}×{Preset.H}"), Loc.T("rt.go"))) return;
        IsRunning = true;
        try
        {
            var before = await RestartTest.StartAsync(Preset, list, (n, text) => Status = Loc.F("rt.stage", n) + " · " + text);
            ((App)Application.Current).ShowFromTray();
            if (before == null) { Status = Loc.T("bench.cancelled"); return; }
            _runs.Insert(0, before);
            BenchmarkService.Save(_runs);
            Refresh();
            Status = Loc.T("rt.ready");
            if (ConfirmDialog.Show(Loc.T("rt.title"), Loc.T("rt.ready.msg"), Loc.T("rt.restart.now"))) RestartPc();
        }
        catch (Exception ex) { Status = Loc.T("bench.failed") + " " + ex.Message; Toast.Show(Status, ToastKind.Error); }
        finally { IsRunning = false; }
    }

    private static void RestartPc()
    {
        try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("shutdown", "/r /t 5") { CreateNoWindow = true, UseShellExecute = false }); } catch { }
    }

    /// <summary>După restart: rulează „după”, arată comparația și întreabă dacă păstrăm optimizările.</summary>
    public async Task ContinueRestartTestAsync()
    {
        if (!RestartTest.Pending || IsRunning) return;
        await EnsureSceneAsync();
        if (!await HandleHeavyAsync(false)) return;
        var preset = BenchPreset.ById(RestartTest.State.Preset);
        if (!ConfirmDialog.Show(Loc.T("rt.title"), Loc.F("rt.cont.msg", preset.Title), Loc.T("rt.go"))) return;
        IsRunning = true;
        try
        {
            var after = await RestartTest.FinishAsync(preset, (n, text) => Status = Loc.F("rt.stage", n) + " · " + text);
            ((App)Application.Current).ShowFromTray();
            if (after == null) { Status = Loc.T("bench.cancelled"); return; }
            _runs.Insert(0, after);
            BenchmarkService.Save(_runs);
            Refresh();
            Tab = "ba";
            Status = Headline;
            if (ConfirmDialog.Show(Loc.T("rt.keep.title"), Loc.F("rt.keep.msg", BigDelta), Loc.T("rt.keep.yes"), cancelText: Loc.T("rt.keep.no"))) RestartTest.Keep();
            else { await Task.Run(RestartTest.Revert); Toast.Show(Loc.T("rt.reverted"), ToastKind.Info); }
        }
        catch (Exception ex) { Status = Loc.T("bench.failed") + " " + ex.Message; Toast.Show(Status, ToastKind.Error); }
        finally { IsRunning = false; }
    }

    // ---------------- taburile paginii ----------------
    private string _tab = "ba";
    public string Tab { get => _tab; set { Set(ref _tab, value); foreach (var n in new[] { nameof(TabBa), nameof(TabFull), nameof(TabGame), nameof(TabMore) }) OnPropertyChanged(n); } }
    public bool TabBa { get => _tab == "ba"; set { if (value) Tab = "ba"; } }
    public bool TabFull { get => _tab == "full"; set { if (value) Tab = "full"; } }
    public bool TabGame { get => _tab == "game"; set { if (value) Tab = "game"; } }
    public bool TabMore { get => _tab == "more"; set { if (value) Tab = "more"; } }
    private RelayCommand _tabCommand; public RelayCommand TabCommand => _tabCommand ??= new RelayCommand(p => { if (p is string t) Tab = t; });
    public AsyncRelayCommand SceneCommand { get; }
    public AsyncRelayCommand FullCommand { get; }

    public void OnActivated()
    {
        _ = RefreshPreChecksAsync();
        _ = RefreshAuditAsync();
    }

    // ---------------- pașii Before & After ----------------
    private string _step1, _step2, _step3; private int _stepNow = 1;
    public string Step1Text { get => _step1; set => Set(ref _step1, value); }
    public string Step2Text { get => _step2; set => Set(ref _step2, value); }
    public string Step3Text { get => _step3; set => Set(ref _step3, value); }
    public int StepNow { get => _stepNow; set { Set(ref _stepNow, value); OnPropertyChanged(nameof(Step1Done)); OnPropertyChanged(nameof(Step2Done)); OnPropertyChanged(nameof(Step3Done)); } }
    public bool Step1Done => StepNow > 1;
    public bool Step2Done => StepNow > 2;
    public bool Step3Done => StepNow > 3;

    private void UpdateSteps()
    {
        // testul FPS Boost automat: perechea cea mai recentă (fără / cu)
        var with = _runs.FirstOrDefault(r => r.Game == BoostAbTest.GameName && r.Label == "after");
        var without = with == null ? null : _runs.FirstOrDefault(r => r.Game == BoostAbTest.GameName && r.Label == "before" && r.When < with.When);
        Step1Text = without == null ? Loc.T("bench.step1.todo") : Loc.F("bench.step1.done", without.When.ToString("dd.MM HH:mm"), without.AvgFps.ToString("0"));
        Step2Text = with == null ? Loc.T("bench.step2.todo") : Loc.F("bench.step2.done", with.AvgFps.ToString("0"), with.BoostApplied?.Count ?? 0);
        Step3Text = with == null || without == null ? Loc.T("bench.step3.todo") : Loc.F("bench.step3.done", without.AvgFps > 0 ? ((with.AvgFps - without.AvgFps) / without.AvgFps * 100).ToString("+0.#;-0.#") : "0");
        StepNow = with != null && without != null ? 4 : 1;
    }

    private async Task RefreshPreChecksAsync()
    {
        var c = await Task.Run(BenchFairness.Capture);
        var before = _runs.FirstOrDefault(r => r.Label == "before" && r.Cond != null);
        PreChecks.Clear();
        OnPropertyChanged(nameof(PreChecks));
        foreach (var x in BenchFairness.PreTest(c, IsAfter ? before : null)) PreChecks.Add(x);
    }

    // ---------------- testul complet (4 etape) ----------------
    private void BuildFullStages()
    {
        var last = _runs.FirstOrDefault(r => r.Mode == "stages");
        FullStages.Clear();
        string[] ids = { "drive", "city", "night", "server" };
        for (int i = 0; i < ids.Length; i++)
        {
            var st = last?.Stages.FirstOrDefault(s => s.Id == ids[i]);
            FullStages.Add(new StageRow
            {
                Index = (i + 1).ToString(), Title = Loc.T("bench.st." + ids[i]), Desc = Loc.T("bench.st." + ids[i] + ".d"), Load = Loc.T("bench.st." + ids[i] + ".load"),
                Result = st == null ? null : Loc.F("bench.st.result", st.AvgFps.ToString("0"), st.Low1.ToString("0")),
            });
        }
        if (last != null)
        {
            FullScore = BenchmarkService.TotalScore(last).ToString("N0");
            FullDetail = Loc.F("bench.full.detail", BenchmarkService.GraphicsScore(last).ToString("N0"), BenchmarkService.CpuScore(last).ToString("N0"), last.Width, last.Height);
        }
    }

    private string _fullScore; public string FullScore { get => _fullScore; set => Set(ref _fullScore, value); }
    private string _fullDetail; public string FullDetail { get => _fullDetail; set => Set(ref _fullDetail, value); }

    /// <summary>
    /// Înainte de test: jocurile pornite trebuie închise (altfel testul măsoară ce rămâne după joc),
    /// iar Discord, browserele și restul e bine să fie închise. Le închidem doar dacă utilizatorul apasă butonul.
    /// </summary>
    private async Task<bool> HandleHeavyAsync(bool inGame)
    {
        var heavy = await Task.Run(BenchFairness.FindHeavy);
        if (inGame) heavy = heavy.Where(h => !h.IsGame).ToList(); // la testul din joc, jocul rămâne pornit
        if (heavy.Count == 0) return true;
        string list = string.Join("\n", heavy.Select(h => "• " + h.Name + (h.IsGame ? "  (" + Loc.T("bench.heavy.game") + ")" : "")));
        bool hasGame = heavy.Any(h => h.IsGame);
        string msg = Loc.F(hasGame ? "bench.heavy.msg.game" : "bench.heavy.msg", list);
        if (ConfirmDialog.Show(Loc.T("bench.heavy.title"), msg, Loc.T("bench.heavy.close")))
        {
            Status = Loc.T("bench.heavy.closing");
            await BenchFairness.CloseAsync(heavy);
            return true;
        }
        // fără joc pornit se poate testa și așa (rezultatul notează ce era deschis); cu joc pornit, nu
        if (hasGame) { Toast.Show(Loc.T("bench.heavy.need"), ToastKind.Warning); return false; }
        return true;
    }

    private bool _downloading; public bool Downloading { get => _downloading; set => Set(ref _downloading, value); }
    private double _dlProgress; public double DlProgress { get => _dlProgress; set => Set(ref _dlProgress, value); }
    public string SceneCredit => BenchSceneService.Credit;

    /// <summary>Scena 3D (Bistro) se descarcă o singură dată; fără ea testul folosește scena de rezervă.</summary>
    private async Task EnsureSceneAsync()
    {
        if (BenchSceneService.Ready) return;
        long size = await BenchSceneService.SizeAsync();
        if (size <= 0) return; // site-ul nu răspunde: rămâne scena de rezervă
        if (!ConfirmDialog.Show(Loc.T("bench.scene.dl.title"), Loc.F("bench.scene.dl.msg", (size / 1048576.0).ToString("0")), Loc.T("bench.scene.dl.go"))) return;
        Downloading = true;
        try
        {
            var prog = new Progress<double>(p => { DlProgress = p; Status = Loc.F("bench.scene.dl.progress", (p * 100).ToString("0")); });
            await BenchSceneService.DownloadAsync(prog, CancellationToken.None);
            Toast.Show(Loc.T("bench.scene.dl.done"), ToastKind.Success);
        }
        catch (Exception ex) { Toast.Show(Loc.T("bench.scene.dl.fail") + " " + ex.Message, ToastKind.Warning); }
        finally { Downloading = false; DlProgress = 0; }
    }

    private async Task RunFullAsync()
    {
        string label = IsAfter ? "after" : "before";
        await EnsureSceneAsync();
        if (!await HandleHeavyAsync(false)) return;
        var cond = await Task.Run(BenchFairness.Capture);
        var before = _runs.FirstOrDefault(r => r.Mode == "stages" && r.Label == "before");
        var pre = BenchFairness.PreTest(cond, label == "after" ? before : null);
        string checks = string.Join("\n", pre.Select(p => (p.Level == "ok" ? "✓ " : p.Level == "warn" ? "! " : "✗ ") + p.Text));
        if (!ConfirmDialog.Show(Loc.F("bench.full.confirm.title", Loc.T("bench." + label)), Loc.F("bench.full.confirm.msg", BenchmarkService.StageSeconds * 4 + 10, checks), Loc.T("bench.full.start"))) return;
        IsRunning = true;
        try
        {
            Status = Loc.T("bench.full.running");
            var run = await BenchmarkService.RunStagesAsync(label, Preset);
            ((App)Application.Current).ShowFromTray();
            if (run == null) { Status = Loc.T("bench.cancelled"); return; }
            run.Cond = cond;
            Save(run);
            Status = Loc.F("bench.full.done", BenchmarkService.TotalScore(run).ToString("N0"));
            Toast.Show(Status, ToastKind.Success);
            AfterTest(label);
        }
        catch (Exception ex) { Status = Loc.T("bench.failed") + " " + ex.Message; Toast.Show(Status, ToastKind.Error); }
        finally { IsRunning = false; }
    }

    // ---------------- scena simplă (clasament) ----------------
    private bool _extreme; public bool Extreme { get => _extreme; set { Set(ref _extreme, value); OnPropertyChanged(nameof(Normal)); } }
    public bool Normal { get => !_extreme; set { if (value) Extreme = false; } }
    private string _sceneScore; public string SceneScore { get => _sceneScore; set => Set(ref _sceneScore, value); }
    private string _sceneDetail; public string SceneDetail { get => _sceneDetail; set => Set(ref _sceneDetail, value); }

    private async Task RunSceneAsync()
    {
        if (!await HandleHeavyAsync(false)) return;
        if (!ConfirmDialog.Show(Loc.T("bench.scene.confirm.title"), Loc.F("bench.scene.confirm.msg", _duration, Loc.T(Extreme ? "bench.q.extreme" : "bench.q.normal"), Loc.T(IsAfter ? "bench.after" : "bench.before")), Loc.T("bench.scene.start"))) return;
        IsRunning = true;
        string label = IsAfter ? "after" : "before";
        try
        {
            var cond = await Task.Run(BenchFairness.Capture);
            Status = Loc.T("bench.scene.running");
            var run = await BenchmarkService.RunSceneAsync(_duration, Extreme, label);
            ((App)Application.Current).ShowFromTray();
            if (run == null) { Status = Loc.T("bench.cancelled"); return; }
            run.Cond = cond;
            Save(run);
            ShowScene(run);
            Tab = "more";
            _ = SubmitAsync(run);
            Status = Loc.F("bench.result", run.Game, run.AvgFps.ToString("0"), run.Low1.ToString("0"));
            Toast.Show(Loc.F("bench.scene.done", BenchmarkService.Score(run)), ToastKind.Success);
            AfterTest(label);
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

    // ---------------- testul din joc ----------------
    private GameChoice _game;
    public GameChoice SelectedGame { get => _game; set { if (value == null) return; Set(ref _game, value); BuildGameStages(); _ = RefreshAuditAsync(); } }
    private bool IsG(string id) => _game?.Id == id;
    private void SetG(string id, bool on) { if (on) SelectedGame = GameChoices.First(g => g.Id == id); foreach (var n in new[] { nameof(GFiveM), nameof(GGta), nameof(GCs2), nameof(GVal), nameof(GOther) }) OnPropertyChanged(n); }
    public bool GFiveM { get => IsG("fivem"); set => SetG("fivem", value); }
    public bool GGta { get => IsG("gta"); set => SetG("gta", value); }
    public bool GCs2 { get => IsG("cs2"); set => SetG("cs2", value); }
    public bool GVal { get => IsG("valorant"); set => SetG("valorant", value); }
    public bool GOther { get => IsG("other"); set => SetG("other", value); }
    private bool _guided = true; public bool Guided { get => _guided; set { Set(ref _guided, value); OnPropertyChanged(nameof(Simple)); } }
    public bool Simple { get => !_guided; set { if (value) Guided = false; } }
    private string _gameTarget;

    private string StageGame => _game?.Id is "fivem" or "gta" ? "fivem" : _game?.Id ?? "other";

    private void BuildGameStages()
    {
        GameStages.Clear();
        for (int i = 1; i <= 3; i++)
            GameStages.Add(new StageRow { Index = i.ToString(), Title = Loc.T($"bench.st.{StageGame}{i}"), Desc = Loc.T($"bench.st.{StageGame}{i}.d"), Load = Loc.T($"bench.st.{StageGame}{i}.load") });
        OnPropertyChanged(nameof(GameTip));
    }

    public string GameTip => Loc.T($"bench.tip.{StageGame}");

    private AuditResult _audit;
    private string _auditSummary; public string AuditSummary { get => _auditSummary; set => Set(ref _auditSummary, value); }
    private string _auditLevel = "ok"; public string AuditLevel { get => _auditLevel; set => Set(ref _auditLevel, value); }
    private bool _hasAudit; public bool HasAudit { get => _hasAudit; set => Set(ref _hasAudit, value); }

    private async Task RefreshAuditAsync()
    {
        string id = _game?.Id;
        var (target, audit) = await Task.Run(() =>
        {
            string[] ids = id switch
            {
                "fivem" => new[] { "fivem-legacy", "fivem-enhanced" },
                "gta" => new[] { "gta-legacy", "gta-enhanced" },
                "cs2" => new[] { "cs2" },
                "valorant" => new[] { "valorant" },
                _ => Array.Empty<string>(),
            };
            foreach (var x in ids)
            {
                var t = GameConfigService.Get(x, false);
                if (t.HasConfig) return (t, GameSettingsAudit.Audit(t));
            }
            return ((GameTarget)null, (AuditResult)null);
        });
        if (id != _game?.Id) return;
        _gameTarget = target?.Id;
        _audit = audit;
        AuditItems.Clear();
        if (audit?.Supported == true) foreach (var i in audit.Items) AuditItems.Add(i);
        HasAudit = id != "other";
        AuditSummary = id == "other" ? "" : target == null ? Loc.T("au.nofile") : audit.Summary;
        AuditLevel = audit == null || !audit.Supported || audit.Items.Count == 0 ? (target == null ? "warn" : "ok") : audit.Heavy > 0 ? "bad" : "warn";
    }

    // ---------------- setări captură ----------------
    private bool _isAfter;
    public bool IsAfter { get => _isAfter; set { Set(ref _isAfter, value); OnPropertyChanged(nameof(IsBefore)); _ = RefreshPreChecksAsync(); } }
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
    private bool _hasCompare; public bool HasCompare { get => _hasCompare; set { Set(ref _hasCompare, value); System.Windows.Input.CommandManager.InvalidateRequerySuggested(); } }
    private string _compareTitle; public string CompareTitle { get => _compareTitle; set => Set(ref _compareTitle, value); }
    private string _headline; public string Headline { get => _headline; set => Set(ref _headline, value); }
    private string _bigDelta; public string BigDelta { get => _bigDelta; set => Set(ref _bigDelta, value); }
    private bool _isMeasured; public bool IsMeasured { get => _isMeasured; set => Set(ref _isMeasured, value); }
    private string _noiseText; public string NoiseText { get => _noiseText; set => Set(ref _noiseText, value); }
    private string _bigLevel = "ok"; public string BigLevel { get => _bigLevel; set => Set(ref _bigLevel, value); }
    private bool _valid; public bool Valid { get => _valid; set => Set(ref _valid, value); }
    private string _validText; public string ValidText { get => _validText; set => Set(ref _validText, value); }
    private bool _hasStageDeltas; public bool HasStageDeltas { get => _hasStageDeltas; set => Set(ref _hasStageDeltas, value); }
    private bool _hasChanges; public bool HasChanges { get => _hasChanges; set => Set(ref _hasChanges, value); }
    private double[] _beforeSeries; public double[] BeforeSeries { get => _beforeSeries; set => Set(ref _beforeSeries, value); }
    private double[] _afterSeries; public double[] AfterSeries { get => _afterSeries; set => Set(ref _afterSeries, value); }
    private double _seriesMax = 100; public double SeriesMax { get => _seriesMax; set => Set(ref _seriesMax, value); }
    private bool _hasRuns; public bool HasRuns { get => _hasRuns; set => Set(ref _hasRuns, value); }

    private void Save(BenchRun run)
    {
        _runs.Insert(0, run);
        BenchmarkService.Save(_runs);
        Refresh();
    }

    /// <summary>După „înainte” urmează firesc optimizarea, apoi „după”.</summary>
    private void AfterTest(string label)
    {
        Tab = "ba";
        if (label == "before")
        {
            IsAfter = true;
            if (ConfirmDialog.Show(Loc.T("bench.next.title"), Loc.T("bench.next.msg"), Loc.T("bench.next.go"))) Nav("boost");
        }
    }

    private async Task RunAsync()
    {
        IsRunning = true;
        _cts = new CancellationTokenSource();
        string label = IsAfter ? "after" : "before";
        BenchPromptWindow prompt = null;
        try
        {
            if (!await HandleHeavyAsync(true)) return;
            var cond = await Task.Run(BenchFairness.Capture);
            string settingsKey = _audit?.Key; int heavy = _audit?.Heavy ?? 0;
            BenchRun run;
            if (Guided)
            {
                if (!ConfirmDialog.Show(Loc.F("bench.g.confirm.title", _game.Name), Loc.F("bench.g.confirm.msg", string.Join("\n", GameStages.Select(s => $"{s.Index}. {s.Title}: {s.Desc}")), GuidedSeconds), Loc.T("bench.start"))) return;
                prompt = new BenchPromptWindow();
                prompt.Show();
                var parts = new List<(string, BenchRun)>();
                for (int i = 0; i < GameStages.Count; i++)
                {
                    var st = GameStages[i];
                    string step = Loc.F("bench.g.step", i + 1, GameStages.Count);
                    // pregătire: 10 s la prima etapă (treci în joc), 8 s între etape
                    int prep = i == 0 ? 10 : 8;
                    for (int s = prep; s > 0; s--)
                    {
                        Countdown = s.ToString();
                        Status = Loc.F("bench.g.prep", st.Title);
                        prompt.Set(step + " · " + Loc.T("bench.g.getready"), st.Title, st.Desc, s, 0);
                        await Task.Delay(1000, _cts.Token);
                    }
                    Countdown = null;
                    SystemSounds.Asterisk.Play();
                    int secs = GuidedSeconds;
                    var prog = new Progress<double>(p =>
                    {
                        Progress = (i + p) / GameStages.Count;
                        int left = Math.Max(0, (int)Math.Ceiling(secs * (1 - p)));
                        Status = Loc.F("bench.g.capturing", st.Title, left);
                        prompt.Set(step + " · " + Loc.T("bench.g.measuring"), st.Title, st.Desc, left, p);
                    });
                    var part = await BenchmarkService.CaptureAsync(secs, label, prog, _cts.Token);
                    if (part == null) { Status = Loc.T("bench.nogame"); Toast.Show(Status, ToastKind.Warning); return; }
                    if (parts.Count > 0 && part.Game != parts[0].Item2.Game) { Status = Loc.T("bench.g.switched"); Toast.Show(Status, ToastKind.Warning); return; }
                    parts.Add(($"{StageGame}{i + 1}", part));
                }
                SystemSounds.Exclamation.Play();
                run = BenchmarkService.Merge(parts, label);
            }
            else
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
                run = await BenchmarkService.CaptureAsync(_duration, label, prog, _cts.Token);
                SystemSounds.Exclamation.Play();
            }
            prompt?.Close(); prompt = null;
            if (run == null)
            {
                Status = Loc.T("bench.nogame");
                Toast.Show(Loc.T("bench.nogame"), ToastKind.Warning);
                return;
            }
            run.Cond = cond; run.GameId = _gameTarget; run.SettingsKey = settingsKey; run.HeavySettings = heavy;
            Save(run);
            Status = Loc.F("bench.result", run.Game, run.AvgFps.ToString("0"), run.Low1.ToString("0"));
            Toast.Show(Status, ToastKind.Success);
            ((App)Application.Current).ShowFromTray();
            AfterTest(label);
        }
        catch (OperationCanceledException) { Status = Loc.T("bench.cancelled"); }
        catch (Exception ex) { Status = Loc.T("bench.failed") + " " + ex.Message; Toast.Show(Status, ToastKind.Error); }
        finally { prompt?.Close(); IsRunning = false; Countdown = null; Progress = 0; }
    }

    private int _gsec = 30;
    public int GuidedSeconds => _gsec;
    public bool G20 { get => _gsec == 20; set { if (value) { _gsec = 20; OnPropertyChanged(nameof(G30)); OnPropertyChanged(nameof(G45)); } } }
    public bool G30 { get => _gsec == 30; set { if (value) { _gsec = 30; OnPropertyChanged(nameof(G20)); OnPropertyChanged(nameof(G45)); } } }
    public bool G45 { get => _gsec == 45; set { if (value) { _gsec = 45; OnPropertyChanged(nameof(G20)); OnPropertyChanged(nameof(G30)); } } }

    private static double PctVal(double before, double after, bool lowerIsBetter = false)
    {
        if (before <= 0) return 0;
        double d = (after - before) / before * 100;
        return lowerIsBetter ? -d : d;
    }

    private static string Pct(double before, double after, bool lowerIsBetter = false)
    {
        if (before <= 0) return "—";
        double d = PctVal(before, after, lowerIsBetter);
        return (d >= 0 ? "+" : "") + d.ToString("0.#") + "%";
    }

    /// <summary>
    /// Pragul de zgomot: sub el, diferența e variația normală dintre două rulări identice, nu un efect real.
    /// La testul FPS Boost (A-B-B-A) îl măsurăm (cât au diferit rulările identice între ele); altfel ±3%.
    /// </summary>
    private double _thr = 3;
    private static double Thr(double? a, double? b) => Math.Max(2, Math.Max(a ?? 0, b ?? 0) * 1.5);

    private string Level(double before, double after, bool lowerIsBetter = false, double? thr = null)
    {
        double d = PctVal(before, after, lowerIsBetter), t = thr ?? _thr;
        return d >= t ? "ok" : d <= -t ? "bad" : "warn";
    }

    private void Refresh()
    {
        Runs.Clear();
        foreach (var r in _runs) Runs.Add(new BenchRunVM { R = r });
        HasRuns = _runs.Count > 0;
        var lastScene = _runs.FirstOrDefault(r => r.Mode == "scene" || (r.Mode == null && r.Game?.StartsWith("CONSTA Bench") == true));
        if (lastScene != null) ShowScene(lastScene);
        BuildFullStages();
        UpdateSteps();

        // comparația: cel mai recent „după” și „înainte”-ul potrivit (același tip de test, același joc)
        var after = _runs.FirstOrDefault(r => r.Label == "after");
        // testul FPS Boost automat (fără, cu, cu, fără): „înainte”-ul e perechea lui din același test, cea mai apropiată în timp
        // (rularea „fără” se face și ultima, deci poate fi mai nouă decât „cu”)
        var before = after == null ? null
            : after.Repeats >= 2
              ? _runs.Where(r => r.Label == "before" && r.Game == after.Game && r.Repeats >= 2).OrderBy(r => Math.Abs((r.When - after.When).Ticks)).FirstOrDefault()
            : _runs.FirstOrDefault(r => r.Label == "before" && r.Game == after.Game && r.Mode == after.Mode && r.When < after.When)
              ?? _runs.FirstOrDefault(r => r.Label == "before" && r.Game == after.Game && r.When < after.When);
        Deltas.Clear(); StageDeltas.Clear(); Fair.Clear(); Changes.Clear();
        _cmpBefore = before; _cmpAfter = after;
        HasCompare = after != null && before != null;
        if (!HasCompare) return;

        CompareTitle = Loc.F("bench.compare.title", after.Game);
        bool measured = before.Repeats >= 2 && after.Repeats >= 2;
        _thr = measured ? Thr(before.NoisePct, after.NoisePct) : 3;
        double thrLow = measured ? Thr(before.Low1NoisePct, after.Low1NoisePct) : 3;
        double thrLow01 = measured ? Math.Max(5, Thr(before.Low01NoisePct ?? before.Low1NoisePct * 2, after.Low01NoisePct ?? after.Low1NoisePct * 2)) : 5;
        // la testul măsurat de două ori, diferențele din marja de eroare apar neutru („≈ în marjă”), nu ca pierdere sau câștig
        BenchDelta Mk(string title, double b, double a, string fmt, bool lower, double? thr)
        {
            string lvl = Level(b, a, lower, thr);
            bool same = measured && lvl == "warn";
            return new BenchDelta { Title = title, Before = b.ToString(fmt), After = a.ToString(fmt), Delta = same ? Loc.T("bench.inmargin") : Pct(b, a, lower), Level = same ? "same" : lvl };
        }
        Deltas.Add(Mk(Loc.T("bench.avg"), before.AvgFps, after.AvgFps, "0", false, null));
        Deltas.Add(Mk(Loc.T("bench.low1"), before.Low1, after.Low1, "0", false, thrLow));
        Deltas.Add(Mk(Loc.T("bench.low01"), before.Low01, after.Low01, "0", false, thrLow01));
        Deltas.Add(Mk(Loc.T("bench.ft"), before.AvgFrameTime, after.AvgFrameTime, "0.0", true, null));

        // pe etape
        double maxFps = Math.Max(1, before.Stages.Concat(after.Stages).Select(s => s.AvgFps).DefaultIfEmpty(1).Max());
        foreach (var sa in after.Stages)
        {
            var sb = before.Stages.FirstOrDefault(s => s.Id == sa.Id);
            if (sb == null) continue;
            StageDeltas.Add(new BenchDelta
            {
                Title = sa.Title, Before = sb.AvgFps.ToString("0"), After = sa.AvgFps.ToString("0"),
                Delta = measured && Level(sb.AvgFps, sa.AvgFps, false, Thr(sb.NoisePct, sa.NoisePct)) == "warn" ? Loc.T("bench.inmargin") : Pct(sb.AvgFps, sa.AvgFps),
                Level = measured && Level(sb.AvgFps, sa.AvgFps, false, Thr(sb.NoisePct, sa.NoisePct)) == "warn" ? "same" : Level(sb.AvgFps, sa.AvgFps, false, measured ? Thr(sb.NoisePct, sa.NoisePct) : null),
                Threshold = measured ? Thr(sb.NoisePct, sa.NoisePct) : 3,
                BeforeFrac = sb.AvgFps / maxFps, AfterFrac = sa.AvgFps / maxFps, Value = PctVal(sb.AvgFps, sa.AvgFps),
            });
        }
        HasStageDeltas = StageDeltas.Count > 0;

        foreach (var f in BenchFairness.Compare(before, after)) Fair.Add(f);
        Valid = BenchFairness.Valid(Fair.ToList());
        ValidText = Loc.T(Valid ? "bench.valid.yes" : "bench.valid.no");
        foreach (var c in BenchFairness.Changes(before, after)) Changes.Add(c);
        HasChanges = Changes.Count > 0;

        double d = PctVal(before.AvgFps, after.AvgFps), dl = PctVal(before.Low1, after.Low1);
        BigDelta = (d >= 0 ? "+" : "") + d.ToString("0") + "%";
        BigLevel = Level(before.AvgFps, after.AvgFps);
        // la scădere: spunem exact la ce etapă, nu un mesaj general
        var worst = StageDeltas.Where(x => x.Value <= -x.Threshold).OrderBy(x => x.Value).FirstOrDefault();
        var best = StageDeltas.Where(x => x.Value >= x.Threshold).OrderByDescending(x => x.Value).FirstOrDefault();
        string noise = "±" + _thr.ToString("0.#") + "%";
        if (!Valid) Headline = Loc.T("bench.headline.invalid");
        else if (measured)
            Headline = d >= _thr || dl >= thrLow ? Loc.F("bench.headline.up.m", d.ToString("+0.#;-0.#"), dl.ToString("+0.#;-0.#"), noise)
                     : best != null ? Loc.F("bench.headline.up.stage", best.Title, best.Delta, noise)
                     : worst != null ? Loc.F("bench.headline.down.stage.m", worst.Title, worst.Delta, noise)
                     : d <= -_thr ? Loc.T("bench.headline.down") : Loc.F("bench.headline.same.m", noise);
        else
            Headline = d >= 3 || dl >= 3 ? Loc.F("bench.headline.up", d.ToString("+0.#;-0.#"), dl.ToString("+0.#;-0.#"))
                     : worst != null ? Loc.F("bench.headline.down.stage", worst.Title, worst.Delta)
                     : d <= -3 ? Loc.T("bench.headline.down") : Loc.T("bench.headline.same");
        // în marja de eroare: cifra mare nu arată ±1% ca pe o pierdere sau un câștig
        if (measured && Math.Abs(d) < _thr) { BigDelta = "≈0%"; BigLevel = "same"; }
        // zgomot prea mare (rulările identice au diferit cu peste 3%): testul nu poate vedea diferențe reale; spunem cinstit de ce
        if (measured && Valid && _thr > 4.5)
        {
            var apps = (before.Cond?.HeavyApps ?? new()).Concat(after.Cond?.HeavyApps ?? new()).Distinct().ToList();
            Headline = apps.Count > 0 ? Loc.F("bench.headline.noisy.apps", noise, string.Join(", ", apps)) : Loc.F("bench.headline.noisy", noise);
            BigDelta = "?"; BigLevel = "same";
        }
        IsMeasured = measured; NoiseText = measured ? Loc.F("bench.noise", noise) : null;

        BeforeSeries = before.FpsSeries; AfterSeries = after.FpsSeries;
        SeriesMax = Math.Max(30, Math.Max(before.FpsSeries.DefaultIfEmpty(0).Max(), after.FpsSeries.DefaultIfEmpty(0).Max()) * 1.1);
    }

    // ---------------- cardul Before & After (imagine) ----------------
    private void SaveCard()
    {
        if (_cmpBefore == null || _cmpAfter == null) return;
        var d = new Microsoft.Win32.SaveFileDialog
        {
            FileName = $"CONSTA Before After {DateTime.Now:yyyy-MM-dd}.png", Filter = "PNG|*.png",
            InitialDirectory = Environment.GetFolderPath(Environment.SpecialFolder.MyPictures),
        };
        if (d.ShowDialog() != true) return;
        try
        {
            BeforeAfterCard.Render(_cmpBefore, _cmpAfter, Valid, d.FileName);
            Toast.Show(Loc.T("bench.card.saved"), ToastKind.Success);
            AppConfig.OpenUrl(d.FileName);
        }
        catch (Exception ex) { Toast.Show(Loc.T("err.generic") + ex.Message, ToastKind.Error); }
    }
}
