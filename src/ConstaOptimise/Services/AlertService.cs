using System.Management;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

/// <summary>
/// Alerte inteligente: temperatură prea mare (susținută, nu un vârf de o secundă), RAM plin în timpul jocului,
/// disc de sistem aproape plin, driver video vechi. Fiecare alertă are o pauză de 30 de minute ca să nu deranjeze.
/// </summary>
public static class AlertService
{
    public static event Action<string, ToastKind> Raised;
    private static readonly Dictionary<string, DateTime> Last = new();
    private static int _cpuHot, _gpuHot, _ramFull;
    private static DateTime _lastSlowCheck = DateTime.MinValue;
    private static bool _started;

    public static void Start()
    {
        if (_started) return;
        _started = true;
        HardwareMonitorService.Instance.Updated += OnSnapshot;
    }

    private static void Raise(string key, string text, ToastKind kind = ToastKind.Warning, int cooldownMin = 30)
    {
        if (!Settings.Current.AlertsEnabled) return;
        lock (Last)
        {
            if (Last.TryGetValue(key, out var t) && (DateTime.Now - t).TotalMinutes < cooldownMin) return;
            Last[key] = DateTime.Now;
        }
        Raised?.Invoke(text, kind);
    }

    private static void OnSnapshot(HwSnapshot s)
    {
        if (s == null) return;
        _cpuHot = s.CpuTemp >= 92 ? _cpuHot + 1 : 0;
        _gpuHot = s.GpuTemp >= 86 ? _gpuHot + 1 : 0;
        bool gaming = GameModeService.Instance.ActiveGame != null;
        _ramFull = gaming && s.RamTotal > 0 && s.RamUsed / s.RamTotal >= 0.92 ? _ramFull + 1 : 0;

        if (_cpuHot == 20) Raise("cpu", Loc.F("al.cpu", s.CpuTemp?.ToString("0")), ToastKind.Error);
        if (_gpuHot == 20) Raise("gpu", Loc.F("al.gpu", s.GpuTemp?.ToString("0")), ToastKind.Error);
        if (_ramFull == 15) Raise("ram", Loc.T("al.ram"));

        if ((DateTime.Now - _lastSlowCheck).TotalMinutes >= 30)
        {
            _lastSlowCheck = DateTime.Now;
            Task.Run(SlowChecks);
        }
    }

    private static void SlowChecks()
    {
        try
        {
            var d = new DriveInfo(Path.GetPathRoot(Environment.SystemDirectory) ?? "C:\\");
            double free = d.TotalFreeSpace * 100.0 / d.TotalSize;
            if (free < 8) Raise("disk", Loc.F("al.disk", Fmt.Bytes(d.TotalFreeSpace)), ToastKind.Warning, 24 * 60);
        }
        catch { }
        try
        {
            using var q = new ManagementObjectSearcher("SELECT Name, DriverDate FROM Win32_VideoController");
            foreach (var v in q.Get())
            {
                string name = v["Name"]?.ToString() ?? "";
                if (!(name.Contains("NVIDIA") || name.Contains("AMD") || name.Contains("Radeon") || name.Contains("Arc"))) continue;
                string dd = v["DriverDate"]?.ToString();
                if (dd == null || dd.Length < 8 || !DateTime.TryParseExact(dd[..8], "yyyyMMdd", null, System.Globalization.DateTimeStyles.None, out var date)) continue;
                if ((DateTime.Now - date).TotalDays > 120) Raise("driver", Loc.F("al.driver", name, (int)((DateTime.Now - date).TotalDays / 30)), ToastKind.Info, 7 * 24 * 60);
                break;
            }
        }
        catch { }
    }
}
