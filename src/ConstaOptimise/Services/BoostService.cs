using System.Diagnostics;
using System.Text.RegularExpressions;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

public sealed class ProcessItem
{
    public int Pid { get; init; }
    public string Name { get; init; }
    public long Memory { get; init; }
    public double Cpu { get; init; }
    public int Count { get; init; } = 1;
    public string MemoryText => Fmt.Bytes(Memory);
    public string CpuText => $"{Cpu:0.0}%";
    public string Initial => string.IsNullOrEmpty(Name) ? "?" : Name.Substring(0, 1).ToUpperInvariant();
}

public static class BoostService
{
    private const string Balanced = "381b4222-f694-41f0-9685-ff5bb260df2e";
    private const string HighPerformance = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c";
    private const string UltimateTemplate = "e9a42b02-d5df-448d-aa00-03f14749eb61";
    private static readonly Regex GuidRx = new(@"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");

    public static string Run(string file, string args, int timeoutMs = 15000)
    {
        try
        {
            var psi = new ProcessStartInfo(file, args) { CreateNoWindow = true, UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true };
            using var p = Process.Start(psi);
            var output = p.StandardOutput.ReadToEndAsync();
            p.WaitForExit(timeoutMs);
            return output.Wait(2000) ? output.Result : "";
        }
        catch { return ""; }
    }

    public static int RunCode(string file, string args, int timeoutMs = 60000)
    {
        try
        {
            var psi = new ProcessStartInfo(file, args) { CreateNoWindow = true, UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true };
            using var p = Process.Start(psi);
            _ = p.StandardOutput.ReadToEndAsync(); _ = p.StandardError.ReadToEndAsync();
            return p.WaitForExit(timeoutMs) ? p.ExitCode : -1;
        }
        catch { return -1; }
    }

    // ---------------- plan de energie ----------------
    // Planul potrivit depinde de procesor (verificat în ghidurile AMD / Microsoft și în testele GamersNexus, PC Gamer, Tom's Hardware):
    //  • AMD (mai ales Ryzen 9 cu două chipleturi: 7950X3D, 9950X3D, 9900X, 9950X): Echilibrat + modul „Performanță maximă” din Setări.
    //    High Performance / Ultimate opresc parcarea nucleelor, iar jocul ajunge pe chipletul greșit (pierderi de două cifre).
    //  • Laptop: Echilibrat + „Performanță maximă” (pe multe laptopuri e singurul plan, iar modul din Setări e pârghia reală).
    //  • Intel desktop: High Performance (Ultimate e identic în rest, nu aduce nimic în plus).
    private static readonly Guid OverlayBest = new("ded574b5-45a0-4f42-8737-46345c09c238");
    private static readonly Guid OverlayBalanced = Guid.Empty;

    public static string ActivePlan() => GuidRx.Match(Run("powercfg", "/getactivescheme")).Value.ToLowerInvariant();

    public static Guid? ActiveOverlay()
    {
        try { return Native.PowerGetEffectiveOverlayScheme(out var g) == 0 ? g : null; } catch { return null; }
    }

    private static void SetOverlay(Guid g) { try { Native.PowerSetActiveOverlayScheme(g); } catch { } }

    /// <summary>Ținta pentru acest PC: "balanced-best" (Echilibrat + Performanță maximă) sau "high" (High Performance).</summary>
    public static string PlanTarget()
    {
        if (SystemProfile.IsLaptop || SystemProfile.IsAmdCpu) return "balanced-best";
        // Intel desktop: High Performance, dacă planul există (pe PC-urile cu Modern Standby Windows îl ascunde)
        return Run("powercfg", "/list").ToLowerInvariant().Contains(HighPerformance) ? "high" : "balanced-best";
    }

    /// <summary>Planul de dinainte (2.8 și mai vechi) sau High Performance pe un procesor care are nevoie de Echilibrat.</summary>
    public static bool WrongPlanForCpu()
    {
        string a = ActivePlan(), u = Settings.Current.UltimatePlanGuid;
        bool aggressive = a == HighPerformance || a == UltimateTemplate || (!string.IsNullOrEmpty(u) && a == u);
        return aggressive && SystemProfile.NeedsCoreParking;
    }

    public static bool IsPerformancePlan()
    {
        string a = ActivePlan(), u = Settings.Current.UltimatePlanGuid;
        if (PlanTarget() == "high") return a == HighPerformance || a == UltimateTemplate || (!string.IsNullOrEmpty(u) && a == u);
        return a == Balanced && ActiveOverlay() == OverlayBest;
    }

    public static void SetPerformancePlan(bool on)
    {
        if (!on)
        {
            Run("powercfg", "/setactive " + Balanced);
            SetOverlay(OverlayBalanced);
            return;
        }
        if (PlanTarget() == "high")
        {
            Run("powercfg", "/setactive " + HighPerformance);
            if (ActivePlan() == HighPerformance) return;
        }
        Run("powercfg", "/setactive " + Balanced);
        SetOverlay(OverlayBest);
    }

    /// <summary>Planul și modul de energie de acum, ca să le putem pune la loc exact cum erau.</summary>
    public sealed record PowerState(string Plan, Guid? Overlay);
    public static PowerState CapturePower() => new(ActivePlan(), ActiveOverlay());
    public static void RestorePower(PowerState s)
    {
        if (s == null) return;
        if (!string.IsNullOrEmpty(s.Plan)) Run("powercfg", "/setactive " + s.Plan);
        if (s.Overlay.HasValue && s.Plan == Balanced) SetOverlay(s.Overlay.Value);
    }

    // ---------------- timer-ul sistemului ----------------
    // Din Windows 10 2004 cererea de timer e doar pentru procesul care o face. Pe Windows 11, cu GlobalTimerResolutionRequests=1
    // (după restart), cererea noastră se aplică iar pe tot sistemul, deci și jocului. Cerem 1 ms, valoarea pe care o cer și motoarele de joc.
    private static bool _timerHeld;
    public static void HoldTimer(bool on)
    {
        try
        {
            if (on == _timerHeld) return;
            Native.NtSetTimerResolution(10000, on, out _);
            _timerHeld = on;
        }
        catch { }
    }

    public static bool GlobalTimerEnabled()
    {
        try
        {
            using var k = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Control\Session Manager\kernel");
            return k?.GetValue("GlobalTimerResolutionRequests") is int v && v == 1;
        }
        catch { return false; }
    }

    // ---------------- RAM ----------------
    public static double UsedRam()
    {
        var m = new Native.MEMORYSTATUSEX();
        Native.GlobalMemoryStatusEx(m);
        return m.ullTotalPhys - m.ullAvailPhys;
    }

    public static (double before, double after) FreeRam()
    {
        double before = UsedRam();
        Native.EnablePrivilege("SeDebugPrivilege");
        Native.EnablePrivilege("SeIncreaseQuotaPrivilege");
        Native.EnablePrivilege("SeProfileSingleProcessPrivilege");
        int self = Environment.ProcessId;
        foreach (var p in Process.GetProcesses())
        {
            try { if (p.Id != self && p.Id > 4) Native.EmptyWorkingSet(p.Handle); }
            catch { }
            finally { p.Dispose(); }
        }
        int cmd = Native.MemoryPurgeStandbyList;
        try { Native.NtSetSystemInformation(Native.SystemMemoryListInformation, ref cmd, sizeof(int)); } catch { }
        Thread.Sleep(600);
        return (before, UsedRam());
    }

    /// <summary>
    /// Curățare „inteligentă”, după logica ISLC: golește lista standby doar dacă memoria cu adevărat liberă a scăzut sub 1 GB
    /// și cache-ul are peste 1 GB. Nu mai golește memoria proceselor (asta forța Windows să le reîncarce de pe disc în timpul jocului
    /// și producea sacadări). Întoarce true dacă a fost nevoie.
    /// </summary>
    public static bool SmartRam()
    {
        const long OneGb = 1L << 30;
        Native.EnablePrivilege("SeProfileSingleProcessPrivilege");
        IntPtr buf = System.Runtime.InteropServices.Marshal.AllocHGlobal(256);
        try
        {
            if (Native.NtQuerySystemInformation(Native.SystemMemoryListInformation, buf, 176, out _) != 0) return false;
            long page = Environment.SystemPageSize;
            long R(int i) => System.Runtime.InteropServices.Marshal.ReadInt64(buf, i * 8);
            long free = (R(0) + R(1)) * page;
            long standby = 0; for (int i = 5; i < 13; i++) standby += R(i);
            standby *= page;
            if (free >= OneGb || standby < OneGb) return false;
            int cmd = Native.MemoryPurgeStandbyList;
            Native.NtSetSystemInformation(Native.SystemMemoryListInformation, ref cmd, sizeof(int));
            return true;
        }
        catch { return false; }
        finally { System.Runtime.InteropServices.Marshal.FreeHGlobal(buf); }
    }

    public static void FlushDns() => Run("ipconfig", "/flushdns");

    // ---------------- procese ----------------
    public static readonly HashSet<string> Protected = new(StringComparer.OrdinalIgnoreCase)
    {
        "System", "Idle", "Registry", "smss", "csrss", "wininit", "winlogon", "services", "lsass", "svchost",
        "dwm", "explorer", "fontdrvhost", "Memory Compression", "sihost", "ctfmon", "audiodg", "spoolsv",
        "SearchHost", "StartMenuExperienceHost", "ShellExperienceHost", "RuntimeBroker", "TextInputHost",
        "MsMpEng", "NisSrv", "SecurityHealthService", "SecurityHealthSystray", "WmiPrvSE", "conhost", "dllhost",
        "taskhostw", "LsaIso", "smartscreen", "CONSTA-Optimise", "SgrmBroker", "MpDefenderCoreService", "wlanext", "dasHost",
    };

    /// <summary>Procesele utilizatorului, grupate pe nume, cu CPU măsurat pe ~1 secundă.</summary>
    public static List<ProcessItem> Processes(int take = 40)
    {
        var first = new Dictionary<int, TimeSpan>();
        foreach (var p in Process.GetProcesses())
        {
            try { first[p.Id] = p.TotalProcessorTime; } catch { }
            finally { p.Dispose(); }
        }
        var sw = Stopwatch.StartNew();
        Thread.Sleep(900);
        double elapsed = sw.Elapsed.TotalMilliseconds * Environment.ProcessorCount;

        var all = new List<ProcessItem>();
        foreach (var p in Process.GetProcesses())
        {
            try
            {
                if (p.SessionId == 0 || Protected.Contains(p.ProcessName)) continue;
                double cpu = first.TryGetValue(p.Id, out var t0) ? (p.TotalProcessorTime - t0).TotalMilliseconds * 100 / elapsed : 0;
                all.Add(new ProcessItem { Pid = p.Id, Name = p.ProcessName, Memory = p.WorkingSet64, Cpu = Math.Max(0, cpu) });
            }
            catch { }
            finally { p.Dispose(); }
        }
        return all.GroupBy(x => x.Name, StringComparer.OrdinalIgnoreCase)
                  .Select(g => new ProcessItem { Pid = g.First().Pid, Name = g.Key, Memory = g.Sum(x => x.Memory), Cpu = g.Sum(x => x.Cpu), Count = g.Count() })
                  .OrderByDescending(x => x.Cpu * 50 + x.Memory / 1048576.0)
                  .Take(take).ToList();
    }

    public static int KillByName(string name)
    {
        if (Protected.Contains(name)) return 0;
        int killed = 0;
        foreach (var p in Process.GetProcessesByName(name))
        {
            try { p.Kill(true); killed++; } catch { }
            finally { p.Dispose(); }
        }
        return killed;
    }
}
