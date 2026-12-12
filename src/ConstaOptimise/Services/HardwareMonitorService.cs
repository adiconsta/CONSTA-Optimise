using ConstaOptimise.Core;
using LibreHardwareMonitor.Hardware;

namespace ConstaOptimise.Services;

public sealed class SensorReading
{
    public string Key { get; init; }
    public string Hardware { get; init; }
    public string HardwareKind { get; init; }
    public string Name { get; init; }
    public string Type { get; init; }
    /// <summary>Tipul brut (Temperature, Load, Power…), nelocalizat.</summary>
    public string RawType { get; init; }
    public float? Value { get; init; }
    public float? Min { get; init; }
    public float? Max { get; init; }
    public string Unit { get; init; }
}

public sealed class FanReading
{
    public string Name { get; init; }
    public float Rpm { get; init; }
}

public sealed class HwSnapshot
{
    public bool SensorsAvailable { get; init; }
    public string SensorError { get; init; }

    public string CpuName { get; init; }
    public float? CpuTemp { get; init; }
    public float? CpuLoad { get; init; }
    public float? CpuClock { get; init; }
    public float? CpuPower { get; init; }

    public string GpuName { get; init; }
    public float? GpuTemp { get; init; }
    public float? GpuHotspot { get; init; }
    public float? GpuLoad { get; init; }
    public float? GpuClock { get; init; }
    public float? GpuMemClock { get; init; }
    public float? GpuPower { get; init; }
    public float? GpuFanRpm { get; init; }
    public float? GpuFanPercent { get; init; }
    public float? VramUsedMb { get; init; }
    public float? VramTotalMb { get; init; }

    public double RamUsed { get; init; }
    public double RamTotal { get; init; }
    public float RamLoad { get; init; }

    public double NetDown { get; init; }
    public double NetUp { get; init; }

    public List<FanReading> Fans { get; init; } = new();
    public List<SensorReading> Sensors { get; init; } = new();
}

/// <summary>
/// Citeste toti senzorii (temperaturi, frecvente, ventilatoare, consum) prin LibreHardwareMonitor.
/// Ruleaza pe un thread separat si trimite un HwSnapshot la fiecare secunda.
/// </summary>
public sealed class HardwareMonitorService : IDisposable
{
    public static HardwareMonitorService Instance { get; } = new();

    public event Action<HwSnapshot> Updated;
    public HwSnapshot Last { get; private set; }

    private Computer _computer;
    private string _initError;
    private CancellationTokenSource _cts;
    private long _prevIdle, _prevKernel, _prevUser;

    public void Start()
    {
        if (_cts != null) return;
        _cts = new CancellationTokenSource();
        var token = _cts.Token;
        // senzorii (driverul) pornesc separat: dacă se blochează, dashboard-ul primește totuși RAM / CPU imediat
        var init = Task.Run(InitComputer);
        Task.Run(async () =>
        {
            if (!await Task.WhenAny(init, Task.Delay(20000)).ContinueWith(t => t.Result == init))
                LogSensor("Senzorii nu au pornit în 20 s (driverul de senzori nu răspunde) — afișez doar RAM / CPU până pornesc");
        });
        Task.Run(async () =>
        {
            while (!token.IsCancellationRequested)
            {
                HwSnapshot snap;
                try { lock (_lock) snap = Read(); }
                catch (Exception ex) { snap = new HwSnapshot { SensorError = ex.Message }; }
                Last = snap;
                try { Updated?.Invoke(snap); } catch { /* UI-ul nu trebuie sa opreasca bucla */ }
                try { await Task.Delay(1000, token); } catch (TaskCanceledException) { break; }
            }
        }, token);
    }

    /// <summary>Driverul PawnIO e necesar pentru temperatura / consumul procesorului (WinRing0 e blocat de Windows).</summary>
    public static bool DriverInstalled
    {
        get { try { using var k = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Services\PawnIO"); return k != null; } catch { return false; } }
    }

    public static string DriverSetupPath => Path.Combine(AppContext.BaseDirectory, "tools", "PawnIO_setup.exe");

    /// <summary>Instalează driverul de senzori și redeschide citirea senzorilor, fără repornirea aplicației.</summary>
    public async Task<bool> InstallDriverAsync()
    {
        if (!File.Exists(DriverSetupPath)) return false;
        await Task.Run(() =>
        {
            using var p = System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(DriverSetupPath, "-install -silent") { UseShellExecute = true, Verb = "runas" });
            p?.WaitForExit(120_000);
        });
        if (!DriverInstalled) return false;
        Reopen();
        return true;
    }

    private readonly object _lock = new();

    /// <summary>Închide și redeschide LibreHardwareMonitor (după instalarea driverului).</summary>
    public void Reopen()
    {
        lock (_lock)
        {
            try { _computer?.Close(); } catch { }
            _computer = null; _initError = null;
            InitComputer();
        }
    }

    private void InitComputer()
    {
        try
        {
            var c = new Computer
            {
                IsCpuEnabled = true,
                IsGpuEnabled = true,
                IsMemoryEnabled = true,
                IsMotherboardEnabled = true,
                IsControllerEnabled = true,
                IsNetworkEnabled = true,
                IsStorageEnabled = true,
            };
            c.Open();
            lock (_lock) _computer = c;
        }
        catch (Exception ex)
        {
            _initError = ex.Message;
            _computer = null;
            LogSensor("Senzorii nu au pornit: " + ex);
        }
    }

    private static void LogSensor(string text)
    {
        try { File.AppendAllText(Path.Combine(AppConfig.DataDir, "errors.log"), $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] v{AppConfig.VersionText} {text}\n\n"); } catch { }
    }

    private static IEnumerable<IHardware> Flatten(IEnumerable<IHardware> list)
    {
        foreach (var h in list)
        {
            yield return h;
            foreach (var s in Flatten(h.SubHardware)) yield return s;
        }
    }

    private HwSnapshot Read()
    {
        var mem = new Native.MEMORYSTATUSEX();
        Native.GlobalMemoryStatusEx(mem);
        double ramTotal = mem.ullTotalPhys, ramUsed = mem.ullTotalPhys - mem.ullAvailPhys;

        if (_computer == null)
        {
            return new HwSnapshot
            {
                SensorsAvailable = false,
                SensorError = _initError,
                CpuLoad = FallbackCpuLoad(),
                RamTotal = ramTotal, RamUsed = ramUsed, RamLoad = mem.dwMemoryLoad,
            };
        }

        var all = Flatten(_computer.Hardware).ToList();
        foreach (var h in _computer.Hardware)
        {
            try
            {
                h.Update();
                foreach (var sub in h.SubHardware) sub.Update();
            }
            catch { /* unele componente pot da erori ocazional */ }
        }

        var readings = new List<SensorReading>();
        foreach (var h in all)
        {
            foreach (var s in h.Sensors)
            {
                readings.Add(new SensorReading
                {
                    Key = s.Identifier.ToString(),
                    Hardware = h.Name,
                    HardwareKind = Loc.T(KindName(h.HardwareType)),
                    Name = s.Name,
                    Type = Loc.T(TypeName(s.SensorType)),
                    RawType = s.SensorType.ToString(),
                    Value = s.Value,
                    Min = s.Min,
                    Max = s.Max,
                    Unit = Unit(s.SensorType),
                });
            }
        }

        // ---------- CPU ----------
        var cpu = all.FirstOrDefault(h => h.HardwareType == HardwareType.Cpu);
        float? cpuTemp = null, cpuLoad = null, cpuClock = null, cpuPower = null;
        if (cpu != null)
        {
            var temps = cpu.Sensors.Where(s => s.SensorType == SensorType.Temperature && s.Value.HasValue).ToList();
            cpuTemp = Pick(temps, "CPU Package", "Core (Tctl/Tdie)", "Core (Tctl)", "Tdie", "Core Max", "Core Average")
                      ?? (temps.Count > 0 ? temps.Max(s => s.Value) : null);
            cpuLoad = Pick(cpu.Sensors.Where(s => s.SensorType == SensorType.Load), "CPU Total");
            var clocks = cpu.Sensors.Where(s => s.SensorType == SensorType.Clock && s.Value > 0
                                                && s.Name.Contains("Core", StringComparison.OrdinalIgnoreCase)).ToList();
            cpuClock = clocks.Count > 0 ? clocks.Max(s => s.Value) : null;
            cpuPower = Pick(cpu.Sensors.Where(s => s.SensorType == SensorType.Power), "CPU Package", "Package");
        }
        cpuLoad ??= FallbackCpuLoad();

        // ---------- GPU (preferam placa dedicata) ----------
        var gpu = all.FirstOrDefault(h => h.HardwareType is HardwareType.GpuNvidia or HardwareType.GpuAmd)
                  ?? all.FirstOrDefault(h => h.HardwareType == HardwareType.GpuIntel);
        float? gTemp = null, gHot = null, gLoad = null, gClock = null, gMem = null, gPow = null, gFan = null, gFanPct = null, vUsed = null, vTotal = null;
        if (gpu != null)
        {
            var t = gpu.Sensors.Where(s => s.SensorType == SensorType.Temperature).ToList();
            gTemp = Pick(t, "GPU Core") ?? t.FirstOrDefault(s => s.Value.HasValue)?.Value;
            gHot = Pick(t, "GPU Hot Spot");
            gLoad = Pick(gpu.Sensors.Where(s => s.SensorType == SensorType.Load), "GPU Core", "D3D 3D");
            gClock = Pick(gpu.Sensors.Where(s => s.SensorType == SensorType.Clock), "GPU Core");
            gMem = Pick(gpu.Sensors.Where(s => s.SensorType == SensorType.Clock), "GPU Memory");
            var p = gpu.Sensors.Where(s => s.SensorType == SensorType.Power).ToList();
            gPow = Pick(p, "GPU Package", "GPU Power", "GPU Core") ?? p.FirstOrDefault(s => s.Value.HasValue)?.Value;
            gFan = gpu.Sensors.FirstOrDefault(s => s.SensorType == SensorType.Fan && s.Value.HasValue)?.Value;
            gFanPct = gpu.Sensors.FirstOrDefault(s => s.SensorType == SensorType.Control && s.Value.HasValue)?.Value;
            var sd = gpu.Sensors.Where(s => s.SensorType == SensorType.SmallData).ToList();
            vUsed = Pick(sd, "GPU Memory Used", "D3D Dedicated Memory Used");
            vTotal = Pick(sd, "GPU Memory Total", "D3D Dedicated Memory Total");
        }

        // ---------- Ventilatoare (placa de baza) ----------
        var fans = all.Where(h => h.HardwareType is HardwareType.SuperIO or HardwareType.Motherboard or HardwareType.Cooler)
                      .SelectMany(h => h.Sensors)
                      .Where(s => s.SensorType == SensorType.Fan && s.Value > 0)
                      .Select(s => new FanReading { Name = s.Name, Rpm = s.Value.Value })
                      .ToList();

        // ---------- Retea: placa cu cel mai mult trafic ----------
        double down = 0, up = 0;
        foreach (var n in all.Where(h => h.HardwareType == HardwareType.Network))
        {
            double d = n.Sensors.FirstOrDefault(s => s.SensorType == SensorType.Throughput && s.Name.Contains("Download"))?.Value ?? 0;
            double u = n.Sensors.FirstOrDefault(s => s.SensorType == SensorType.Throughput && s.Name.Contains("Upload"))?.Value ?? 0;
            if (d + u > down + up) { down = d; up = u; }
        }

        return new HwSnapshot
        {
            SensorsAvailable = true,
            CpuName = cpu?.Name, CpuTemp = cpuTemp, CpuLoad = cpuLoad, CpuClock = cpuClock, CpuPower = cpuPower,
            GpuName = gpu?.Name, GpuTemp = gTemp, GpuHotspot = gHot, GpuLoad = gLoad, GpuClock = gClock, GpuMemClock = gMem,
            GpuPower = gPow, GpuFanRpm = gFan, GpuFanPercent = gFanPct, VramUsedMb = vUsed, VramTotalMb = vTotal,
            RamTotal = ramTotal, RamUsed = ramUsed, RamLoad = mem.dwMemoryLoad,
            NetDown = down, NetUp = up,
            Fans = fans,
            Sensors = readings,
        };
    }

    private static float? Pick(IEnumerable<ISensor> sensors, params string[] names)
    {
        var list = sensors as IList<ISensor> ?? sensors.ToList();
        foreach (var n in names)
        {
            var s = list.FirstOrDefault(x => x.Value.HasValue && string.Equals(x.Name, n, StringComparison.OrdinalIgnoreCase));
            if (s != null) return s.Value;
        }
        return null;
    }

    private float? FallbackCpuLoad()
    {
        if (!Native.GetSystemTimes(out long idle, out long kernel, out long user)) return null;
        long di = idle - _prevIdle, dk = kernel - _prevKernel, du = user - _prevUser;
        _prevIdle = idle; _prevKernel = kernel; _prevUser = user;
        long total = dk + du;
        if (total <= 0) return null;
        return (float)Math.Clamp((total - di) * 100.0 / total, 0, 100);
    }

    private static string KindName(HardwareType t) => t switch
    {
        HardwareType.Cpu => "Procesor",
        HardwareType.GpuNvidia or HardwareType.GpuAmd or HardwareType.GpuIntel => "Placă video",
        HardwareType.Memory => "Memorie",
        HardwareType.Motherboard => "Placă de bază",
        HardwareType.SuperIO => "Senzori placă de bază",
        HardwareType.Storage => "Stocare",
        HardwareType.Network => "Rețea",
        HardwareType.Cooler => "Răcire",
        HardwareType.EmbeddedController => "Controller",
        _ => t.ToString(),
    };

    private static string TypeName(SensorType t) => t switch
    {
        SensorType.Temperature => "Temperatură",
        SensorType.Load => "Încărcare",
        SensorType.Clock => "Frecvență",
        SensorType.Voltage => "Tensiune",
        SensorType.Power => "Consum",
        SensorType.Fan => "Ventilator",
        SensorType.Control => "Control",
        SensorType.Data => "Date",
        SensorType.SmallData => "Date",
        SensorType.Throughput => "Viteză",
        SensorType.Level => "Nivel",
        _ => t.ToString(),
    };

    public static string Unit(SensorType t) => t switch
    {
        SensorType.Temperature => "°C",
        SensorType.Load or SensorType.Control or SensorType.Level => "%",
        SensorType.Clock => "MHz",
        SensorType.Voltage => "V",
        SensorType.Current => "A",
        SensorType.Power => "W",
        SensorType.Fan => "RPM",
        SensorType.Data => "GB",
        SensorType.SmallData => "MB",
        SensorType.Throughput => "B/s",
        SensorType.Frequency => "Hz",
        SensorType.Energy => "mWh",
        SensorType.Flow => "L/h",
        SensorType.Noise => "dBA",
        _ => "",
    };

    public void Dispose()
    {
        _cts?.Cancel();
        try { _computer?.Close(); } catch { }
    }
}
