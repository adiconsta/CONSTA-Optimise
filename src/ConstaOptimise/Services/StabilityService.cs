using System.Diagnostics.Eventing.Reader;
using System.Text.RegularExpressions;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

public sealed class StabilityEvent
{
    public DateTime When { get; init; }
    /// <summary>"whea" | "bsod" | "power" | "gpu" | "crash"</summary>
    public string Kind { get; init; }
    public string Title { get; init; }
    public string Detail { get; init; }
    public string Level { get; init; }
    public string Icon => Kind switch { "whea" => "", "bsod" => "", "power" => "", "gpu" => "", _ => "" };
    /// <summary>Câte evenimente identice au fost comasate în acest rând.</summary>
    public int Count { get; init; } = 1;
    public DateTime First { get; init; }
    public string CountText => Count > 1 ? "×" + Count : "";
    public bool Multi => Count > 1;
    public string WhenText => Count > 1 && First.Date != When.Date
        ? First.ToString("dd.MM") + " – " + When.ToString("dd.MM.yyyy")
        : When.ToString("dd.MM.yyyy  HH:mm");
}

public sealed class StabilityReport
{
    public List<StabilityEvent> Events { get; init; } = new();
    public int Whea { get; init; }
    public int Bsod { get; init; }
    public int Power { get; init; }
    public int Gpu { get; init; }
    public int Crash { get; init; }
    /// <summary>"ok" | "warn" | "bad"</summary>
    public string Level { get; init; }
    public string Verdict { get; init; }
    public List<string> Advice { get; init; } = new();
}

/// <summary>
/// Monitor de stabilitate: citește din jurnalele Windows erorile hardware (WHEA), ecranele albastre, repornirile neașteptate,
/// resetările driverului video și crash-urile jocurilor din ultimele 30 de zile, și le explică pe înțeles.
/// </summary>
public static class StabilityService
{
    private static IEnumerable<EventRecord> Read(string log, string xpath, int max = 200)
    {
        var list = new List<EventRecord>();
        try
        {
            using var reader = new EventLogReader(new EventLogQuery(log, PathType.LogName, xpath) { ReverseDirection = true });
            for (int i = 0; i < max; i++)
            {
                var e = reader.ReadEvent();
                if (e == null) break;
                list.Add(e);
            }
        }
        catch { }
        return list;
    }

    private static string Since(int days) => $"TimeCreated[timediff(@SystemTime) <= {days * 86400000L}]";

    private static string Msg(EventRecord e)
    {
        try { return e.FormatDescription() ?? ""; } catch { return ""; }
    }

    public static StabilityReport Run(int days = 30)
    {
        var ev = new List<StabilityEvent>();
        string t = Since(days);

        // 1. erori hardware (procesor, memorie, PCIe)
        foreach (var e in Read("System", $"*[System[Provider[@Name='Microsoft-Windows-WHEA-Logger'] and {t}]]"))
        {
            bool fatal = e.Level is 1 or 2;
            string m = Msg(e);
            string comp = Regex.IsMatch(m, "Processor|Processor Core|Cache Hierarchy", RegexOptions.IgnoreCase) ? Loc.T("stab.comp.cpu")
                        : Regex.IsMatch(m, "PCI", RegexOptions.IgnoreCase) ? Loc.T("stab.comp.pci")
                        : Regex.IsMatch(m, "Memory", RegexOptions.IgnoreCase) ? Loc.T("stab.comp.ram") : Loc.T("stab.comp.hw");
            ev.Add(new StabilityEvent { When = e.TimeCreated ?? DateTime.MinValue, Kind = "whea", Level = fatal ? "bad" : "warn",
                Title = Loc.F(fatal ? "stab.whea.fatal" : "stab.whea", comp), Detail = Loc.T("stab.whea.d") });
        }

        // 2. ecrane albastre (BugCheck)
        foreach (var e in Read("System", $"*[System[(EventID=1001) and Provider[@Name='Microsoft-Windows-WER-SystemErrorReporting'] and {t}]]"))
        {
            string m = Msg(e);
            string code = Regex.Match(m, @"0x[0-9a-fA-F]{8}").Value;
            ev.Add(new StabilityEvent { When = e.TimeCreated ?? DateTime.MinValue, Kind = "bsod", Level = "bad",
                Title = Loc.F("stab.bsod", string.IsNullOrEmpty(code) ? "?" : code), Detail = BugcheckHint(code) });
        }

        // 3. reporniri neașteptate (Kernel-Power 41)
        foreach (var e in Read("System", $"*[System[(EventID=41) and Provider[@Name='Microsoft-Windows-Kernel-Power'] and {t}]]"))
            ev.Add(new StabilityEvent { When = e.TimeCreated ?? DateTime.MinValue, Kind = "power", Level = "warn", Title = Loc.T("stab.power"), Detail = Loc.T("stab.power.d") });

        // 4. driverul video s-a oprit și a fost repornit (TDR)
        foreach (var e in Read("System", $"*[System[(EventID=4101) and {t}]]"))
            ev.Add(new StabilityEvent { When = e.TimeCreated ?? DateTime.MinValue, Kind = "gpu", Level = "warn", Title = Loc.T("stab.tdr"), Detail = Loc.T("stab.tdr.d") });
        foreach (var e in Read("System", $"*[System[Provider[@Name='nvlddmkm'] and (EventID=13 or EventID=14 or EventID=153) and {t}]]"))
            ev.Add(new StabilityEvent { When = e.TimeCreated ?? DateTime.MinValue, Kind = "gpu", Level = "warn", Title = Loc.T("stab.nv"), Detail = Loc.T("stab.tdr.d") });

        // 5. crash-uri de aplicații (jocuri în special)
        var games = GameLibraryService.All();
        foreach (var e in Read("Application", $"*[System[(EventID=1000) and Provider[@Name='Application Error'] and {t}]]", 300))
        {
            string app = e.Properties.Count > 0 ? e.Properties[0].Value?.ToString() : null;
            if (string.IsNullOrEmpty(app)) continue;
            string module = e.Properties.Count > 3 ? e.Properties[3].Value?.ToString() : "";
            string name = Path.GetFileNameWithoutExtension(app);
            bool isGame = games.Any(g => g.Matches(name, null)) || Regex.IsMatch(name, GameLibraryService.FiveMPattern, RegexOptions.IgnoreCase)
                          || Regex.IsMatch(name, "GTA5|FiveM|Shipping|Game|Win64", RegexOptions.IgnoreCase);
            if (!isGame) continue;
            ev.Add(new StabilityEvent { When = e.TimeCreated ?? DateTime.MinValue, Kind = "crash", Level = "warn",
                Title = Loc.F("stab.crash", name), Detail = string.IsNullOrEmpty(module) ? Loc.T("stab.crash.d") : Loc.F("stab.crash.mod", module) });
        }

        ev = ev.OrderByDescending(x => x.When).ToList();
        int whea = ev.Count(x => x.Kind == "whea"), bsod = ev.Count(x => x.Kind == "bsod"), pw = ev.Count(x => x.Kind == "power"),
            gpu = ev.Count(x => x.Kind == "gpu"), crash = ev.Count(x => x.Kind == "crash");

        var advice = new List<string>();
        string cpu = "";
        try { using var k = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(@"HARDWARE\DESCRIPTION\System\CentralProcessor\0"); cpu = k?.GetValue("ProcessorNameString") as string ?? ""; } catch { }
        bool raptor = Regex.IsMatch(cpu, @"i[579]-1[34]\d{2,3}");
        if (whea > 0 && raptor) advice.Add(Loc.T("stab.adv.raptor"));
        else if (whea > 0) advice.Add(Loc.T("stab.adv.whea"));
        if (bsod > 0 || pw > 2) advice.Add(Loc.T("stab.adv.bsod"));
        if (gpu > 0) advice.Add(Loc.T("stab.adv.gpu"));
        if (crash > 3) advice.Add(Loc.T("stab.adv.crash"));

        string level = bsod > 0 || ev.Any(x => x.Kind == "whea" && x.Level == "bad") || whea > 5 ? "bad" : ev.Count > 0 ? "warn" : "ok";
        return new StabilityReport
        {
            Events = ev.Take(150).ToList(), Whea = whea, Bsod = bsod, Power = pw, Gpu = gpu, Crash = crash,
            Level = level, Verdict = Loc.T(level == "ok" ? "stab.v.ok" : level == "warn" ? "stab.v.warn" : "stab.v.bad"), Advice = advice,
        };
    }

    private static string BugcheckHint(string code) => (code ?? "").ToLowerInvariant() switch
    {
        "0x00000124" => Loc.T("stab.bc.124"),
        "0x0000001a" or "0x00000050" => Loc.T("stab.bc.ram"),
        "0x00000116" or "0x00000117" => Loc.T("stab.bc.gpu"),
        "0x0000009f" => Loc.T("stab.bc.9f"),
        "0x000000d1" or "0x0000000a" => Loc.T("stab.bc.driver"),
        "0x00000101" => Loc.T("stab.bc.101"),
        _ => Loc.T("stab.bc.other"),
    };
}
