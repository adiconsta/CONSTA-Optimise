using System.Diagnostics;
using System.Management;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using ConstaOptimise.Core;
using Microsoft.Win32;

namespace ConstaOptimise.Services;

/// <summary>Condițiile în care s-a făcut un test. Două teste se compară corect doar dacă au aceleași condiții de bază.</summary>
public sealed class BenchConditions
{
    public int Width { get; set; }
    public int Height { get; set; }
    public int Refresh { get; set; }
    public string Gpu { get; set; }
    public string GpuDriver { get; set; }
    public string Cpu { get; set; }
    public string PowerPlan { get; set; }
    public string PowerPlanGuid { get; set; }
    public bool OnBattery { get; set; }
    public int Processes { get; set; }
    public double RamUsedPct { get; set; }
    public float? CpuTemp { get; set; }
    public float? GpuTemp { get; set; }
    public string AppVersion { get; set; }
    /// <summary>Programele grele pornite în momentul testului (jocuri, Discord, browsere…).</summary>
    public List<string> HeavyApps { get; set; } = new();
}

/// <summary>Un program care consumă placa video sau procesorul și strică rezultatul testului.</summary>
public sealed class HeavyApp
{
    public string Name { get; init; }
    public bool IsGame { get; init; }
    public List<int> Pids { get; init; } = new();
}

/// <summary>Un rând din verificarea „comparația e corectă?”.</summary>
public sealed class FairItem
{
    /// <summary>"ok" | "warn" | "bad"</summary>
    public string Level { get; init; }
    public string Text { get; init; }
    public string Icon => Level == "ok" ? "" : Level == "warn" ? "" : "";
}

public static class BenchFairness
{
    // numele proceselor → numele afișat; jocurile trebuie închise neapărat, restul e recomandat
    private static readonly (string pattern, string name, bool game)[] Heavy =
    {
        (@"^FiveM", "FiveM", true), (@"^GTA5(_Enhanced)?$", "GTA V", true), (@"^cs2$", "Counter-Strike 2", true),
        (@"^VALORANT(-Win64-Shipping)?$", "VALORANT", true), (@"^FortniteClient", "Fortnite", true), (@"^r5apex", "Apex Legends", true),
        (@"^Discord$", "Discord", false), (@"^chrome$", "Google Chrome", false), (@"^msedge$", "Microsoft Edge", false),
        (@"^firefox$", "Firefox", false), (@"^opera(_gx)?$", "Opera", false), (@"^brave$", "Brave", false),
        (@"^Spotify$", "Spotify", false), (@"^obs(64|32)?$", "OBS", false), (@"^wallpaper(32|64)$", "Wallpaper Engine", false),
        (@"^EpicGamesLauncher$", "Epic Games", false), (@"^RiotClientServices$", "Riot Client", false), (@"^Medal$", "Medal", false),
        (@"^steamwebhelper$", "Steam", false), (@"^Teams$|^ms-teams$", "Teams", false),
    };

    /// <summary>Ce programe grele sunt pornite acum (fără CONSTA și fără serviciile Windows).</summary>
    public static List<HeavyApp> FindHeavy()
    {
        var map = new Dictionary<string, HeavyApp>();
        foreach (var p in Process.GetProcesses())
        {
            try
            {
                foreach (var (pat, name, game) in Heavy)
                {
                    if (!Regex.IsMatch(p.ProcessName, pat, RegexOptions.IgnoreCase)) continue;
                    if (!map.TryGetValue(name, out var h)) map[name] = h = new HeavyApp { Name = name, IsGame = game };
                    h.Pids.Add(p.Id);
                    break;
                }
            }
            catch { }
            finally { p.Dispose(); }
        }
        // jocul pornit detectat de Game Mode, chiar dacă nu e în listă
        var g = GameModeService.Instance.ActiveGame;
        int gpid = GameModeService.Instance.ActivePid;
        if (g != null && gpid > 0 && !map.Values.Any(x => x.IsGame))
            map[g.Name] = new HeavyApp { Name = g.Name, IsGame = true, Pids = { gpid } };
        return map.Values.OrderByDescending(x => x.IsGame).ThenBy(x => x.Name).ToList();
    }

    /// <summary>Închide programele: întâi frumos (ca la X), apoi forțat după câteva secunde dacă nu s-au închis.</summary>
    public static async Task CloseAsync(IEnumerable<HeavyApp> apps)
    {
        var procs = new List<Process>();
        foreach (var a in apps)
            foreach (var id in a.Pids)
                try { var p = Process.GetProcessById(id); procs.Add(p); try { p.CloseMainWindow(); } catch { } } catch { }
        for (int i = 0; i < 30 && procs.Any(p => { try { return !p.HasExited; } catch { return false; } }); i++) await Task.Delay(100);
        foreach (var p in procs)
        {
            try { if (!p.HasExited) p.Kill(entireProcessTree: true); } catch { }
            p.Dispose();
        }
        await Task.Delay(1500); // lasă placa video și procesorul să se liniștească
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct SYSTEM_POWER_STATUS { public byte ACLineStatus, BatteryFlag, BatteryLifePercent, SystemStatusFlag; public int BatteryLifeTime, BatteryFullLifeTime; }
    [DllImport("kernel32.dll")] private static extern bool GetSystemPowerStatus(out SYSTEM_POWER_STATUS s);

    /// <summary>Notează condițiile chiar înainte de test.</summary>
    public static BenchConditions Capture()
    {
        var c = new BenchConditions { AppVersion = AppConfig.VersionText };
        try
        {
            using var s = new ManagementObjectSearcher("SELECT Name, DriverVersion, CurrentHorizontalResolution, CurrentVerticalResolution, CurrentRefreshRate FROM Win32_VideoController");
            foreach (ManagementObject o in s.Get())
            {
                using (o)
                {
                    string n = o["Name"]?.ToString();
                    if (string.IsNullOrWhiteSpace(n) || Regex.IsMatch(n, "Remote|Virtual|Basic Display|Meta", RegexOptions.IgnoreCase)) continue;
                    bool dedicated = Regex.IsMatch(n, @"NVIDIA|GeForce|Radeon RX|Radeon Pro|Arc", RegexOptions.IgnoreCase);
                    if (c.Gpu != null && !dedicated) continue;
                    c.Gpu = n.Trim(); c.GpuDriver = o["DriverVersion"]?.ToString();
                    if (o["CurrentHorizontalResolution"] is uint w && w > 0) { c.Width = (int)w; c.Height = (int)(uint)o["CurrentVerticalResolution"]; }
                    if (o["CurrentRefreshRate"] is uint r) c.Refresh = (int)r;
                }
            }
        }
        catch { }
        if (c.Width == 0)
        {
            c.Width = (int)System.Windows.SystemParameters.PrimaryScreenWidth;
            c.Height = (int)System.Windows.SystemParameters.PrimaryScreenHeight;
        }
        try
        {
            c.PowerPlanGuid = BoostService.ActivePlan();
            string outp = BoostService.Run("powercfg", "/getactivescheme");
            var m = Regex.Match(outp, @"\(([^)]+)\)\s*\*?\s*$", RegexOptions.Multiline);
            c.PowerPlan = m.Success ? m.Groups[1].Value.Trim() : c.PowerPlanGuid;
        }
        catch { }
        try { if (GetSystemPowerStatus(out var ps)) c.OnBattery = ps.ACLineStatus == 0; } catch { }
        try { c.Processes = Process.GetProcesses().Length; } catch { }
        try { c.HeavyApps = FindHeavy().Select(x => x.Name).ToList(); } catch { }
        var hw = HardwareMonitorService.Instance.Last;
        if (hw != null)
        {
            c.Cpu = hw.CpuName; c.CpuTemp = hw.CpuTemp; c.GpuTemp = hw.GpuTemp; c.Gpu ??= hw.GpuName;
            c.RamUsedPct = hw.RamTotal > 0 ? hw.RamUsed / hw.RamTotal * 100 : 0;
        }
        return c;
    }

    /// <summary>
    /// Verificările de dinaintea testului: ce ar putea strica rezultatul (laptop pe baterie, PC încins, multe programe pornite).
    /// </summary>
    public static List<FairItem> PreTest(BenchConditions c, BenchRun before)
    {
        var l = new List<FairItem>();
        void Add(string lvl, string key, params object[] a) => l.Add(new FairItem { Level = lvl, Text = a.Length == 0 ? Loc.T(key) : Loc.F(key, a) });
        if (c.OnBattery) Add("bad", "bf.pre.battery");
        else Add("ok", "bf.pre.ac");
        if (c.HeavyApps.Count > 0) Add("bad", "bf.pre.heavy", string.Join(", ", c.HeavyApps));
        else Add("ok", "bf.pre.noheavy");
        if (c.GpuTemp is > 75 || c.CpuTemp is > 85) Add("warn", "bf.pre.hot");
        else Add("ok", "bf.pre.cool");
        if (before?.Cond != null)
        {
            if (before.Cond.Width != c.Width || before.Cond.Height != c.Height) Add("bad", "bf.pre.res", before.Cond.Width, before.Cond.Height, c.Width, c.Height);
            else Add("ok", "bf.pre.sameres", c.Width, c.Height);
        }
        return l;
    }

    /// <summary>Se pot compara cele două teste? Lista spune exact ce e la fel și ce diferă.</summary>
    public static List<FairItem> Compare(BenchRun before, BenchRun after)
    {
        var l = new List<FairItem>();
        void Add(string lvl, string key, params object[] a) => l.Add(new FairItem { Level = lvl, Text = a.Length == 0 ? Loc.T(key) : Loc.F(key, a) });
        var b = before.Cond; var a = after.Cond;

        if (before.Mode != after.Mode || (before.Mode == "stages" && before.Stages.Count != after.Stages.Count))
            Add("bad", "bf.c.mode");
        else if (before.Mode == "stages" && (before.Scene ?? "proc") != (after.Scene ?? "proc"))
            Add("bad", "bf.c.scene");
        else if (before.Mode == "stages" && (before.Preset ?? "") != (after.Preset ?? ""))
            Add("bad", "bf.c.preset");
        else Add("ok", "bf.c.samemode");

        if (b == null || a == null) { Add("warn", "bf.c.old"); return l; }

        if (b.Width != a.Width || b.Height != a.Height) Add("bad", "bf.c.res", b.Width, b.Height, a.Width, a.Height);
        else Add("ok", "bf.c.sameres", a.Width, a.Height);

        if (!string.Equals(b.Gpu, a.Gpu, StringComparison.OrdinalIgnoreCase)) Add("bad", "bf.c.gpu");
        else if (!string.Equals(b.GpuDriver, a.GpuDriver)) Add("warn", "bf.c.driver", b.GpuDriver, a.GpuDriver);
        else Add("ok", "bf.c.samegpu");

        if (b.OnBattery || a.OnBattery) Add("bad", "bf.c.battery");

        // programe grele pornite doar la unul dintre teste: diferența vine (și) din ele, nu doar din optimizări
        var bh = b.HeavyApps ?? new(); var ah = a.HeavyApps ?? new();
        var onlyBefore = bh.Except(ah).ToList(); var onlyAfter = ah.Except(bh).ToList();
        if (onlyBefore.Count > 0) Add("warn", "bf.c.heavy.before", string.Join(", ", onlyBefore));
        if (onlyAfter.Count > 0) Add("warn", "bf.c.heavy.after", string.Join(", ", onlyAfter));
        if (onlyBefore.Count == 0 && onlyAfter.Count == 0) Add("ok", bh.Count == 0 ? "bf.c.noheavy" : "bf.c.sameheavy");

        if (b.GpuTemp is float bt && a.GpuTemp is float at && Math.Abs(bt - at) >= 15) Add("warn", "bf.c.temp", bt.ToString("0"), at.ToString("0"));

        if (after.Mode is "game" or "gamestages")
        {
            if (before.Game != after.Game) Add("bad", "bf.c.game");
            if (!string.IsNullOrEmpty(before.SettingsKey) && !string.IsNullOrEmpty(after.SettingsKey))
            {
                if (before.SettingsKey != after.SettingsKey) Add("warn", "bf.c.settings");
                else Add("ok", "bf.c.samesettings");
            }
            Add("warn", "bf.c.ingame");
        }
        return l;
    }

    /// <summary>Comparația e validă? (nicio problemă „roșie”)</summary>
    public static bool Valid(List<FairItem> items) => items.All(i => i.Level != "bad");

    /// <summary>Ce s-a schimbat pe PC între cele două teste: optimizările din istoric, planul de energie, procesele pornite.</summary>
    public static List<string> Changes(BenchRun before, BenchRun after)
    {
        var l = new List<string>();
        // testul FPS Boost automat: lista exactă a ce a aplicat la a doua etapă
        if (after.BoostApplied is { Count: > 0 }) return after.BoostApplied.ToList();
        foreach (var e in HistoryService.All.Where(e => e.When > before.When && e.When < after.When && !e.Undone && e.Source != "undo").Reverse())
        {
            string t = e.Kind == "tweak" ? Loc.F(e.Value ? "hist.on" : "hist.off", Loc.T($"tw.{e.TweakId}.n"))
                     : e.Kind == "app" ? Loc.F("hist.app", e.Label) : e.Label;
            if (!string.IsNullOrWhiteSpace(t) && !l.Contains(t)) l.Add(t);
        }
        var b = before.Cond; var a = after.Cond;
        if (b != null && a != null)
        {
            if (!string.Equals(b.PowerPlanGuid, a.PowerPlanGuid, StringComparison.OrdinalIgnoreCase)) l.Add(Loc.F("bf.ch.plan", b.PowerPlan, a.PowerPlan));
            if (b.Processes - a.Processes >= 10) l.Add(Loc.F("bf.ch.procs", b.Processes - a.Processes));
            if (b.RamUsedPct - a.RamUsedPct >= 5) l.Add(Loc.F("bf.ch.ram", b.RamUsedPct.ToString("0"), a.RamUsedPct.ToString("0")));
        }
        if (l.Count > 12) l = l.Take(12).Append(Loc.F("bf.ch.more", l.Count - 12)).ToList();
        return l;
    }
}
