using System.Diagnostics;
using System.Text.RegularExpressions;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

/// <summary>Nivelul testului complet, ca la 3DMark: scena se desenează la o rezoluție fixă, aleasă după placa video.</summary>
public sealed class BenchPreset
{
    public string Id { get; init; }      // "1080p" | "1440p" | "4k"
    public int W { get; init; }
    public int H { get; init; }
    public string Render => $"{W}x{H}";
    public string Title => Loc.T("bench.preset." + Id);

    public static readonly BenchPreset P1080 = new() { Id = "1080p", W = 1920, H = 1080 };
    public static readonly BenchPreset P1440 = new() { Id = "1440p", W = 2560, H = 1440 };
    public static readonly BenchPreset P4K = new() { Id = "4k", W = 3840, H = 2160 };
    public static readonly BenchPreset[] All = { P1080, P1440, P4K };
    public static BenchPreset ById(string id) => All.FirstOrDefault(p => p.Id == id) ?? P1080;

    /// <summary>
    /// Nivelul potrivit plăcii video: plăcile de top (RTX 4080 / 4090 / 5080 / 5090, RX 7900) primesc 4K,
    /// cele puternice (RTX 3070+ / 4060 Ti+ / 5060 Ti+, RX 6800+ / 7700 XT+ / 9070) 1440p, restul 1080p.
    /// </summary>
    public static BenchPreset Auto(string gpu)
    {
        gpu ??= "";
        bool M(string rx) => Regex.IsMatch(gpu, rx, RegexOptions.IgnoreCase);
        if (M(@"RTX\s*(4080|4090|5080|5090)|RX\s*7900|RTX\s*PRO\s*6000|RTX\s*6000")) return P4K;
        if (M(@"RTX\s*(3070|3080|3090|4060\s*Ti|4070|5060\s*Ti|5070)|RX\s*(6800|6900|6950|7700|7800|9070)|Arc\s*B7")) return P1440;
        return P1080;
    }
}

/// <summary>
/// Testul FPS Boost automat, în două etape, pe același PC, una după alta:
///   1. Fără FPS Boost: setările de performanță ale aplicației sunt puse temporar la valorile standard din Windows.
///   2. Cu FPS Boost: optimizările aplicației + tot ce face Game Mode pentru un joc (prioritate, nuclee de performanță,
///      plan de energie la maximum, memorie eliberată, timer de 0,5 ms).
/// La final, fiecare setare revine exact cum era înainte de test (indiferent ce se întâmplă).
/// </summary>
public static class BoostAbTest
{
    // optimizările care au efect imediat (fără repornire); valoarea standard Windows = „oprit” la toate
    private static readonly string[] LiveTweaks = { "power", "gamedvr", "mmcss", "bgapps" };
    public const string GameName = "CONSTA Bench · Test FPS Boost";

    public sealed class Result { public BenchRun Without, With; public List<string> Applied = new(); }

    public static async Task<Result> RunAsync(BenchPreset preset, Action<int, string> stage)
    {
        var tweaks = TweakCatalog.All.Where(t => LiveTweaks.Contains(t.Id)).ToList();
        var saved = tweaks.ToDictionary(t => t.Id, t => { try { return t.Read(); } catch { return false; } });
        string plan = BoostService.ActivePlan();
        var res = new Result();
        try
        {
            // ---- etapa 1: Windows standard ----
            stage(1, Loc.T("boost.ab.prep1"));
            await Task.Run(() => { foreach (var t in tweaks) try { t.Write(false); } catch { } });
            await Task.Delay(2500);
            var cond1 = await Task.Run(BenchFairness.Capture);
            stage(1, Loc.T("boost.ab.run1"));
            res.Without = await BenchmarkService.RunStagesAsync("before", preset, GameName, null, false);
            if (res.Without == null) return null;
            res.Without.Cond = cond1;

            // ---- etapa 2: cu FPS Boost ----
            stage(2, Loc.T("boost.ab.prep2"));
            await Task.Run(() =>
            {
                foreach (var t in tweaks)
                    try { t.Write(true); res.Applied.Add(t.Name); } catch { }
                try { BoostService.FreeRam(); res.Applied.Add(Loc.T("gm.did.ram")); } catch { }
            });
            res.Applied.Add(Loc.T("boost.ab.prio"));
            if (CpuTopology.IsHybrid && CpuTopology.PCoreMask != 0) res.Applied.Add(Loc.T("gm.did.pcores"));
            res.Applied.Add(Loc.T("boost.ab.timer"));
            await Task.Delay(2500);
            var cond2 = await Task.Run(BenchFairness.Capture);
            stage(2, Loc.T("boost.ab.run2"));
            res.With = await BenchmarkService.RunStagesAsync("after", preset, GameName, p =>
            {
                // ce face Game Mode pentru un joc pornit
                try { p.PriorityClass = ProcessPriorityClass.High; } catch { }
                try { if (CpuTopology.IsHybrid && CpuTopology.PCoreMask != 0) p.ProcessorAffinity = new IntPtr(CpuTopology.PCoreMask); } catch { }
            }, true);
            if (res.With == null) return null;
            res.With.Cond = cond2;
            res.With.BoostApplied = res.Applied.Distinct().ToList();
            return res;
        }
        finally
        {
            // totul revine exact cum era înainte de test
            await Task.Run(() =>
            {
                foreach (var t in tweaks) try { if (t.Read() != saved[t.Id]) t.Write(saved[t.Id]); } catch { }
                if (!string.IsNullOrEmpty(plan)) BoostService.Run("powercfg", "/setactive " + plan);
                foreach (var t in tweaks) t.Refresh();
            });
        }
    }
}
