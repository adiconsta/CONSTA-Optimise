using System.Diagnostics;
using System.Management;
using System.Text.RegularExpressions;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

/// <summary>Un rând din „Verificare PC”: o problemă care costă FPS real, de ce, cât aduce rezolvarea și (dacă se poate) butonul care o rezolvă.</summary>
public sealed class PcCheckItem
{
    public string Id { get; init; }
    /// <summary>"bad" | "warn" | "info" | "ok"</summary>
    public string Level { get; init; }
    public string Title { get; init; }
    public string Text { get; init; }
    /// <summary>Cât aduce, cu sursa testului (ex. „până la +20% FPS în jocurile limitate de procesor, TechSpot”).</summary>
    public string Gain { get; init; }
    public string FixLabel { get; init; }
    /// <summary>Rulează pe firul interfeței (poate cere confirmare). Întoarce true dacă s-a rezolvat.</summary>
    public Func<Task<bool>> Fix { get; init; }
    public bool HasFix => Fix != null && !string.IsNullOrEmpty(FixLabel);
    public bool HasGain => !string.IsNullOrEmpty(Gain);
    public bool IsOk => Level == "ok";
    public int Order => Level switch { "bad" => 0, "warn" => 1, "info" => 2, _ => 3 };
}

/// <summary>
/// Verifică lucrurile care chiar mută FPS-ul, confirmate de teste independente:
/// monitor conectat la placa de bază, frecvența ecranului, RAM fără XMP / EXPO sau pe un singur canal, Memory Integrity,
/// planul de energie greșit pentru procesor, driver vechi, HAGS oprit pe RTX 40 / 50, laptop pe baterie, programe grele pornite.
/// </summary>
public static class PcCheckService
{
    public static List<PcCheckItem> Run()
    {
        var list = new List<PcCheckItem>();
        void Try(Action a) { try { a(); } catch { } }
        bool laptop = SystemProfile.IsLaptop;

        Try(() => Monitor(list, laptop));
        Try(() => Refresh(list));
        if (!laptop) Try(() => Memory(list));
        Try(() => Power(list));
        Try(() => Driver(list));
        Try(() => FrameGen(list));
        Try(() => Vbs(list));
        Try(() => Tweak(list, "gamedvr", "pc.dvr"));
        if (SystemProfile.IsWin11) Try(() => Tweak(list, "winopt", "pc.winopt"));
        if (laptop) Try(() => Battery(list));
        if (laptop && SystemProfile.HasHybridGraphics) Try(() => HybridGpu(list));
        Try(() => Heavy(list));
        Try(() => Vendor(list));
        return list.OrderBy(x => x.Order).ToList();
    }

    private static PcCheckItem Ok(string id, string title) => new() { Id = id, Level = "ok", Title = title };

    // ---------------- monitorul conectat la placa de bază ----------------
    private static void Monitor(List<PcCheckItem> list, bool laptop)
    {
        var dgpu = SystemProfile.Gpus().FirstOrDefault(g => g.Discrete);
        if (dgpu == null || laptop) return; // pe laptop, ecranul intern e legat normal de placa integrată
        var attached = new List<string>();
        var dd = new Native.DISPLAY_DEVICE { cb = System.Runtime.InteropServices.Marshal.SizeOf<Native.DISPLAY_DEVICE>() };
        for (uint i = 0; Native.EnumDisplayDevices(null, i, ref dd, 0); i++)
        {
            if ((dd.StateFlags & Native.DISPLAY_DEVICE_ATTACHED_TO_DESKTOP) != 0) attached.Add(dd.DeviceString ?? "");
            dd.cb = System.Runtime.InteropServices.Marshal.SizeOf<Native.DISPLAY_DEVICE>();
        }
        if (attached.Count == 0) return;
        var onIgpu = attached.Where(n => !SystemProfile.IsDiscrete(n)).ToList();
        if (onIgpu.Count == 0) { list.Add(Ok("monitor", Loc.F("pc.monitor.ok", dgpu.Name))); return; }
        list.Add(new PcCheckItem
        {
            Id = "monitor", Level = "bad", Title = Loc.T("pc.monitor.t"),
            Text = Loc.F("pc.monitor.d", onIgpu[0], dgpu.Name), Gain = Loc.T("pc.monitor.g"),
        });
    }

    // ---------------- frecvența ecranului ----------------
    private static void Refresh(List<PcCheckItem> list)
    {
        var cur = new Native.DEVMODE { dmSize = (short)System.Runtime.InteropServices.Marshal.SizeOf<Native.DEVMODE>() };
        if (!Native.EnumDisplaySettings(null, Native.ENUM_CURRENT_SETTINGS, ref cur) || cur.dmDisplayFrequency <= 1) return;
        int max = cur.dmDisplayFrequency;
        var m = new Native.DEVMODE { dmSize = cur.dmSize };
        for (int i = 0; Native.EnumDisplaySettings(null, i, ref m); i++)
            if (m.dmPelsWidth == cur.dmPelsWidth && m.dmPelsHeight == cur.dmPelsHeight && m.dmDisplayFrequency > max) max = m.dmDisplayFrequency;
        if (max - cur.dmDisplayFrequency < 10) { list.Add(Ok("hz", Loc.F("pc.hz.ok", cur.dmDisplayFrequency))); return; }
        list.Add(new PcCheckItem
        {
            Id = "hz", Level = "warn", Title = Loc.F("pc.hz.t", cur.dmDisplayFrequency, max),
            Text = Loc.F("pc.hz.d", cur.dmDisplayFrequency, max), Gain = Loc.T("pc.hz.g"),
            FixLabel = Loc.T("pc.hz.fix"), Fix = () => { Open("ms-settings:display-advanced"); return Task.FromResult(false); },
        });
    }

    // ---------------- RAM: XMP / EXPO și dual channel ----------------
    private static readonly int[] Speeds = { 2133, 2400, 2666, 2800, 2933, 3000, 3200, 3333, 3466, 3600, 3733, 3866, 4000, 4133, 4266, 4400, 4800, 5200, 5600, 6000, 6200, 6400, 6600, 6800, 7000, 7200, 7600, 8000, 8200, 8400 };

    private static void Memory(List<PcCheckItem> list)
    {
        var mods = new List<(int type, int cfg, int speed, string part)>();
        using (var s = new ManagementObjectSearcher("SELECT SMBIOSMemoryType, ConfiguredClockSpeed, Speed, PartNumber, FormFactor FROM Win32_PhysicalMemory"))
            foreach (ManagementObject o in s.Get())
                using (o)
                {
                    int I(string k) { try { return Convert.ToInt32(o[k] ?? 0); } catch { return 0; } }
                    if (I("FormFactor") is 12) return; // SODIMM: laptop / mini-PC, de obicei fără XMP
                    mods.Add((I("SMBIOSMemoryType"), I("ConfiguredClockSpeed"), I("Speed"), (o["PartNumber"]?.ToString() ?? "").Trim()));
                }
        if (mods.Count == 0) return;

        // un singur modul = un singur canal
        if (mods.Count == 1)
            list.Add(new PcCheckItem { Id = "ram1", Level = "warn", Title = Loc.T("pc.ram1.t"), Text = Loc.T("pc.ram1.d"), Gain = Loc.T("pc.ram1.g") });
        else list.Add(Ok("ram1", Loc.F("pc.ram1.ok", mods.Count)));

        // viteza: cea configurată vs cea scrisă pe modul (din codul de produs) / viteza maximă raportată
        var md = mods[0];
        int cfg = md.cfg, rated = RatedSpeed(md.part);
        if (rated == 0 && md.speed > cfg) rated = md.speed;
        if (cfg <= 0 || rated <= 0) return;
        if (Math.Abs(cfg * 2 - rated) < 150) cfg *= 2; // unele BIOS-uri raportează MHz în loc de MT/s
        string kind = md.type == 34 ? "DDR5" : md.type == 26 ? "DDR4" : "RAM";
        if (rated - cfg >= 200)
            list.Add(new PcCheckItem
            {
                Id = "xmp", Level = "bad", Title = Loc.F("pc.xmp.t", kind, cfg, rated),
                Text = Loc.F("pc.xmp.d", cfg, rated, SystemProfile.IsAmdCpu ? "EXPO" : "XMP"), Gain = Loc.T("pc.xmp.g"),
            });
        else list.Add(Ok("xmp", Loc.F("pc.xmp.ok", kind, cfg)));
    }

    private static int RatedSpeed(string part)
    {
        if (string.IsNullOrEmpty(part)) return 0;
        var k = Regex.Match(part, @"KF\d?(\d{3})C", RegexOptions.IgnoreCase); // Kingston Fury: KF560C36 = 5600
        if (k.Success && Speeds.Contains(int.Parse(k.Groups[1].Value) * 10)) return int.Parse(k.Groups[1].Value) * 10;
        return Regex.Matches(part, @"(?<!\d)(\d{4})(?!\d)").Select(m => int.Parse(m.Groups[1].Value)).Where(Speeds.Contains).DefaultIfEmpty(0).Max();
    }

    // ---------------- planul de energie ----------------
    private static void Power(List<PcCheckItem> list)
    {
        var t = TweakCatalog.All.First(x => x.Id == "power");
        if (BoostService.WrongPlanForCpu())
            list.Add(new PcCheckItem
            {
                Id = "power", Level = "bad", Title = Loc.T("pc.power.wrong.t"), Text = Loc.F("pc.power.wrong.d", SystemProfile.CpuName), Gain = Loc.T("pc.power.wrong.g"),
                FixLabel = Loc.T("pc.fix.apply"), Fix = () => Task.Run(() => { t.Apply(true); return true; }),
            });
        else if (!BoostService.IsPerformancePlan())
            list.Add(new PcCheckItem
            {
                Id = "power", Level = "warn", Title = Loc.T("pc.power.t"), Text = Loc.F("pc.power.d", SystemProfile.CpuName), Gain = Loc.T("pc.power.g"),
                FixLabel = Loc.T("pc.fix.apply"), Fix = () => Task.Run(() => { t.Apply(true); return true; }),
            });
        else list.Add(Ok("power", Loc.T("pc.power.ok")));
    }

    // ---------------- driverul plăcii video ----------------
    private static void Driver(List<PcCheckItem> list)
    {
        var g = SystemProfile.MainGpu;
        if (g?.DriverDate == null) return;
        int days = (int)(DateTime.Now - g.DriverDate.Value).TotalDays;
        if (days < 180) { list.Add(Ok("driver", Loc.F("pc.driver.ok", g.DriverDate.Value.ToString("dd.MM.yyyy")))); return; }
        string url = g.Nvidia ? "https://www.nvidia.com/en-us/software/nvidia-app/" : g.Amd ? "https://www.amd.com/en/support/download/drivers.html" : "https://www.intel.com/content/www/us/en/download/785597/intel-arc-iris-xe-graphics-windows.html";
        list.Add(new PcCheckItem
        {
            Id = "driver", Level = "warn", Title = Loc.F("pc.driver.t", days / 30), Text = Loc.F("pc.driver.d", g.Name, g.DriverDate.Value.ToString("dd.MM.yyyy")), Gain = Loc.T("pc.driver.g"),
            FixLabel = Loc.T("pc.driver.fix"), Fix = () => { Open(url); return Task.FromResult(false); },
        });
    }

    // ---------------- HAGS pentru DLSS Frame Generation ----------------
    private static void FrameGen(List<PcCheckItem> list)
    {
        if (!SystemProfile.HasFrameGenGpu) return;
        var t = TweakCatalog.All.First(x => x.Id == "hags");
        if (t.Read()) { list.Add(Ok("hags", Loc.T("pc.hags.ok"))); return; }
        list.Add(new PcCheckItem
        {
            Id = "hags", Level = "warn", Title = Loc.T("pc.hags.t"), Text = Loc.T("pc.hags.d"), Gain = Loc.T("pc.hags.g"),
            FixLabel = Loc.T("pc.fix.apply.restart"), Fix = () => Task.Run(() => { t.Apply(true); return true; }),
        });
    }

    // ---------------- Memory Integrity (VBS / HVCI) ----------------
    /// <summary>Memory Integrity (HVCI) rulează acum?</summary>
    public static bool VbsRunning()
    {
        try
        {
            using var s = new ManagementObjectSearcher(@"root\Microsoft\Windows\DeviceGuard", "SELECT SecurityServicesRunning FROM Win32_DeviceGuard");
            foreach (ManagementObject o in s.Get())
                using (o)
                    if (o["SecurityServicesRunning"] is uint[] r && r.Contains(2u)) return true;
        }
        catch { }
        return false;
    }

    private static void Vbs(List<PcCheckItem> list)
    {
        bool running = VbsRunning();
        if (!running) { list.Add(Ok("vbs", Loc.T("pc.vbs.ok"))); return; }
        var t = TweakCatalog.All.First(x => x.Id == "vbs");
        list.Add(new PcCheckItem
        {
            Id = "vbs", Level = "info", Title = Loc.T("pc.vbs.t"), Text = Loc.T("pc.vbs.d"), Gain = Loc.T("pc.vbs.g"),
            // comutatorul cere confirmare (risc mare) și spune că trebuie repornit
            FixLabel = t.Read() ? null : Loc.T("pc.vbs.fix"), Fix = () => { t.IsOn = true; return Task.FromResult(t.IsOn); },
        });
    }

    // ---------------- optimizări simple din catalog ----------------
    private static void Tweak(List<PcCheckItem> list, string id, string key)
    {
        var t = TweakCatalog.All.First(x => x.Id == id);
        if (t.Read()) { list.Add(Ok(id, Loc.T(key + ".ok"))); return; }
        list.Add(new PcCheckItem
        {
            Id = id, Level = "warn", Title = Loc.T(key + ".t"), Text = Loc.T(key + ".d"), Gain = Loc.T(key + ".g"),
            FixLabel = Loc.T("pc.fix.apply"), Fix = () => Task.Run(() => { t.Apply(true); return true; }),
        });
    }

    // ---------------- laptop ----------------
    private static void Battery(List<PcCheckItem> list)
    {
        if (!SystemProfile.OnBattery) { list.Add(Ok("battery", Loc.T("pc.battery.ok"))); return; }
        list.Add(new PcCheckItem { Id = "battery", Level = "warn", Title = Loc.T("pc.battery.t"), Text = Loc.T("pc.battery.d"), Gain = Loc.T("pc.battery.g") });
    }

    private static void HybridGpu(List<PcCheckItem> list)
    {
        var exes = GameLibraryService.All().Select(GuessExe).Where(e => e != null).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        var missing = exes.Where(e => !TweakCatalog.HasHighPerfGpu(e)).ToList();
        if (exes.Count == 0) return;
        if (missing.Count == 0) { list.Add(Ok("dgpu", Loc.F("pc.dgpu.ok", exes.Count))); return; }
        list.Add(new PcCheckItem
        {
            Id = "dgpu", Level = "warn", Title = Loc.F("pc.dgpu.t", missing.Count), Text = Loc.F("pc.dgpu.d", SystemProfile.MainGpu?.Name), Gain = Loc.T("pc.dgpu.g"),
            FixLabel = Loc.T("pc.fix.apply"), Fix = () => Task.Run(() => missing.All(TweakCatalog.SetHighPerfGpu)),
        });
    }

    /// <summary>Executabilul jocului: cel exact (jocuri manuale, FiveM) sau cel mai mare .exe din folderul jocului, fără launchere / utilitare.</summary>
    public static string GuessExe(GameEntry g)
    {
        if (!string.IsNullOrEmpty(g.Exe) && File.Exists(g.Exe)) return g.Exe;
        if (g.Source == "fivem")
        {
            string f = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FiveM", "FiveM.exe");
            return File.Exists(f) ? f : null;
        }
        if (string.IsNullOrEmpty(g.InstallDir) || !Directory.Exists(g.InstallDir)) return null;
        try
        {
            return Directory.EnumerateFiles(g.InstallDir, "*.exe", new System.IO.EnumerationOptions { RecurseSubdirectories = true, MaxRecursionDepth = 4, IgnoreInaccessible = true })
                .Where(p => !Regex.IsMatch(Path.GetFileName(p), "crash|report|setup|redist|unins|launcher|easyanticheat|battleye|prereq|helper|update|install|vc_", RegexOptions.IgnoreCase))
                .OrderByDescending(p => new FileInfo(p).Length).FirstOrDefault();
        }
        catch { return null; }
    }

    // ---------------- programe grele pornite ----------------
    private static void Heavy(List<PcCheckItem> list)
    {
        var heavy = BenchFairness.FindHeavy().Where(h => !h.IsGame).ToList();
        if (heavy.Count == 0) return;
        list.Add(new PcCheckItem
        {
            Id = "heavy", Level = "info", Title = Loc.F("pc.heavy.t", string.Join(", ", heavy.Select(h => h.Name))), Text = Loc.T("pc.heavy.d"), Gain = Loc.T("pc.heavy.g"),
        });
    }

    // ---------------- sfaturi pentru placa video / procesor ----------------
    private static void Vendor(List<PcCheckItem> list)
    {
        var g = SystemProfile.MainGpu;
        if (g != null && g.Intel && g.Discrete)
            list.Add(new PcCheckItem { Id = "rebar", Level = "info", Title = Loc.T("pc.rebar.t"), Text = Loc.T("pc.rebar.d"), Gain = Loc.T("pc.rebar.g") });
        if (g != null && g.Amd && g.Discrete)
            list.Add(new PcCheckItem { Id = "antilag", Level = "info", Title = Loc.T("pc.antilag.t"), Text = Loc.T("pc.antilag.d") });
        if (g != null && g.Nvidia)
            list.Add(new PcCheckItem { Id = "reflex", Level = "info", Title = Loc.T("pc.reflex.t"), Text = Loc.T("pc.reflex.d") });
        if (SystemProfile.ApoEligible)
        {
            // APO rulează singur, ca parte din driverul Intel DTT (Intel); fără DTT activ în BIOS + driver, nu rulează deloc
            if (DttInstalled())
                list.Add(Ok("apo", Loc.T("pc.apo.ok")));
            else
                list.Add(new PcCheckItem
                {
                    Id = "apo", Level = "warn", Title = Loc.T("pc.apo.t"), Text = Loc.T("pc.apo.d"), Gain = Loc.T("pc.apo.g"),
                    FixLabel = Loc.T("pc.apo.fix"), Fix = () => { Open("https://www.intel.com/content/www/us/en/support/articles/000095419.html"); return Task.FromResult(false); },
                });
        }
        if (SystemProfile.NeedsCoreParking)
            list.Add(new PcCheckItem { Id = "x3d", Level = "info", Title = Loc.T("pc.x3d.t"), Text = Loc.T("pc.x3d.d") });
    }

    /// <summary>Intel Dynamic Tuning Technology (Intel DTT / IPF): serviciul lui există și pornește (APO rulează în el).</summary>
    public static bool DttInstalled()
    {
        foreach (var name in new[] { "ipf_uf", "esif_uf", "ipfsvc" })
        {
            try
            {
                using var k = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Services\" + name);
                if (k != null && k.GetValue("Start") is int start && start <= 3) return true;
            }
            catch { }
        }
        return Directory.Exists(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "Intel", "Application Performance Optimizer"));
    }

    private static void Open(string url)
    {
        try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch { }
    }
}
