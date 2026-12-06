using System.Collections.ObjectModel;
using System.Windows;
using ConstaOptimise.Core;
using ConstaOptimise.Services;

namespace ConstaOptimise.ViewModels;

/// <summary>Un rând din „Ce poți face cu conexiunea asta”: gaming, streaming, apeluri video, upload.</summary>
public sealed class NetVerdict
{
    public string Icon { get; init; }
    public string Title { get; init; }
    public string Text { get; init; }
    /// <summary>"ok" | "warn" | "bad"</summary>
    public string Level { get; init; }
}

public sealed class NetworkViewModel : ObservableObject, IPageActivated, IDisposable
{
    public ObservableCollection<NetAppUsage> Apps { get; } = new();
    public ObservableCollection<SpeedResult> History { get; } = new();
    public ObservableCollection<NetVerdict> Verdicts { get; } = new();

    private readonly Queue<double> _downH = new(), _upH = new();
    private CancellationTokenSource _cts;
    private readonly System.Windows.Threading.DispatcherTimer _appsTimer;
    private readonly Action<HwSnapshot> _onSnap;
    public void Dispose() { HardwareMonitorService.Instance.Updated -= _onSnap; _appsTimer.Stop(); _cts?.Cancel(); }

    public NetworkViewModel()
    {
        StartCommand = new AsyncRelayCommand(RunAsync, () => !IsRunning);
        CancelCommand = new RelayCommand(() => _cts?.Cancel(), () => IsRunning);
        RefreshAppsCommand = new AsyncRelayCommand(LoadAppsAsync);
        _onSnap = s => Application.Current?.Dispatcher.InvokeAsync(() => OnSnapshot(s));
        HardwareMonitorService.Instance.Updated += _onSnap;
        foreach (var h in NetworkService.History()) History.Add(h);
        var last = History.FirstOrDefault();
        if (last != null) ShowResult(last, animate: false);
        _appsTimer = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromSeconds(5) };
        _appsTimer.Tick += async (_, _) => { if (Application.Current?.MainWindow?.IsVisible == true) await LoadAppsAsync(); };
    }

    public AsyncRelayCommand StartCommand { get; }
    public RelayCommand CancelCommand { get; }
    public AsyncRelayCommand RefreshAppsCommand { get; }

    public void OnActivated()
    {
        _ = LoadAppsAsync();
        _ = Task.Run(NetworkService.PrimaryAdapter).ContinueWith(t => Application.Current.Dispatcher.InvokeAsync(() => Adapter = t.Result));
        _appsTimer.Start();
    }

    // ---------------- trafic live ----------------
    private string _liveDown = "—"; public string LiveDown { get => _liveDown; set => Set(ref _liveDown, value); }
    private string _liveUp = "—"; public string LiveUp { get => _liveUp; set => Set(ref _liveUp, value); }
    private double[] _downHistory; public double[] DownHistory { get => _downHistory; set => Set(ref _downHistory, value); }
    private double[] _upHistory; public double[] UpHistory { get => _upHistory; set => Set(ref _upHistory, value); }
    private double _histMax = 1; public double HistMax { get => _histMax; set => Set(ref _histMax, value); }

    private void OnSnapshot(HwSnapshot s)
    {
        if (s == null) return;
        LiveDown = Fmt.Speed(s.NetDown); LiveUp = Fmt.Speed(s.NetUp);
        DownHistory = Push(_downH, s.NetDown); UpHistory = Push(_upH, s.NetUp);
        HistMax = Math.Max(64 * 1024, Math.Max(_downH.Max(), _upH.Max()) * 1.15);
    }

    private static double[] Push(Queue<double> q, double v)
    {
        q.Enqueue(v); while (q.Count > 60) q.Dequeue();
        return q.ToArray();
    }

    private AdapterInfo _adapter; public AdapterInfo Adapter { get => _adapter; set => Set(ref _adapter, value); }

    private async Task LoadAppsAsync()
    {
        var list = await Task.Run(() => NetworkService.ConnectedApps(8));
        Apps.Clear();
        foreach (var a in list) Apps.Add(a);
    }

    // ---------------- test de viteză ----------------
    private bool _isRunning; public bool IsRunning { get => _isRunning; set { Set(ref _isRunning, value); OnPropertyChanged(nameof(StartText)); System.Windows.Input.CommandManager.InvalidateRequerySuggested(); } }
    public string StartText => IsRunning ? Loc.T("net.running") : HasResult ? Loc.T("net.again") : Loc.T("net.start");

    private double _gauge; public double Gauge { get => _gauge; set => Set(ref _gauge, value); }
    private bool _gaugeUpload; public bool GaugeUpload { get => _gaugeUpload; set => Set(ref _gaugeUpload, value); }
    private string _phaseText; public string PhaseText { get => _phaseText ?? Loc.T("net.ready"); set => Set(ref _phaseText, value); }
    private double _phaseProgress; public double PhaseProgress { get => _phaseProgress; set => Set(ref _phaseProgress, value); }

    private string _ping = "—", _jitter = "—", _down = "—", _up = "—", _pingDown = "—", _pingUp = "—";
    public string Ping { get => _ping; set => Set(ref _ping, value); }
    public string Jitter { get => _jitter; set => Set(ref _jitter, value); }
    public string Download { get => _down; set => Set(ref _down, value); }
    public string Upload { get => _up; set => Set(ref _up, value); }
    public string PingDown { get => _pingDown; set => Set(ref _pingDown, value); }
    public string PingUp { get => _pingUp; set => Set(ref _pingUp, value); }

    private string _isp = "—", _server = "—", _ip = "";
    public string Isp { get => _isp; set => Set(ref _isp, value); }
    public string Server { get => _server; set { Set(ref _server, value); OnPropertyChanged(nameof(HasProvider)); } }
    /// <summary>Rândul cu furnizorul și serverul apare doar când îi știm.</summary>
    public bool HasProvider => (!string.IsNullOrEmpty(Isp) && Isp != "—") || (!string.IsNullOrEmpty(Server) && Server != "—");
    public string PublicIp { get => _ip; set => Set(ref _ip, value); }

    private bool _hasResult; public bool HasResult { get => _hasResult; set { Set(ref _hasResult, value); OnPropertyChanged(nameof(StartText)); } }

    private static string Ms(double v) => v > 0 ? v.ToString("0") : "—";
    private static string Mb(double v) => v <= 0 ? "—" : v >= 100 ? v.ToString("0") : v.ToString("0.0");

    private async Task RunAsync()
    {
        IsRunning = true;
        Ping = Jitter = Download = Upload = PingDown = PingUp = "—";
        Verdicts.Clear();
        Gauge = 0; GaugeUpload = false;
        _cts = new CancellationTokenSource();
        var progress = new Progress<SpeedProgress>(p =>
        {
            PhaseProgress = p.Fraction;
            switch (p.Phase)
            {
                case SpeedPhase.Connecting: PhaseText = Loc.T("net.p.connect"); break;
                case SpeedPhase.Ping: PhaseText = Loc.T("net.p.ping"); break;
                case SpeedPhase.Download: PhaseText = Loc.T("net.p.down"); GaugeUpload = false; Gauge = p.Mbps; Download = Mb(p.Mbps); break;
                case SpeedPhase.Upload:
                    if (!GaugeUpload) { GaugeUpload = true; Gauge = 0; }
                    PhaseText = Loc.T("net.p.up"); Gauge = p.Mbps; Upload = Mb(p.Mbps); break;
            }
        });
        try
        {
            var r = await Task.Run(() => NetworkService.RunAsync(progress, _cts.Token));
            ShowResult(r, animate: true);
            History.Insert(0, r);
            while (History.Count > 15) History.RemoveAt(History.Count - 1);
            Toast.Show(Loc.F("net.done", Mb(r.DownloadMbps), Mb(r.UploadMbps), Ms(r.PingMs)), ToastKind.Success);
        }
        catch (OperationCanceledException) { PhaseText = Loc.T("net.cancelled"); Gauge = 0; }
        catch (Exception ex)
        {
            PhaseText = Loc.T("net.failed"); Gauge = 0;
            Toast.Show(Loc.T("net.failed") + " " + ex.Message, ToastKind.Error);
        }
        finally { IsRunning = false; PhaseProgress = 0; }
    }

    private void ShowResult(SpeedResult r, bool animate)
    {
        Ping = Ms(r.PingMs); Jitter = Ms(r.JitterMs); Download = Mb(r.DownloadMbps); Upload = Mb(r.UploadMbps);
        if (r.UploadMbps > 0) { Settings.Current.LastUploadMbps = r.UploadMbps; Settings.Save(); }
        PingDown = Ms(r.PingDownMs); PingUp = Ms(r.PingUpMs);
        Isp = string.IsNullOrEmpty(r.Isp) ? "—" : r.Isp; Server = string.IsNullOrEmpty(r.Server) ? "—" : r.Server; PublicIp = r.Ip ?? "";
        GaugeUpload = false; Gauge = r.DownloadMbps;
        PhaseText = animate ? Loc.T("net.p.done") : Loc.F("net.last", r.When.ToString("dd.MM.yyyy HH:mm"));
        HasResult = true;
        BuildVerdicts(r);
    }

    private void BuildVerdicts(SpeedResult r)
    {
        Verdicts.Clear();
        // gaming: contează ping-ul, jitter-ul și cât crește ping-ul când cineva descarcă (bufferbloat)
        double bloat = Math.Max(r.PingDownMs, r.PingUpMs) - r.PingMs;
        string g = r.PingMs <= 30 && r.JitterMs <= 8 && bloat < 60 ? "ok" : r.PingMs <= 60 && r.JitterMs <= 20 ? "warn" : "bad";
        Verdicts.Add(new NetVerdict { Icon = "", Title = Loc.T("net.v.gaming"), Level = g,
            Text = g == "ok" ? Loc.T("net.v.gaming.ok") : bloat >= 60 ? Loc.F("net.v.gaming.bloat", Ms(bloat)) : Loc.T("net.v.gaming.warn") });
        string s = r.DownloadMbps >= 25 ? "ok" : r.DownloadMbps >= 10 ? "warn" : "bad";
        Verdicts.Add(new NetVerdict { Icon = "", Title = Loc.T("net.v.stream"), Level = s,
            Text = s == "ok" ? Loc.T("net.v.stream.ok") : s == "warn" ? Loc.T("net.v.stream.warn") : Loc.T("net.v.stream.bad") });
        string v = r.UploadMbps >= 5 && r.PingMs <= 80 ? "ok" : r.UploadMbps >= 2 ? "warn" : "bad";
        Verdicts.Add(new NetVerdict { Icon = "", Title = Loc.T("net.v.call"), Level = v, Text = v == "ok" ? Loc.T("net.v.call.ok") : Loc.T("net.v.call.warn") });
        string u = r.UploadMbps >= 20 ? "ok" : r.UploadMbps >= 6 ? "warn" : "bad";
        Verdicts.Add(new NetVerdict { Icon = "", Title = Loc.T("net.v.live"), Level = u, Text = u == "ok" ? Loc.T("net.v.live.ok") : u == "warn" ? Loc.T("net.v.live.warn") : Loc.T("net.v.live.bad") });
    }
}
