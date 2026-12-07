using System.Diagnostics;
using System.Globalization;
using System.Text.Json;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

public sealed class StutterEvent
{
    public double Minute { get; set; }
    public double Ms { get; set; }
    public string Culprit { get; set; }
}

/// <summary>Raportul unei sesiuni de joc (salvat în sessions.json).</summary>
public sealed class SessionReport
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N")[..10];
    public string GameId { get; set; }
    public string GameName { get; set; }
    public DateTime Start { get; set; }
    public DateTime End { get; set; }
    public double Minutes => (End - Start).TotalMinutes;
    public bool HasFps { get; set; }
    public double AvgFps { get; set; }
    public double Low1 { get; set; }
    public double Low01 { get; set; }
    public double MaxCpuTemp { get; set; }
    public double MaxGpuTemp { get; set; }
    public double AvgCpuLoad { get; set; }
    public double AvgGpuLoad { get; set; }
    public double MaxRamPct { get; set; }
    public int Stutters { get; set; }
    public List<StutterEvent> StutterEvents { get; set; } = new();
    public double[] FpsPerMinute { get; set; } = Array.Empty<double>();
    /// <summary>Concluziile în limbaj simplu ("level|text").</summary>
    public List<string> Insights { get; set; } = new();
}

/// <summary>Histogramă de frametime (pas 0,1 ms) – percentile exacte pentru sesiuni oricât de lungi, cu memorie constantă.</summary>
public sealed class FrameHistogram
{
    private readonly long[] _b = new long[3001];
    public long Count { get; private set; }
    public double Sum { get; private set; }

    public void Add(double ms)
    {
        int i = (int)Math.Min(3000, Math.Round(ms * 10));
        _b[i]++; Count++; Sum += ms;
    }

    /// <summary>FPS-ul mediu al celor mai lente pct cadre (ex. 0.01 = 1% low).</summary>
    public double LowFps(double pct)
    {
        long need = Math.Max(1, (long)(Count * pct)), got = 0; double sum = 0;
        for (int i = 3000; i >= 0 && got < need; i--)
        {
            long take = Math.Min(_b[i], need - got);
            got += take; sum += take * (i / 10.0);
        }
        return got > 0 && sum > 0 ? 1000.0 / (sum / got) : 0;
    }
}

/// <summary>
/// Game Mode: detectează pornirea jocurilor, aplică profilul jocului (plan de energie, prioritate, nucleele P, RAM, aplicații de închis),
/// înregistrează sesiunea (FPS real prin PresentMon + senzori) și restaurează totul la ieșire.
/// </summary>
public sealed class GameModeService
{
    public static GameModeService Instance { get; } = new();

    public event Action<GameEntry> GameStarted;
    public event Action<GameEntry, SessionReport> GameEnded;
    /// <summary>La fiecare secundă în timpul jocului: FPS curent, 1% low pe ultimele 30 s, frametime.</summary>
    public event Action<double, double, double> LiveFps;

    public GameEntry ActiveGame { get; private set; }
    /// <summary>Procesul jocului pornit acum (0 dacă nu rulează niciunul).</summary>
    public int ActivePid => ActiveGame == null ? 0 : _activePid;
    private int _activePid;
    private BoostService.PowerState _prevPower;
    private BackgroundGuard _guard;
    private (int pid, string name, string dir) _guardArgs;
    private bool _guardPaused;

    /// <summary>Testul FPS Boost în joc oprește temporar paznicul de fundal pentru segmentele „fără FPS Boost”.</summary>
    public void SetGuardPaused(bool paused)
    {
        if (paused == _guardPaused || ActiveGame == null) return;
        _guardPaused = paused;
        if (paused) { _guard?.Dispose(); _guard = null; }
        else if (GameLibraryService.ProfileFor(ActiveGame.Id).BgGuard && _guardArgs.pid != 0)
        {
            _guard = new BackgroundGuard(_guardArgs.pid, _guardArgs.name, _guardArgs.dir);
            _guard.Start();
        }
    }
    private CancellationTokenSource _cts;
    private readonly Dictionary<int, string> _paths = new();
    private Recorder _rec;

    public void Start()
    {
        if (_cts != null) return;
        _cts = new CancellationTokenSource();
        var token = _cts.Token;
        Task.Run(async () =>
        {
            while (!token.IsCancellationRequested)
            {
                try { Tick(); } catch { }
                try { await Task.Delay(3000, token); } catch { break; }
            }
        }, token);
    }

    public void Stop() { _cts?.Cancel(); _cts = null; }

    private void Tick()
    {
        if (ActiveGame != null)
        {
            bool alive;
            try { using var p = Process.GetProcessById(_activePid); alive = !p.HasExited; } catch { alive = false; }
            if (!alive) EndSession();
            return;
        }
        if (!Settings.Current.GameModeAuto) return;

        var games = GameLibraryService.All();
        if (games.Count == 0) return;
        var procs = Process.GetProcesses();
        var live = new HashSet<int>();
        foreach (var p in procs)
        {
            using (p)
            {
                int pid = p.Id; live.Add(pid);
                if (pid <= 4) continue;
                string name = p.ProcessName;
                if (!_paths.TryGetValue(pid, out var path)) _paths[pid] = path = GameLibraryService.PathOf(pid);
                var g = games.FirstOrDefault(x => x.Matches(name, path));
                if (g == null) continue;
                if (!GameLibraryService.ProfileFor(g.Id).Enabled) continue;
                BeginSession(g, pid, name);
                break;
            }
        }
        foreach (var dead in _paths.Keys.Where(k => !live.Contains(k)).ToList()) _paths.Remove(dead);
    }

    private void BeginSession(GameEntry g, int pid, string processName)
    {
        ActiveGame = g; _activePid = pid;
        var prof = GameLibraryService.ProfileFor(g.Id);
        var done = new List<string>();
        using (HistoryService.Source("gamemode"))
        {
            if (prof.PowerPlan && !BoostService.IsPerformancePlan())
            {
                _prevPower = BoostService.CapturePower();
                try { BoostService.SetPerformancePlan(true); done.Add(Loc.T("gm.did.plan")); } catch { }
            }
            string dir = null;
            try
            {
                using var p = Process.GetProcessById(pid);
                // „Peste normal”, nu „High”: High concurează cu Windows-ul (desktopul, sunetul, mouse-ul) și poate scădea FPS-ul
                if (prof.HighPriority && p.PriorityClass == ProcessPriorityClass.Normal) { p.PriorityClass = ProcessPriorityClass.AboveNormal; done.Add(Loc.T("gm.did.prio")); }
                if (prof.PCoresOnly && CpuTopology.IsHybrid && CpuTopology.PCoreMask != 0) { p.ProcessorAffinity = new IntPtr(CpuTopology.PCoreMask); done.Add(Loc.T("gm.did.pcores")); }
                try { dir = Path.GetDirectoryName(p.MainModule?.FileName); } catch { }
            }
            catch { /* unele anti-cheat-uri nu permit schimbarea priorității */ }
            foreach (var app in prof.CloseApps)
                if (BoostService.KillByName(app) > 0) done.Add(Loc.F("gm.did.closed", app));
            if (prof.FreeRam) { try { if (BoostService.SmartRam()) done.Add(Loc.T("gm.did.ram")); } catch { } }
            _guardArgs = (pid, processName, dir ?? g.InstallDir);
            if (prof.BgGuard)
            {
                _guard = new BackgroundGuard(pid, processName, dir ?? g.InstallDir);
                _guard.Start();
                done.Add(Loc.T("gm.did.guard"));
            }
            // timer de 1 ms pentru tot sistemul (are efect doar cu GlobalTimerResolutionRequests pe Windows 11)
            if (BoostService.GlobalTimerEnabled()) { BoostService.HoldTimer(true); done.Add(Loc.T("gm.did.timer")); }
            HistoryService.RecordOther("gamemode", Loc.F("gm.hist.start", g.Name, done.Count == 0 ? "—" : string.Join(", ", done)));
        }
        if (Settings.Current.SessionReports || prof.Overlay)
        {
            _rec = new Recorder(this, g, pid);
            _rec.Start();
        }
        GameStarted?.Invoke(g);
    }

    private void EndSession()
    {
        var g = ActiveGame;
        ActiveGame = null;
        if (_prevPower != null)
        {
            BoostService.RestorePower(_prevPower);
            _prevPower = null;
        }
        _guard?.Dispose(); _guard = null; _guardPaused = false; _guardArgs = default;
        BoostService.HoldTimer(false);
        SessionReport report = null;
        if (_rec != null)
        {
            report = _rec.Finish();
            _rec = null;
            if (report != null && report.Minutes >= 1 && Settings.Current.SessionReports) SessionStore.Add(report);
        }
        HistoryService.RecordOther("gamemode", Loc.F("gm.hist.end", g?.Name));
        GameEnded?.Invoke(g, report);
    }

    internal void RaiseLive(double fps, double low1, double ft) => LiveFps?.Invoke(fps, low1, ft);

    // =====================================================================
    private sealed class Recorder
    {
        private readonly GameModeService _owner;
        private readonly GameEntry _game;
        private readonly int _pid;
        private readonly DateTime _start = DateTime.Now;
        private readonly FrameHistogram _hist = new();
        private readonly List<double> _perMinute = new();
        private readonly Queue<double> _last30 = new();
        private readonly List<StutterEvent> _stutters = new();
        private Process _pm;
        private double _maxCpu, _maxGpu, _cpuSum, _gpuSum, _maxRam; private int _samples;
        private double _minuteFrames, _minuteTime;
        private string _culprit;
        private readonly Dictionary<int, TimeSpan> _cpuPrev = new();
        private System.Threading.Timer _bgTimer;
        private readonly List<double> _recent = new(); // pentru mediana frametime-ului (detectarea sacadărilor)

        public Recorder(GameModeService owner, GameEntry g, int pid) { _owner = owner; _game = g; _pid = pid; }

        public void Start()
        {
            HardwareMonitorService.Instance.Updated += OnSensors;
            _bgTimer = new System.Threading.Timer(_ => SampleBackground(), null, 2000, 5000);
            if (!BenchmarkService.Available) return;
            try
            {
                var psi = new ProcessStartInfo(BenchmarkService.PresentMonPath,
                    $"--process_id {_pid} --output_stdout --no_console_stats --stop_existing_session --session_name CONSTA_Live")
                { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true };
                _pm = Process.Start(psi);
                _ = _pm.StandardError.ReadToEndAsync();
                Task.Run(ReadFrames);
            }
            catch { _pm = null; }
        }

        private void ReadFrames()
        {
            try
            {
                var rd = _pm.StandardOutput;
                string header = rd.ReadLine();
                if (header == null) return;
                var cols = header.Split(',');
                int ft = Array.FindIndex(cols, c => c.Trim() is "MsBetweenPresents" or "FrameTime");
                if (ft < 0) return;
                double secAcc = 0; int secFrames = 0;
                string line;
                while ((line = rd.ReadLine()) != null)
                {
                    var c = line.Split(',');
                    if (c.Length <= ft || !double.TryParse(c[ft], NumberStyles.Float, CultureInfo.InvariantCulture, out var ms) || ms <= 0 || ms > 1000) continue;
                    lock (_hist)
                    {
                        _hist.Add(ms);
                        _minuteFrames++; _minuteTime += ms;
                        if (_minuteTime >= 60000) { _perMinute.Add(_minuteFrames * 1000 / _minuteTime); _minuteFrames = 0; _minuteTime = 0; }
                        // sacadare: cadru de peste 2,5× mediana recentă și peste 25 ms
                        _recent.Add(ms); if (_recent.Count > 120) _recent.RemoveAt(0);
                        if (_recent.Count >= 60 && ms > 25)
                        {
                            var sorted = _recent.OrderBy(x => x).ToList();
                            double med = sorted[sorted.Count / 2];
                            if (ms > med * 2.5)
                                _stutters.Add(new StutterEvent { Minute = (DateTime.Now - _start).TotalMinutes, Ms = ms, Culprit = _culprit });
                        }
                    }
                    secAcc += ms; secFrames++;
                    _last30.Enqueue(ms); while (_last30.Count > 6000) _last30.Dequeue();
                    if (secAcc >= 1000)
                    {
                        double fps = secFrames * 1000 / secAcc;
                        var arr = _last30.ToArray();
                        var worst = arr.OrderByDescending(x => x).Take(Math.Max(1, arr.Length / 100)).ToArray();
                        double low1 = worst.Length > 0 ? 1000 / worst.Average() : 0;
                        _owner.RaiseLive(fps, low1, secAcc / secFrames);
                        secAcc = 0; secFrames = 0;
                    }
                }
            }
            catch { }
        }

        private void OnSensors(HwSnapshot s)
        {
            if (s == null) return;
            _maxCpu = Math.Max(_maxCpu, s.CpuTemp ?? 0);
            _maxGpu = Math.Max(_maxGpu, s.GpuTemp ?? 0);
            _cpuSum += s.CpuLoad ?? 0; _gpuSum += s.GpuLoad ?? 0; _samples++;
            if (s.RamTotal > 0) _maxRam = Math.Max(_maxRam, s.RamUsed * 100 / s.RamTotal);
        }

        /// <summary>Ce program din fundal consumă cel mai mult procesor acum (suspectul pentru sacadări).</summary>
        private void SampleBackground()
        {
            try
            {
                string best = null; double bestDelta = 0;
                var seen = new HashSet<int>();
                foreach (var p in Process.GetProcesses())
                {
                    using (p)
                    {
                        if (p.Id == _pid || p.Id <= 4) continue;
                        TimeSpan t;
                        try { t = p.TotalProcessorTime; } catch { continue; }
                        seen.Add(p.Id);
                        if (_cpuPrev.TryGetValue(p.Id, out var prev))
                        {
                            double d = (t - prev).TotalMilliseconds;
                            if (d > bestDelta && !p.ProcessName.Equals("CONSTA-Optimise", StringComparison.OrdinalIgnoreCase) && !p.ProcessName.StartsWith("PresentMon", StringComparison.OrdinalIgnoreCase)) { bestDelta = d; best = p.ProcessName; }
                        }
                        _cpuPrev[p.Id] = t;
                    }
                }
                foreach (var k in _cpuPrev.Keys.Where(k => !seen.Contains(k)).ToList()) _cpuPrev.Remove(k);
                // peste ~25% dintr-un nucleu în 5 s = suspect
                _culprit = bestDelta > 1250 ? best : null;
            }
            catch { }
        }

        public SessionReport Finish()
        {
            HardwareMonitorService.Instance.Updated -= OnSensors;
            _bgTimer?.Dispose();
            try { if (_pm != null && !_pm.HasExited) _pm.Kill(true); } catch { }
            _pm?.Dispose();

            var r = new SessionReport
            {
                GameId = _game.Id, GameName = _game.Name, Start = _start, End = DateTime.Now,
                MaxCpuTemp = _maxCpu, MaxGpuTemp = _maxGpu,
                AvgCpuLoad = _samples > 0 ? _cpuSum / _samples : 0, AvgGpuLoad = _samples > 0 ? _gpuSum / _samples : 0, MaxRamPct = _maxRam,
            };
            lock (_hist)
            {
                if (_minuteTime > 10000) _perMinute.Add(_minuteFrames * 1000 / _minuteTime);
                r.HasFps = _hist.Count > 200;
                if (r.HasFps)
                {
                    r.AvgFps = _hist.Count / (_hist.Sum / 1000);
                    r.Low1 = _hist.LowFps(0.01); r.Low01 = _hist.LowFps(0.001);
                }
                r.FpsPerMinute = _perMinute.ToArray();
                // sacadările apropiate (sub 2 s) se numără o singură dată
                var merged = new List<StutterEvent>();
                foreach (var s in _stutters) if (merged.Count == 0 || (s.Minute - merged[^1].Minute) * 60 > 2) merged.Add(s);
                r.Stutters = merged.Count;
                r.StutterEvents = merged.OrderByDescending(s => s.Ms).Take(10).OrderBy(s => s.Minute).ToList();
            }
            r.Insights = SessionStore.Analyze(r);
            return r;
        }
    }
}

/// <summary>Salvarea sesiunilor și generarea concluziilor.</summary>
public static class SessionStore
{
    private static readonly string FilePath = Path.Combine(AppConfig.DataDir, "sessions.json");
    private static readonly object Lock = new();

    public static List<SessionReport> All()
    {
        lock (Lock)
        {
            try { return File.Exists(FilePath) ? JsonSerializer.Deserialize<List<SessionReport>>(File.ReadAllText(FilePath)) ?? new() : new(); }
            catch { return new(); }
        }
    }

    public static void Add(SessionReport r)
    {
        lock (Lock)
        {
            var list = All();
            list.Insert(0, r);
            try { File.WriteAllText(FilePath, JsonSerializer.Serialize(list.Take(200).ToList())); } catch { }
        }
    }

    public static void Delete(string id)
    {
        lock (Lock)
        {
            var list = All();
            list.RemoveAll(x => x.Id == id);
            try { File.WriteAllText(FilePath, JsonSerializer.Serialize(list)); } catch { }
        }
    }

    public static double PlayMinutes(string gameId) => All().Where(s => s.GameId == gameId).Sum(s => s.Minutes);

    /// <summary>Concluzii simple, pe înțelesul oricui. Format: "ok|text", "warn|text", "bad|text".</summary>
    public static List<string> Analyze(SessionReport r)
    {
        var o = new List<string>();
        if (!r.HasFps) o.Add("info|" + Loc.T("rep.nofps"));
        else
        {
            if (r.Low1 > 0 && r.Low1 < r.AvgFps * 0.5) o.Add("warn|" + Loc.F("rep.pacing", r.Low1.ToString("0"), r.AvgFps.ToString("0")));
            else o.Add("ok|" + Loc.F("rep.smooth", r.AvgFps.ToString("0"), r.Low1.ToString("0")));
            double perHour = r.Minutes > 0 ? r.Stutters / (r.Minutes / 60) : 0;
            if (r.Stutters > 0 && perHour > 20)
            {
                var culprit = r.StutterEvents.Where(s => s.Culprit != null).GroupBy(s => s.Culprit).OrderByDescending(g => g.Count()).FirstOrDefault()?.Key;
                o.Add("warn|" + (culprit != null ? Loc.F("rep.stutter.culprit", r.Stutters, culprit) : Loc.F("rep.stutter", r.Stutters)));
            }
        }
        if (r.MaxCpuTemp >= 95) o.Add("bad|" + Loc.F("rep.cpu.hot", r.MaxCpuTemp.ToString("0")));
        else if (r.MaxCpuTemp >= 85) o.Add("warn|" + Loc.F("rep.cpu.warm", r.MaxCpuTemp.ToString("0")));
        else if (r.MaxCpuTemp > 0) o.Add("ok|" + Loc.F("rep.cpu.ok", r.MaxCpuTemp.ToString("0")));
        if (r.MaxGpuTemp >= 87) o.Add("bad|" + Loc.F("rep.gpu.hot", r.MaxGpuTemp.ToString("0")));
        else if (r.MaxGpuTemp >= 80) o.Add("warn|" + Loc.F("rep.gpu.warm", r.MaxGpuTemp.ToString("0")));
        else if (r.MaxGpuTemp > 0) o.Add("ok|" + Loc.F("rep.gpu.ok", r.MaxGpuTemp.ToString("0")));
        if (r.AvgGpuLoad >= 95) o.Add("info|" + Loc.T("rep.gpubound"));
        else if (r.AvgGpuLoad > 0 && r.AvgGpuLoad < 75 && r.HasFps) o.Add("info|" + Loc.T("rep.cpubound"));
        if (r.MaxRamPct >= 90) o.Add("warn|" + Loc.F("rep.ram", r.MaxRamPct.ToString("0")));
        return o;
    }
}
