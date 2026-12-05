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
    public static string ActivePlan() => GuidRx.Match(Run("powercfg", "/getactivescheme")).Value.ToLowerInvariant();

    private static string EnsureUltimatePlan()
    {
        var s = Settings.Current;
        string list = Run("powercfg", "/list").ToLowerInvariant();
        if (!string.IsNullOrEmpty(s.UltimatePlanGuid) && list.Contains(s.UltimatePlanGuid)) return s.UltimatePlanGuid;
        string created = GuidRx.Match(Run("powercfg", "-duplicatescheme " + UltimateTemplate)).Value.ToLowerInvariant();
        if (string.IsNullOrEmpty(created)) return HighPerformance;
        Run("powercfg", $"-changename {created} \"CONSTA Ultimate\" \"CONSTA Optimise\"");
        s.UltimatePlanGuid = created;
        Settings.Save();
        return created;
    }

    public static bool IsPerformancePlan()
    {
        string a = ActivePlan(), u = Settings.Current.UltimatePlanGuid;
        return a == HighPerformance || a == UltimateTemplate || (!string.IsNullOrEmpty(u) && a == u);
    }

    public static void SetPerformancePlan(bool on)
    {
        string guid = on ? EnsureUltimatePlan() : Balanced;
        Run("powercfg", "/setactive " + guid);
        if (on && ActivePlan() != guid) Run("powercfg", "/setactive " + HighPerformance);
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
