using System.Diagnostics;
using System.Text.RegularExpressions;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

/// <summary>
/// Cât timp rulează jocul, programele din fundal care încep să mănânce procesor sunt „temperate” temporar:
/// prioritate „Sub normal” + Efficiency mode (EcoQoS), exact ce face Task Manager-ul din Windows 11 și ProBalance din Process Lasso.
/// Jocul nu e ridicat la prioritate „High” (aceea concurează cu Windows-ul însuși: desktopul, sunetul, mouse-ul, și poate scădea FPS-ul).
/// Când programul se liniștește sau jocul se închide, totul revine exact cum era.
/// </summary>
public sealed class BackgroundGuard : IDisposable
{
    // nu atingem: Windows, sunetul, streaming / voce, anti-cheat, aplicațiile plăcii video și CONSTA
    private static readonly Regex Skip = new(
        @"^(obs\d*|obs-browser-page|Streamlabs.*|XSplit.*|Discord.*|TeamSpeak.*|ts3client.*|Mumble|audiodg|PresentMon.*|nvcontainer|NVIDIA.*|nvsphelper64|NVDisplay.*|RadeonSoftware|AMDRS.*|amdow|Intel.*Graphics.*|IGCC.*|vgc|vgk|vgtray|EasyAntiCheat.*|BEService.*|BattlEye.*|FACEIT.*|faceit.*|EAAntiCheat.*|Vanguard.*|CONSTA.*|ConstaBench|MsMpEng|NisSrv|SgrmBroker|csrss|dwm|lsass|wininit|winlogon|services|smss|System|Registry|Idle|Memory Compression|fontdrvhost|sihost|ctfmon|TextInputHost|explorer)$",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    private const double SystemBusy = 60;     // % din tot procesorul
    private const double HogCpu = 8;          // % din tot procesorul, pentru un singur program
    private const int HitsToRestrain = 2;     // două măsurători la rând (~4 s)
    private const int QuietToRelease = 5;     // ~10 s liniștit

    private readonly int _gamePid;
    private readonly string _gameName, _gameDir;
    private readonly int _session = Process.GetCurrentProcess().SessionId;
    private readonly Dictionary<int, TimeSpan> _prev = new();
    private readonly Dictionary<int, int> _hits = new(), _quiet = new();
    private readonly Dictionary<int, (string name, ProcessPriorityClass prio)> _restrained = new();
    private long _idle0, _kernel0, _user0;
    private DateTime _t0;
    private System.Threading.Timer _timer;
    private readonly object _lock = new();

    /// <summary>Numele programelor temperate în sesiune (pentru raport).</summary>
    public HashSet<string> Touched { get; } = new(StringComparer.OrdinalIgnoreCase);

    public BackgroundGuard(int gamePid, string gameName, string gameDir)
    {
        _gamePid = gamePid; _gameName = gameName ?? ""; _gameDir = string.IsNullOrEmpty(gameDir) ? null : gameDir.TrimEnd('\\') + "\\";
    }

    public void Start()
    {
        Native.GetSystemTimes(out _idle0, out _kernel0, out _user0);
        _t0 = DateTime.UtcNow;
        _timer = new System.Threading.Timer(_ => Tick(), null, 2000, 2000);
    }

    private void Tick()
    {
        lock (_lock)
        {
            try
            {
                Native.GetSystemTimes(out long idle, out long kernel, out long user);
                long busy = (kernel - _kernel0) + (user - _user0) - (idle - _idle0), total = (kernel - _kernel0) + (user - _user0);
                double sysCpu = total > 0 ? busy * 100.0 / total : 0;
                _idle0 = idle; _kernel0 = kernel; _user0 = user;
                var now = DateTime.UtcNow;
                double wallMs = (now - _t0).TotalMilliseconds * Environment.ProcessorCount;
                _t0 = now;

                var seen = new HashSet<int>();
                foreach (var p in Process.GetProcesses())
                {
                    using (p)
                    {
                        int pid = p.Id;
                        if (pid <= 4 || pid == _gamePid || pid == Environment.ProcessId) continue;
                        TimeSpan t;
                        try { if (p.SessionId != _session) continue; t = p.TotalProcessorTime; } catch { continue; }
                        seen.Add(pid);
                        double cpu = _prev.TryGetValue(pid, out var t1) && wallMs > 0 ? (t - t1).TotalMilliseconds * 100 / wallMs : 0;
                        _prev[pid] = t;

                        if (_restrained.ContainsKey(pid))
                        {
                            _quiet[pid] = cpu < 2 ? _quiet.GetValueOrDefault(pid) + 1 : 0;
                            if (_quiet[pid] >= QuietToRelease) Release(p);
                            continue;
                        }
                        if (sysCpu >= SystemBusy && cpu >= HogCpu && Allowed(p))
                        {
                            _hits[pid] = _hits.GetValueOrDefault(pid) + 1;
                            if (_hits[pid] >= HitsToRestrain) Restrain(p);
                        }
                        else _hits.Remove(pid);
                    }
                }
                foreach (var dead in _prev.Keys.Where(k => !seen.Contains(k)).ToList())
                {
                    _prev.Remove(dead); _hits.Remove(dead); _quiet.Remove(dead); _restrained.Remove(dead);
                }
            }
            catch { }
        }
    }

    private bool Allowed(Process p)
    {
        string n = p.ProcessName;
        if (Skip.IsMatch(n) || BoostService.Protected.Contains(n)) return false;
        // procesele aceluiași joc (ex. FiveM_GTAProcess, FiveM_ChromeBrowser) sau din folderul lui
        if (_gameName.Length >= 4 && n.StartsWith(_gameName.Split('_', '.', ' ')[0], StringComparison.OrdinalIgnoreCase)) return false;
        if (_gameDir != null)
        {
            try { string path = p.MainModule?.FileName; if (path != null && path.StartsWith(_gameDir, StringComparison.OrdinalIgnoreCase)) return false; }
            catch { return false; } // fără acces = proces protejat / ridicat; nu-l atingem
        }
        return true;
    }

    private void Restrain(Process p)
    {
        try
        {
            var prio = p.PriorityClass;
            if (prio is ProcessPriorityClass.Idle or ProcessPriorityClass.BelowNormal) return;
            p.PriorityClass = ProcessPriorityClass.BelowNormal;
            SetEco(p, true);
            _restrained[p.Id] = (p.ProcessName, prio);
            _quiet[p.Id] = 0;
            Touched.Add(p.ProcessName);
        }
        catch { }
    }

    private void Release(Process p)
    {
        if (!_restrained.TryGetValue(p.Id, out var r)) return;
        try { p.PriorityClass = r.prio; SetEco(p, false); } catch { }
        _restrained.Remove(p.Id); _hits.Remove(p.Id); _quiet.Remove(p.Id);
    }

    private static void SetEco(Process p, bool on)
    {
        try
        {
            var s = new Native.PROCESS_POWER_THROTTLING_STATE
            {
                Version = 1,
                ControlMask = on ? Native.PROCESS_POWER_THROTTLING_EXECUTION_SPEED : 0, // 0 = Windows decide din nou singur
                StateMask = on ? Native.PROCESS_POWER_THROTTLING_EXECUTION_SPEED : 0,
            };
            Native.SetProcessInformation(p.Handle, Native.ProcessPowerThrottling, ref s, System.Runtime.InteropServices.Marshal.SizeOf<Native.PROCESS_POWER_THROTTLING_STATE>());
        }
        catch { }
    }

    public void Dispose()
    {
        _timer?.Dispose();
        lock (_lock)
        {
            foreach (var pid in _restrained.Keys.ToList())
            {
                try { using var p = Process.GetProcessById(pid); Release(p); } catch { }
            }
            _restrained.Clear();
        }
    }
}
