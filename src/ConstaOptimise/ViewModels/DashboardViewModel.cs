using System.Collections.ObjectModel;
using System.Windows;
using System.Windows.Media;
using ConstaOptimise.Core;
using ConstaOptimise.Services;

namespace ConstaOptimise.ViewModels;

public sealed class DiskUsage
{
    public string Name { get; init; }
    public string Text { get; init; }
    public double Percent { get; init; }
    public bool Low { get; init; }
}

public sealed class WidgetVM : ObservableObject
{
    public string Id { get; init; }
    public int Span { get; init; }
    public DashboardViewModel D { get; init; }
    public string Title => Loc.T("w." + Id);
    public string Size => Span switch { 1 => Loc.T("w.size.s"), 2 => Loc.T("w.size.m"), _ => Loc.T("w.size.l") };
    private bool _visible = true; public bool IsVisible { get => _visible; set { if (Set(ref _visible, value)) D?.SaveLayout(); } }
}

public sealed class DashboardViewModel : ObservableObject, IDisposable, IPageActivated
{
    // ---------------- Before & After ----------------
    private bool _baVisible; public bool BaVisible { get => _baVisible; set => Set(ref _baVisible, value); }
    private string _baTitle, _baText, _baButton, _baBig; private string _baLevel = "ok";
    public string BaTitle { get => _baTitle; set => Set(ref _baTitle, value); }
    public string BaText { get => _baText; set => Set(ref _baText, value); }
    public string BaButton { get => _baButton; set => Set(ref _baButton, value); }
    public string BaBig { get => _baBig; set { Set(ref _baBig, value); OnPropertyChanged(nameof(BaHasBig)); } }
    public bool BaHasBig => !string.IsNullOrEmpty(BaBig);
    public string BaLevel { get => _baLevel; set => Set(ref _baLevel, value); }
    private RelayCommand _baCommand; public RelayCommand BaCommand => _baCommand ??= new RelayCommand(() => _navigate?.Invoke("bench"));

    public void OnActivated() => RefreshBa();

    /// <summary>Cardul de progres: test înainte → optimizări → test după → rezultatul (rămâne 7 zile după ce e gata).</summary>
    private void RefreshBa()
    {
        try
        {
            var runs = BenchmarkService.Load();
            var before = runs.FirstOrDefault(r => r.Label == "before" && r.Mode is "stages" or "gamestages" or "game");
            var after = before == null ? null : runs.FirstOrDefault(r => r.Label == "after" && r.Mode == before.Mode && r.Game == before.Game && r.When > before.When);
            BaBig = null;
            if (before == null)
            {
                BaTitle = Loc.T("dash.ba.t1"); BaText = Loc.T("dash.ba.d1"); BaButton = Loc.T("dash.ba.b1"); BaVisible = true;
            }
            else if (after == null)
            {
                int changes = HistoryService.All.Count(e => e.When > before.When && !e.Undone);
                BaTitle = Loc.T(changes == 0 ? "dash.ba.t2" : "dash.ba.t3");
                BaText = changes == 0 ? Loc.F("dash.ba.d2", before.AvgFps.ToString("0")) : Loc.F("dash.ba.d3", changes);
                BaButton = Loc.T(changes == 0 ? "dash.ba.b2" : "dash.ba.b3");
                BaVisible = true;
            }
            else
            {
                double d = before.AvgFps > 0 ? (after.AvgFps - before.AvgFps) / before.AvgFps * 100 : 0;
                // testul FPS Boost e măsurat de două ori: sub marja lui de eroare arătăm „≈0%”, nu un minus / plus fals
                double thr = before.Repeats >= 2 && after.Repeats >= 2 ? Math.Max(2, Math.Max(before.NoisePct ?? 0, after.NoisePct ?? 0) * 1.5) : 3;
                BaBig = Math.Abs(d) < thr ? "≈0%" : (d >= 0 ? "+" : "") + d.ToString("0") + "%";
                BaLevel = d >= thr ? "ok" : d <= -thr ? "bad" : "same";
                BaTitle = Loc.T("dash.ba.t4");
                BaText = Loc.F("dash.ba.d4", before.AvgFps.ToString("0"), after.AvgFps.ToString("0"), before.Low1.ToString("0"), after.Low1.ToString("0"));
                BaButton = Loc.T("dash.ba.b4");
                BaVisible = (DateTime.Now - after.When).TotalDays < 7;
            }
        }
        catch { BaVisible = false; }
    }

    private readonly Action<HwSnapshot> _onSnap;
    private readonly Action _onSeason;
    /// <summary>Oprește actualizările live (pagina e reconstruită, de ex. după schimbarea limbii).</summary>
    public void Dispose() { HardwareMonitorService.Instance.Updated -= _onSnap; SeasonalTheme.Changed -= _onSeason; }

    private readonly Action<string> _navigate;
    private readonly Queue<double> _cpuTempH = new(), _gpuTempH = new(), _cpuLoadH = new(), _gpuLoadH = new();
    private int _tick;
    private DateTime _boot = DateTime.Now - TimeSpan.FromMilliseconds(Environment.TickCount64);
    private int _startupCount = -1;
    private bool _loadingLayout;

    /// <summary>Widget-urile dashboard-ului principal (nu se pot modifica).</summary>
    public static readonly (string id, int span)[] Default =
    {
        ("cpuTemp", 1), ("cpuLoad", 1), ("gpuTemp", 1), ("gpuLoad", 1),
        ("score", 2), ("temps", 2), ("ram", 1), ("vram", 1), ("power", 1), ("network", 1), ("disks", 4),
    };
    /// <summary>Toate widget-urile disponibile pentru dashboard-ul personalizat.</summary>
    public static readonly (string id, int span)[] Catalog =
    {
        ("cpuTemp", 1), ("cpuLoad", 1), ("gpuTemp", 1), ("gpuLoad", 1), ("score", 2), ("temps", 2), ("loads", 2),
        ("ram", 1), ("vram", 1), ("power", 1), ("network", 1), ("clocks", 1), ("gpuinfo", 1), ("fans", 1), ("uptime", 1),
        ("quick", 2), ("system", 2), ("disks", 4),
    };

    public AsyncRelayCommand InstallDriverCommand { get; }
    private bool _canInstallDriver; public bool CanInstallDriver { get => _canInstallDriver; set => Set(ref _canInstallDriver, value); }

    public DashboardViewModel(Action<string> navigate)
    {
        _navigate = navigate;
        GoCleanCommand = new RelayCommand(() => _navigate("cleaner"));
        InstallDriverCommand = new AsyncRelayCommand(async () =>
        {
            Toast.Show(Loc.T("dash.driver.installing"), ToastKind.Info);
            bool ok = await HardwareMonitorService.Instance.InstallDriverAsync();
            Toast.Show(Loc.T(ok ? "dash.driver.ok" : "dash.driver.fail"), ok ? ToastKind.Success : ToastKind.Error);
            if (ok) { SensorHint = null; CanInstallDriver = false; }
        });
        GoBoostCommand = new RelayCommand(() => _navigate("boost"));
        GoMaintenanceCommand = new RelayCommand(() => _navigate("maintenance"));
        FreeRamCommand = new AsyncRelayCommand(async () =>
        {
            var (b, a) = await Task.Run(BoostService.FreeRam);
            Toast.Show(Loc.F("boost.ramfreed", Fmt.Bytes(Math.Max(0, b - a))), ToastKind.Success);
        });
        EditCommand = new RelayCommand(() => { if (!IsCustom) IsCustom = true; IsEditing = !IsEditing; });
        ResetCommand = new RelayCommand(() => { Settings.Current.DashboardWidgets = null; Settings.Save(); BuildLayout(); });
        MoveUpCommand = new RelayCommand(p => Move(p as WidgetVM, -1));
        MoveDownCommand = new RelayCommand(p => Move(p as WidgetVM, 1));

        _isCustom = Settings.Current.DashboardCustom;
        BuildLayout();

        _onSnap = s => Application.Current?.Dispatcher.InvokeAsync(() => Apply(s));
        HardwareMonitorService.Instance.Updated += _onSnap;
        if (HardwareMonitorService.Instance.Last != null) Apply(HardwareMonitorService.Instance.Last);
        _onSeason = () => Greeting = Greet();
        SeasonalTheme.Changed += _onSeason;
        _ = LoadStaticAsync();
    }

    public RelayCommand GoCleanCommand { get; }
    public RelayCommand GoBoostCommand { get; }
    public RelayCommand GoMaintenanceCommand { get; }
    public AsyncRelayCommand FreeRamCommand { get; }
    public RelayCommand EditCommand { get; }
    public RelayCommand ResetCommand { get; }
    public RelayCommand MoveUpCommand { get; }
    public RelayCommand MoveDownCommand { get; }

    // ---------------- layout ----------------
    public ObservableCollection<WidgetVM> Widgets { get; } = new();
    /// <summary>Toate widget-urile (pentru panoul de editare), în ordinea din dashboard-ul personalizat.</summary>
    public ObservableCollection<WidgetVM> AllWidgets { get; } = new();

    private bool _isCustom;
    public bool IsCustom
    {
        get => _isCustom;
        set
        {
            if (!Set(ref _isCustom, value)) return;
            Settings.Current.DashboardCustom = value; Settings.Save();
            if (!value) IsEditing = false;
            OnPropertyChanged(nameof(IsMain));
            BuildLayout();
        }
    }
    public bool IsMain { get => !IsCustom; set => IsCustom = !value; }

    private bool _isEditing; public bool IsEditing { get => _isEditing; set => Set(ref _isEditing, value); }

    private void BuildLayout()
    {
        _loadingLayout = true;
        AllWidgets.Clear();
        var saved = Settings.Current.DashboardWidgets;
        var order = saved != null && saved.Count > 0 ? saved : Default.Select(d => d.id).ToList();
        foreach (var id in order)
        {
            var c = Catalog.FirstOrDefault(x => x.id == id);
            if (c.id != null) AllWidgets.Add(new WidgetVM { Id = c.id, Span = c.span, D = this, IsVisible = true });
        }
        foreach (var c in Catalog.Where(c => AllWidgets.All(w => w.Id != c.id)))
            AllWidgets.Add(new WidgetVM { Id = c.id, Span = c.span, D = this, IsVisible = false });
        _loadingLayout = false;
        RefreshWidgets();
    }

    private void RefreshWidgets()
    {
        Widgets.Clear();
        var src = IsCustom ? AllWidgets.Where(w => w.IsVisible) : Default.Select(d => new WidgetVM { Id = d.id, Span = d.span, D = this });
        foreach (var w in src) Widgets.Add(w);
    }

    public void SaveLayout()
    {
        if (_loadingLayout) return;
        Settings.Current.DashboardWidgets = AllWidgets.Where(w => w.IsVisible).Select(w => w.Id).ToList();
        Settings.Save();
        RefreshWidgets();
    }

    private void Move(WidgetVM w, int dir)
    {
        if (w == null) return;
        int i = AllWidgets.IndexOf(w), j = i + dir;
        if (i < 0 || j < 0 || j >= AllWidgets.Count) return;
        AllWidgets.Move(i, j);
        SaveLayout();
    }

    // ---------------- date ----------------
    private async Task LoadStaticAsync()
    {
        var s = await SystemInfoService.GetAsync();
        OsName = s.OsName; ComputerName = s.ComputerName;
        if (s.BootTime > DateTime.MinValue) _boot = s.BootTime;
        CpuName ??= s.CpuName; GpuName ??= s.GpuName; RamSpec = s.RamText;
        _startupCount = await Task.Run(() => StartupService.Load().Count(i => i.IsEnabled));
    }

    private string _greeting = Greet(); public string Greeting { get => _greeting; set => Set(ref _greeting, value); }
    private static string Greet()
    {
        int h = DateTime.Now.Hour;
        string name = AccountService.Current?.DisplayName;
        string g = SeasonalTheme.Active ? Loc.T("xmas.greet") : Loc.T(h < 5 ? "dash.night" : h < 12 ? "dash.morning" : h < 18 ? "dash.day" : "dash.evening");
        return string.IsNullOrEmpty(name) ? g : $"{g}, {name}";
    }

    private string _osName; public string OsName { get => _osName; set => Set(ref _osName, value); }
    private string _computerName; public string ComputerName { get => _computerName; set => Set(ref _computerName, value); }
    private string _uptime; public string Uptime { get => _uptime; set => Set(ref _uptime, value); }
    private string _ramSpec; public string RamSpec { get => _ramSpec; set => Set(ref _ramSpec, value); }
    private string _cpuName; public string CpuName { get => _cpuName; set => Set(ref _cpuName, value); }
    private string _gpuName; public string GpuName { get => _gpuName; set => Set(ref _gpuName, value); }

    private double _cpuTemp = double.NaN; public double CpuTemp { get => _cpuTemp; set => Set(ref _cpuTemp, value); }
    private double _cpuLoad = double.NaN; public double CpuLoad { get => _cpuLoad; set => Set(ref _cpuLoad, value); }
    private double _gpuTemp = double.NaN; public double GpuTemp { get => _gpuTemp; set => Set(ref _gpuTemp, value); }
    private double _gpuLoad = double.NaN; public double GpuLoad { get => _gpuLoad; set => Set(ref _gpuLoad, value); }

    private string _cpuClock = ""; public string CpuClock { get => _cpuClock; set => Set(ref _cpuClock, value); }
    private string _gpuClock = ""; public string GpuClock { get => _gpuClock; set => Set(ref _gpuClock, value); }
    private string _gpuMemClock = "—"; public string GpuMemClock { get => _gpuMemClock; set => Set(ref _gpuMemClock, value); }
    private string _cpuPower = "—"; public string CpuPower { get => _cpuPower; set => Set(ref _cpuPower, value); }
    private string _gpuPower = "—"; public string GpuPower { get => _gpuPower; set => Set(ref _gpuPower, value); }
    private string _totalPower = "—"; public string TotalPower { get => _totalPower; set => Set(ref _totalPower, value); }
    private string _gpuHotspot = "—"; public string GpuHotspot { get => _gpuHotspot; set => Set(ref _gpuHotspot, value); }
    private string _gpuFan = "—"; public string GpuFan { get => _gpuFan; set => Set(ref _gpuFan, value); }

    private string _ramText = "—"; public string RamText { get => _ramText; set => Set(ref _ramText, value); }
    private double _ramPercent; public double RamPercent { get => _ramPercent; set => Set(ref _ramPercent, value); }
    private string _vramText = "—"; public string VramText { get => _vramText; set => Set(ref _vramText, value); }
    private double _vramPercent; public double VramPercent { get => _vramPercent; set => Set(ref _vramPercent, value); }

    private string _netDown = "—"; public string NetDown { get => _netDown; set => Set(ref _netDown, value); }
    private string _netUp = "—"; public string NetUp { get => _netUp; set => Set(ref _netUp, value); }
    public ObservableCollection<FanReading> Fans { get; } = new();

    private double[] _cpuTempHistory; public double[] CpuTempHistory { get => _cpuTempHistory; set => Set(ref _cpuTempHistory, value); }
    private double[] _gpuTempHistory; public double[] GpuTempHistory { get => _gpuTempHistory; set => Set(ref _gpuTempHistory, value); }
    private double[] _cpuLoadHistory; public double[] CpuLoadHistory { get => _cpuLoadHistory; set => Set(ref _cpuLoadHistory, value); }
    private double[] _gpuLoadHistory; public double[] GpuLoadHistory { get => _gpuLoadHistory; set => Set(ref _gpuLoadHistory, value); }

    public ObservableCollection<DiskUsage> Disks { get; } = new();
    /// <summary>Discurile ocupă toată lățimea cardului: 2 discuri = 2 coloane, nu 2 din 3.</summary>
    private int _diskColumns = 3; public int DiskColumns { get => _diskColumns; set => Set(ref _diskColumns, value); }

    private int _score = 100; public int Score { get => _score; set => Set(ref _score, value); }
    private string _scoreText = ""; public string ScoreText { get => _scoreText; set => Set(ref _scoreText, value); }
    private Brush _scoreBrush = Brushes.White; public Brush ScoreBrush { get => _scoreBrush; set => Set(ref _scoreBrush, value); }
    public ObservableCollection<string> Tips { get; } = new();

    private string _sensorHint; public string SensorHint { get => _sensorHint; set { Set(ref _sensorHint, value); OnPropertyChanged(nameof(HasSensorHint)); } }
    public bool HasSensorHint => !string.IsNullOrEmpty(SensorHint);

    private static double N(float? v) => v.HasValue ? v.Value : double.NaN;
    private static double[] Push(Queue<double> q, double v)
    {
        q.Enqueue(double.IsNaN(v) ? 0 : v);
        while (q.Count > 60) q.Dequeue();
        return q.ToArray();
    }

    private void Apply(HwSnapshot s)
    {
        if (s == null) return;
        _tick++;
        CpuName = s.CpuName ?? CpuName; GpuName = s.GpuName ?? GpuName;
        CpuTemp = N(s.CpuTemp); CpuLoad = N(s.CpuLoad); GpuTemp = N(s.GpuTemp); GpuLoad = N(s.GpuLoad);
        CpuClock = s.CpuClock > 0 ? $"{s.CpuClock / 1000:0.00} GHz" : "";
        GpuClock = s.GpuClock > 0 ? $"{s.GpuClock:0} MHz" : "";
        GpuMemClock = s.GpuMemClock > 0 ? $"{s.GpuMemClock:0} MHz" : "—";
        CpuPower = s.CpuPower.HasValue ? $"{s.CpuPower:0} W" : "—";
        GpuPower = s.GpuPower.HasValue ? $"{s.GpuPower:0} W" : "—";
        TotalPower = s.CpuPower.HasValue || s.GpuPower.HasValue ? $"{(s.CpuPower ?? 0) + (s.GpuPower ?? 0):0} W" : "—";
        GpuHotspot = s.GpuHotspot.HasValue ? $"{s.GpuHotspot:0}°" : "—";
        GpuFan = s.GpuFanRpm.HasValue ? $"{s.GpuFanRpm:0} RPM" : s.GpuFanPercent.HasValue ? $"{s.GpuFanPercent:0}%" : "—";

        RamPercent = s.RamTotal > 0 ? s.RamUsed * 100 / s.RamTotal : 0;
        RamText = $"{Fmt.Bytes(s.RamUsed)} / {Fmt.Bytes(s.RamTotal)}";
        if (s.VramTotalMb > 0 && s.VramUsedMb.HasValue)
        {
            VramPercent = s.VramUsedMb.Value * 100.0 / s.VramTotalMb.Value;
            VramText = $"{Fmt.Bytes(s.VramUsedMb.Value * 1048576.0)} / {Fmt.Bytes(s.VramTotalMb.Value * 1048576.0)}";
        }
        NetDown = Fmt.Speed(s.NetDown); NetUp = Fmt.Speed(s.NetUp);
        if (_tick % 3 == 1)
        {
            Fans.Clear();
            foreach (var f in s.Fans.Take(6)) Fans.Add(f);
        }
        CpuTempHistory = Push(_cpuTempH, CpuTemp); GpuTempHistory = Push(_gpuTempH, GpuTemp);
        CpuLoadHistory = Push(_cpuLoadH, CpuLoad); GpuLoadHistory = Push(_gpuLoadH, GpuLoad);
        Uptime = Fmt.Uptime(DateTime.Now - _boot);

        if (!s.SensorsAvailable) SensorHint = Loc.T("dash.nosensors") + (string.IsNullOrEmpty(s.SensorError) ? "" : $" ({s.SensorError})");
        else if (!s.CpuTemp.HasValue && _tick > 3)
        {
            bool drv = HardwareMonitorService.DriverInstalled;
            CanInstallDriver = !drv && File.Exists(HardwareMonitorService.DriverSetupPath);
            SensorHint = Loc.T(drv ? "dash.nocputemp" : "dash.nodriver");
        }
        else { SensorHint = null; CanInstallDriver = false; }

        if (_tick == 1 || _tick % 5 == 0) UpdateDisksAndScore();
    }

    private void UpdateDisksAndScore()
    {
        Disks.Clear();
        double sysFree = 100;
        foreach (var d in DriveInfo.GetDrives().Where(x => x.IsReady && x.DriveType == DriveType.Fixed))
        {
            double used = d.TotalSize - d.TotalFreeSpace, pct = d.TotalSize > 0 ? used * 100 / d.TotalSize : 0;
            string label = string.IsNullOrWhiteSpace(d.VolumeLabel) ? Loc.T("dash.localdisk") : d.VolumeLabel;
            Disks.Add(new DiskUsage { Name = $"{label} ({d.Name.TrimEnd('\\')})", Text = Loc.F("dash.free", Fmt.Bytes(d.TotalFreeSpace), Fmt.Bytes(d.TotalSize)), Percent = pct, Low = pct > 90 });
            if (d.Name.StartsWith(Path.GetPathRoot(Environment.SystemDirectory) ?? "C:", StringComparison.OrdinalIgnoreCase)) sysFree = 100 - pct;
        }

        DiskColumns = Math.Clamp(Disks.Count, 1, 3);
        int score = 100; var tips = new List<string>();
        if (CpuTemp >= 90) { score -= 20; tips.Add(Loc.T("tip.cpuhot")); } else if (CpuTemp >= 80) { score -= 8; tips.Add(Loc.T("tip.cpuwarm")); }
        if (GpuTemp >= 87) { score -= 15; tips.Add(Loc.T("tip.gpuhot")); } else if (GpuTemp >= 80) score -= 5;
        if (sysFree < 10) { score -= 20; tips.Add(Loc.T("tip.diskfull")); } else if (sysFree < 20) { score -= 8; tips.Add(Loc.T("tip.disklow")); }
        if (RamPercent > 88) { score -= 12; tips.Add(Loc.T("tip.ramfull")); } else if (RamPercent > 75) score -= 4;
        if (_startupCount > 12) { score -= 10; tips.Add(Loc.F("tip.startup", _startupCount)); } else if (_startupCount > 7) score -= 4;
        if ((DateTime.Now - _boot).TotalDays > 7) { score -= 5; tips.Add(Loc.T("tip.restart")); }
        Score = Math.Clamp(score, 0, 100);
        ScoreText = Loc.T(Score >= 90 ? "score.great" : Score >= 75 ? "score.good" : Score >= 55 ? "score.mid" : "score.bad");
        ScoreBrush = (Brush)Application.Current.FindResource(Score >= 75 ? "SuccessBrush" : Score >= 55 ? "WarningBrush" : "DangerBrush");
        if (tips.Count == 0) tips.Add(Loc.T("tip.allgood"));
        Tips.Clear(); foreach (var t in tips.Take(3)) Tips.Add(t);
    }
}
