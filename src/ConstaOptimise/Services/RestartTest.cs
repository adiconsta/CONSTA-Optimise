using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

/// <summary>
/// Testul cu repornire: măsoară optimizările care au efect abia după restart (Memory Integrity, HAGS, timerul global, Power Throttling),
/// pe care testul automat obișnuit nu le poate schimba pe loc.
///   1. „înainte”: scena de două ori (media + marja de eroare);
///   2. aplică optimizările alese și ține minte starea de dinainte;
///   3. utilizatorul repornește PC-ul;
///   4. la pornirea aplicației: „după”, tot de două ori; apoi poate păstra optimizările sau le poate pune la loc.
/// </summary>
public static class RestartTest
{
    public const string GameName = "CONSTA Bench · Test cu repornire";

    /// <summary>Optimizările cu repornire care încă nu sunt aplicate. Memory Integrity doar dacă utilizatorul o alege explicit.</summary>
    public static List<TweakItem> Candidates(bool includeVbs) =>
        TweakCatalog.All.Where(t => t.NeedsRestart && t.Category == TweakCategory.Fps && (!t.Win11Only || SystemProfile.IsWin11) && !SafeRead(t)
            && (t.Id == "hags" && t.Recommended || t.Id == "globaltimer" || t.Id == "throttle" || t.Id == "vbs" && includeVbs)).ToList();

    private static bool SafeRead(TweakItem t) { try { return t.Read(); } catch { return true; } }

    public static RestartTestState State => Settings.Current.RestartTest;
    public static bool Pending => State != null;

    /// <summary>PC-ul a fost repornit după ce am aplicat optimizările?</summary>
    public static bool Rebooted => State != null && DateTime.Now - TimeSpan.FromMilliseconds(Environment.TickCount64) > State.Started;

    private static async Task<BenchRun> TwiceAsync(string label, BenchPreset preset, Action<int, string> stage, int first)
    {
        stage(first, Loc.T(label == "before" ? "rt.runA" : "rt.runB"));
        var x = await BenchmarkService.RunStagesAsync(label, preset, GameName, null, BoostAbTest.WarmupSeconds);
        if (x == null) return null;
        x.Cond = await Task.Run(BenchFairness.Capture);
        stage(first + 1, Loc.T(label == "before" ? "rt.runA" : "rt.runB"));
        var y = await BenchmarkService.RunStagesAsync(label, preset, GameName, null, 0);
        if (y == null) return null;
        var r = BoostAbTest.Average(x, y, label);
        r.Cond = await Task.Run(BenchFairness.Capture);
        return r;
    }

    /// <summary>Partea 1: testul „înainte” și aplicarea optimizărilor. Întoarce rularea „înainte” (sau null dacă a fost oprită).</summary>
    public static async Task<BenchRun> StartAsync(BenchPreset preset, List<TweakItem> tweaks, Action<int, string> stage)
    {
        var before = await TwiceAsync("before", preset, stage, 1);
        if (before == null) return null;
        stage(3, Loc.T("rt.applying"));
        var state = new RestartTestState { Started = DateTime.Now, Preset = preset.Id };
        await Task.Run(() =>
        {
            foreach (var t in tweaks)
            {
                state.Saved[t.Id] = SafeRead(t);
                try { t.Apply(true); state.Applied.Add(t.Id); } catch { }
            }
        });
        Settings.Current.RestartTest = state;
        Settings.Save();
        return before;
    }

    /// <summary>Partea 2, după restart: testul „după”.</summary>
    public static async Task<BenchRun> FinishAsync(BenchPreset preset, Action<int, string> stage)
    {
        var after = await TwiceAsync("after", preset, stage, 1);
        if (after == null) return null;
        after.BoostApplied = State?.Applied.Select(id => TweakCatalog.All.FirstOrDefault(t => t.Id == id)?.Name ?? id).ToList() ?? new();
        return after;
    }

    /// <summary>Păstrează optimizările (testul se încheie).</summary>
    public static void Keep() { Settings.Current.RestartTest = null; Settings.Save(); }

    /// <summary>Pune la loc starea de dinainte de test (are efect după încă un restart).</summary>
    public static void Revert()
    {
        var s = State;
        if (s != null)
            foreach (var (id, was) in s.Saved)
            {
                var t = TweakCatalog.All.FirstOrDefault(x => x.Id == id);
                try { if (t != null && SafeRead(t) != was) t.Apply(was); } catch { }
            }
        Keep();
    }
}
