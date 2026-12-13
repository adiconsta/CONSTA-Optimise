using System.Diagnostics;
using System.Management;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

/// <summary>Un pas din rutina de întreținere (săptămânal / lunar / după update).</summary>
public sealed class MaintTask : ObservableObject
{
    public string Id { get; init; }
    public string Icon { get; init; }
    /// <summary>La câte zile trebuie făcut. 0 = după fiecare update de Windows.</summary>
    public int Days { get; init; }
    public Func<Task> Action { get; init; }

    public string Title => Loc.T($"mt.{Id}.n");
    public string Why => Loc.T($"mt.{Id}.x");
    public string ActionText => Loc.T($"mt.{Id}.a");
    public string FrequencyText => Days == 0 ? Loc.T("mt.freq.update") : Days <= 7 ? Loc.T("mt.freq.week") : Days <= 31 ? Loc.T("mt.freq.month") : Loc.T("mt.freq.quarter");

    private string _status; public string Status { get => _status; private set => Set(ref _status, value); }
    private bool _isDue; public bool IsDue { get => _isDue; private set => Set(ref _isDue, value); }
    private bool _busy; public bool Busy { get => _busy; set => Set(ref _busy, value); }

    public MaintTask() => Loc.Changed += () => { OnPropertyChanged(null); Refresh(); };

    public void Refresh()
    {
        if (Id == "restart")
        {
            var up = TimeSpan.FromMilliseconds(Environment.TickCount64);
            IsDue = up.TotalDays >= 7;
            Status = Loc.F("mt.uptime", Fmt.Uptime(up));
            return;
        }
        Settings.Current.MaintenanceDone.TryGetValue(Id, out var last);
        if (Days == 0)
        {
            IsDue = Settings.Current.LastBuildChange > last && Settings.Current.LastBuildChange != default;
            Status = IsDue ? Loc.T("mt.afterupdate.due") : last == default ? Loc.T("mt.afterupdate.ok") : Loc.F("mt.done", last.ToString("dd.MM.yyyy"));
            return;
        }
        if (last == default) { IsDue = true; Status = Loc.T("mt.never"); return; }
        int ago = (int)(DateTime.Now - last).TotalDays;
        IsDue = ago >= Days;
        Status = IsDue ? Loc.F("mt.overdue", ago) : Loc.F("mt.next", Days - ago);
    }
}

public sealed class HealthCheck
{
    public string Id { get; init; }
    /// <summary>"ok" | "warn" | "bad"</summary>
    public string Level { get; init; }
    public string Title { get; init; }
    public string Detail { get; init; }
    public string FixText { get; init; }
    public Func<Task> Fix { get; init; }
    public bool HasFix => Fix != null;
    public string Glyph => Level == "ok" ? "\uE73E" : Level == "warn" ? "\uE7BA" : "\uE783";
}

public static class MaintenanceService
{
    public static void MarkDone(string id)
    {
        Settings.Current.MaintenanceDone[id] = DateTime.Now;
        Settings.Save();
        Done?.Invoke(id);
    }
    public static event Action<string> Done;

    public static List<MaintTask> CreateTasks(Action<string> navigate) => new()
    {
        new() { Id = "cleanup", Icon = "\uE74D", Days = 7, Action = () => { navigate("cleaner"); return Task.CompletedTask; } },
        new() { Id = "restart", Icon = "\uE777", Days = 7, Action = async () =>
            {
                if (ConstaOptimise.Views.ConfirmDialog.Show(Loc.T("mt.restart.n"), Loc.T("mt.restart.confirm"), Loc.T("mt.restart.a")))
                    await Task.Run(() => BoostService.Run("shutdown", "/r /t 30 /c \"CONSTA Optimise\""));
            } },
        new() { Id = "defender", Icon = "\uE83D", Days = 7, Action = DefenderScanAsync },
        new() { Id = "winupdate", Icon = "\uE895", Days = 30, Action = () => { AppConfig.OpenUrl("ms-settings:windowsupdate"); MarkDone("winupdate"); return Task.CompletedTask; } },
        new() { Id = "gpudriver", Icon = "\uE7F4", Days = 30, Action = () => { AppConfig.OpenUrl(GpuDriverUrl()); MarkDone("gpudriver"); return Task.CompletedTask; } },
        new() { Id = "startup", Icon = "\uE7E8", Days = 30, Action = () => { navigate("startup"); MarkDone("startup"); return Task.CompletedTask; } },
        new() { Id = "trim", Icon = "\uEDA2", Days = 30, Action = async () =>
            {
                Toast.Show(Loc.T("mt.trim.running"), ToastKind.Info);
                await Task.Run(() => BoostService.Run("defrag", "/C /O /U", 1800000));
                MarkDone("trim"); Toast.Show(Loc.T("mt.trim.done"), ToastKind.Success);
            } },
        new() { Id = "restore", Icon = "\uE81C", Days = 30, Action = async () => await SafetyService.CreateAsync() },
        new() { Id = "sfc", Icon = "\uE90F", Days = 90, Action = () =>
            {
                Process.Start(new ProcessStartInfo("cmd.exe", "/k sfc /scannow && DISM /Online /Cleanup-Image /RestoreHealth") { UseShellExecute = true });
                MarkDone("sfc"); return Task.CompletedTask;
            } },
        new() { Id = "reprofile", Icon = "\uE8F1", Days = 0, Action = () => { navigate("profiles"); return Task.CompletedTask; } },
        new() { Id = "debloat", Icon = "\uE71C", Days = 0, Action = () => { navigate("optimize"); MarkDone("debloat"); return Task.CompletedTask; } },
    };

    private static async Task DefenderScanAsync()
    {
        string exe = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Windows Defender\MpCmdRun.exe");
        if (!File.Exists(exe)) { AppConfig.OpenUrl("windowsdefender:"); return; }
        Toast.Show(Loc.T("mt.defender.running"), ToastKind.Info);
        int code = await Task.Run(() => BoostService.RunCode(exe, "-Scan -ScanType 1", 3600000));
        MarkDone("defender");
        Toast.Show(code == 0 ? Loc.T("mt.defender.clean") : Loc.T("mt.defender.check"), code == 0 ? ToastKind.Success : ToastKind.Warning);
    }

    public static string GpuDriverUrl()
    {
        string g = (SystemInfoService.GetAsync().IsCompletedSuccessfully ? SystemInfoService.GetAsync().Result.GpuName : "") ?? "";
        if (g.Contains("NVIDIA", StringComparison.OrdinalIgnoreCase)) return "https://www.nvidia.com/Download/index.aspx";
        if (g.Contains("AMD", StringComparison.OrdinalIgnoreCase) || g.Contains("Radeon", StringComparison.OrdinalIgnoreCase)) return "https://www.amd.com/en/support/download/drivers.html";
        if (g.Contains("Intel", StringComparison.OrdinalIgnoreCase)) return "https://www.intel.com/content/www/us/en/support/detect.html";
        return "ms-settings:windowsupdate-optionalupdates";
    }

    // ---------------- verificări automate ----------------
    private static List<ManagementBaseObject> Q(string wql)
    {
        try { using var s = new ManagementObjectSearcher(wql); return s.Get().Cast<ManagementBaseObject>().ToList(); }
        catch { return new(); }
    }
    private static object P(ManagementBaseObject o, string n) { try { return o[n]; } catch { return null; } }

    public static Task<List<HealthCheck>> RunChecksAsync(Action<string> navigate) => Task.Run(() =>
    {
        var list = new List<HealthCheck>();
        HealthCheck Ok(string id, string detail) => new() { Id = id, Level = "ok", Title = Loc.T($"hc.{id}.ok"), Detail = detail };

        // 1. monitoarele: TOATE, fiecare cu frecvența lui (nu WMI Win32_VideoController, care e per placă video și des greșit)
        try
        {
            foreach (var f in DisplayService.Findings())
                list.Add(new()
                {
                    Id = "refresh-" + f.Id,
                    Level = f.Level is "bad" or "info" ? "warn" : f.Level, Title = f.Title, Detail = f.Detail ?? "",
                    FixText = f.FixLabel, Fix = f.Fix == null ? null : () => System.Windows.Application.Current.Dispatcher.InvokeAsync(() => f.Fix()).Task.Unwrap(),
                });
        }
        catch { }

        // 2. RAM: XMP/EXPO și dual channel
        var ram = Q("SELECT ConfiguredClockSpeed, Speed, SMBIOSMemoryType, PartNumber FROM Win32_PhysicalMemory");
        if (ram.Count > 0)
        {
            uint conf = ram.Select(r => P(r, "ConfiguredClockSpeed") is uint c ? c : 0u).Max();
            uint type = P(ram[0], "SMBIOSMemoryType") is uint t ? t : 0;
            // viteza nominală din codul de produs (ca în Verificare PC); dacă nu se știe, pragurile JEDEC
            int rated = PcCheckService.RatedSpeedOf(ram.Select(r => P(r, "PartNumber")?.ToString()).FirstOrDefault());
            bool slow = rated > 0 ? rated - conf >= 200 : (type == 26 && conf > 0 && conf <= 2666) || (type == 34 && conf > 0 && conf <= 4800);
            list.Add(slow
                ? new() { Id = "xmp", Level = "warn", Title = Loc.T("hc.xmp.bad"),
                          Detail = rated > 0 ? Loc.F(rated >= conf * 1.15 ? "pc.xmp.d" : "pc.xmp.d.small", conf, rated, SystemProfile.IsAmdCpu ? "EXPO" : "XMP") : Loc.F("hc.xmp.detail", conf, type == 34 ? "DDR5" : "DDR4") }
                : Ok("xmp", conf > 0 ? Loc.F("hc.xmp.okd", conf) : ""));
            list.Add(ram.Count == 1
                ? new() { Id = "channel", Level = "warn", Title = Loc.T("hc.channel.bad"), Detail = Loc.T("hc.channel.detail") }
                : Ok("channel", Loc.F("hc.channel.okd", ram.Count)));
        }

        // 3. spațiu pe partiția Windows
        try
        {
            var d = new DriveInfo(Path.GetPathRoot(Environment.SystemDirectory) ?? "C:\\");
            double free = d.TotalFreeSpace * 100.0 / d.TotalSize;
            list.Add(free < 15
                ? new() { Id = "disk", Level = free < 7 ? "bad" : "warn", Title = Loc.T("hc.disk.bad"), Detail = Loc.F("hc.disk.detail", Fmt.Bytes(d.TotalFreeSpace), $"{free:0}"), FixText = Loc.T("hc.clean"), Fix = () => { navigate("cleaner"); return Task.CompletedTask; } }
                : Ok("disk", Loc.F("hc.disk.okd", Fmt.Bytes(d.TotalFreeSpace))));
        }
        catch { }

        // 4. plan de energie (doar pe desktop)
        bool laptop = Q("SELECT Name FROM Win32_Battery").Count > 0;
        if (!laptop)
            list.Add(BoostService.IsPerformancePlan() ? Ok("power", Loc.T("hc.power.okd"))
                : new() { Id = "power", Level = "warn", Title = Loc.T("hc.power.bad"), Detail = Loc.T("hc.power.detail"), FixText = Loc.T("hc.fix"), Fix = () => { TweakCatalog.All.First(x => x.Id == "power").IsOn = true; return Task.CompletedTask; } });

        // 5. Game DVR
        var dvr = TweakCatalog.All.First(x => x.Id == "gamedvr"); dvr.Refresh();
        list.Add(dvr.IsOn ? Ok("dvr", Loc.T("hc.dvr.okd"))
            : new() { Id = "dvr", Level = "warn", Title = Loc.T("hc.dvr.bad"), Detail = Loc.T("hc.dvr.detail"), FixText = Loc.T("hc.fix"), Fix = () => { dvr.IsOn = true; return Task.CompletedTask; } });

        // 6. programe la pornire
        int startup = StartupService.Load().Count(i => i.IsEnabled);
        list.Add(startup > 10
            ? new() { Id = "startup", Level = "warn", Title = Loc.T("hc.startup.bad"), Detail = Loc.F("hc.startup.detail", startup), FixText = Loc.T("hc.open"), Fix = () => { navigate("startup"); return Task.CompletedTask; } }
            : Ok("startup", Loc.F("hc.startup.okd", startup)));

        // 7. driver placă video
        foreach (var v in Q("SELECT Name, DriverDate FROM Win32_VideoController"))
        {
            string name = P(v, "Name")?.ToString() ?? "";
            if (name.Contains("Basic", StringComparison.OrdinalIgnoreCase) || name.Contains("Virtual", StringComparison.OrdinalIgnoreCase)) continue;
            if (P(v, "DriverDate") is not string dd) continue;
            DateTime date; try { date = ManagementDateTimeConverter.ToDateTime(dd); } catch { continue; }
            int age = (int)(DateTime.Now - date).TotalDays;
            list.Add(age > 150
                ? new() { Id = "driver", Level = "warn", Title = Loc.T("hc.driver.bad"), Detail = Loc.F("hc.driver.detail", date.ToString("dd.MM.yyyy"), age), FixText = Loc.T("hc.update"), Fix = () => { AppConfig.OpenUrl(GpuDriverUrl()); return Task.CompletedTask; } }
                : Ok("driver", Loc.F("hc.driver.okd", date.ToString("dd.MM.yyyy"))));
            break;
        }

        // 8. timp de la ultimul restart
        var up = TimeSpan.FromMilliseconds(Environment.TickCount64);
        list.Add(up.TotalDays > 7 ? new() { Id = "uptime", Level = "warn", Title = Loc.T("hc.uptime.bad"), Detail = Loc.F("hc.uptime.detail", Fmt.Uptime(up)) } : Ok("uptime", Fmt.Uptime(up)));

        // 9. temperatura procesorului acum
        var hw = HardwareMonitorService.Instance.Last;
        if (hw?.CpuTemp is float ct)
            list.Add(ct >= 88 ? new() { Id = "temp", Level = "bad", Title = Loc.T("hc.temp.bad"), Detail = Loc.F("hc.temp.detail", $"{ct:0}") } : Ok("temp", $"{ct:0} °C"));

        return list.OrderBy(h => h.Level == "bad" ? 0 : h.Level == "warn" ? 1 : 2).ToList();
    });
}
