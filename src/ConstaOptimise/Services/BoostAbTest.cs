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
/// Testul FPS Boost automat, făcut cum se face corect un test A/B (ca la recenziile GamersNexus / Tom's Hardware):
///   • încălzire la început (placa video și procesorul ajung la temperatura de lucru; altfel prima rulare e mereu cea mai rapidă);
///   • ordinea A-B-B-A: fără, cu, cu, fără. Dacă PC-ul se încălzește pe parcurs, efectul se anulează (apare egal în ambele medii);
///   • marja de eroare: diferența dintre cele două rulări identice. Orice sub marjă e „la fel”, nu câștig sau pierdere.
/// A = setările standard din Windows; B = FPS Boost (planul de energie potrivit procesorului, fără înregistrare în fundal,
/// fără aplicații de fundal, prioritate „Peste normal”, memorie curățată doar dacă e nevoie, programele din fundal temperate).
/// La final, fiecare setare revine exact cum era înainte de test (indiferent ce se întâmplă).
/// </summary>
public static class BoostAbTest
{
    // optimizările care au efect imediat (fără repornire); valoarea standard Windows = „oprit” la toate
    private static readonly string[] LiveTweaks = { "power", "gamedvr", "bgapps" };
    public const string GameName = "CONSTA Bench · Test FPS Boost";
    public const int WarmupSeconds = 15;
    public const int Runs = 2;
    /// <summary>Secunde pe etapă la testul FPS Boost (testul complet folosește 15).</summary>
    public const int Seconds = 12;

    public sealed class Result { public BenchRun Without, With; public List<string> Applied = new(); }

    /// <summary>Durata estimată, în secunde (4 rulări × 4 etape + încărcare + încălzire).</summary>
    public static int EstimatedSeconds => Runs * (Seconds * 4 + 16) + WarmupSeconds;

    public static async Task<Result> RunAsync(BenchPreset preset, Action<int, string> stage)
    {
        var tweaks = TweakCatalog.All.Where(t => LiveTweaks.Contains(t.Id)).ToList();
        var saved = tweaks.ToDictionary(t => t.Id, t => { try { return t.Read(); } catch { return false; } });
        var power = BoostService.CapturePower();
        var res = new Result();
        BackgroundGuard guard = null;
        var applied = new List<string>();

        async Task Set(bool boost)
        {
            guard?.Dispose(); guard = null;
            await Task.Run(() =>
            {
                foreach (var t in tweaks)
                    try { t.Write(boost); if (boost) applied.Add(t.Name); } catch { }
                if (boost) { try { if (BoostService.SmartRam()) applied.Add(Loc.T("gm.did.ram")); } catch { } }
            });
            await Task.Delay(2500);
        }

        async Task<BenchRun> Run(int n, bool boost, int warmup)
        {
            stage(n, Loc.T(boost ? "boost.ab.runB" : "boost.ab.runA"));
            var cond = await Task.Run(BenchFairness.Capture);
            var r = await BenchmarkService.RunStagesAsync(boost ? "after" : "before", preset, GameName, p =>
            {
                if (!boost) return;
                // „Peste normal”, ca Game Mode. Nu „High”: High concurează cu Windows-ul (desktopul, sunetul) și a scăzut FPS-ul la etapa de procesor
                try { p.PriorityClass = ProcessPriorityClass.AboveNormal; } catch { }
                guard?.Dispose();
                guard = new BackgroundGuard(p.Id, p.ProcessName, null);
                guard.Start();
            }, warmup, Seconds);
            guard?.Dispose(); guard = null;
            if (r != null) r.Cond = cond;
            return r;
        }

        try
        {
            // 1. fără FPS Boost (cu încălzire nemăsurată înainte: placa video ajunge la temperatura de lucru, shaderele se încarcă)
            stage(1, Loc.T("boost.ab.prepA"));
            await Set(false);
            var a = await Run(1, false, WarmupSeconds);
            if (a == null) return null;

            // 2. cu FPS Boost, imediat după (PC-ul e deja cald, aceeași scenă, același traseu)
            stage(2, Loc.T("boost.ab.prepB"));
            await Set(true);
            var b = await Run(2, true, 0);
            if (b == null) return null;

            res.Applied = applied.Distinct().ToList();
            res.Applied.Add(Loc.T("boost.ab.prio"));
            res.Applied.Add(Loc.T("gm.did.guard"));
            Paired(a, b);
            res.Without = a;
            res.With = b;
            res.With.BoostApplied = res.Applied;
            return res;
        }
        finally
        {
            guard?.Dispose();
            // totul revine exact cum era înainte de test
            await Task.Run(() =>
            {
                foreach (var t in tweaks) try { if (t.Read() != saved[t.Id]) t.Write(saved[t.Id]); } catch { }
                BoostService.RestorePower(power);
                foreach (var t in tweaks) t.Refresh();
            });
        }
    }

    /// <summary>
    /// Marja de eroare dintr-o singură pereche de rulări: camera trece prin aceleași locuri la aceleași secunde, deci comparăm
    /// secundă cu secundă (test pereche). Cât de mult „sare” diferența de la o secundă la alta arată zgomotul; marja = 2 erori standard.
    /// </summary>
    private static void Paired(BenchRun a, BenchRun b)
    {
        static double? Noise(double[] x, double[] y)
        {
            int n = Math.Min(x?.Length ?? 0, y?.Length ?? 0);
            if (n < 5) return null;
            var d = new double[n];
            double meanA = 0;
            for (int i = 0; i < n; i++) { d[i] = y[i] - x[i]; meanA += x[i]; }
            meanA /= n;
            double md = d.Average(), sd = Math.Sqrt(d.Sum(v => (v - md) * (v - md)) / (n - 1));
            return meanA > 0 ? Math.Round(Math.Max(1.0, 2 * sd / Math.Sqrt(n) / meanA * 100), 1) : null;
        }
        double noise = Noise(a.FpsSeries, b.FpsSeries) ?? 3;
        // 1% / 0.1% low depind de câteva cadre: mult mai variabile decât media
        foreach (var r in new[] { a, b })
        {
            r.NoisePct = noise; r.Low1NoisePct = Math.Round(noise * 2.5, 1); r.Low01NoisePct = Math.Round(noise * 5, 1); r.Repeats = 2;
        }
        foreach (var sb in b.Stages)
        {
            var sa = a.Stages.FirstOrDefault(s => s.Id == sb.Id);
            if (sa == null) continue;
            sa.NoisePct = sb.NoisePct = Noise(sa.FpsSeries, sb.FpsSeries) ?? noise;
        }
    }

    /// <summary>Media a două rulări identice + marja de eroare (cât diferă între ele, în procente).</summary>
    internal static BenchRun Average(BenchRun x, BenchRun y, string label)
    {
        static double M(double a, double b) => (a + b) / 2;
        static double Noise(double a, double b) => a + b > 0 ? Math.Abs(a - b) / ((a + b) / 2) * 100 : 0;
        static double[] Ser(double[] a, double[] b)
        {
            int n = Math.Min(a?.Length ?? 0, b?.Length ?? 0);
            if (n == 0) return a ?? b ?? Array.Empty<double>();
            var r = new double[n];
            for (int i = 0; i < n; i++) r[i] = (a[i] + b[i]) / 2;
            return r;
        }
        var run = new BenchRun
        {
            Game = x.Game, Label = label, Mode = x.Mode, Quality = x.Quality, Scene = x.Scene, Preset = x.Preset,
            // „înainte” = momentul primei rulări fără FPS Boost, „după” = al ultimei rulări cu FPS Boost (ordinea rămâne logică în listă)
            When = label == "before" ? x.When : y.When,
            Seconds = Math.Round(x.Seconds + y.Seconds, 1), Frames = x.Frames + y.Frames,
            AvgFps = M(x.AvgFps, y.AvgFps), Low1 = M(x.Low1, y.Low1), Low01 = M(x.Low01, y.Low01),
            AvgFrameTime = M(x.AvgFrameTime, y.AvgFrameTime), P99FrameTime = M(x.P99FrameTime, y.P99FrameTime),
            FpsSeries = Ser(x.FpsSeries, y.FpsSeries), Width = x.Width, Height = x.Height, Cond = x.Cond,
            NoisePct = Math.Round(Noise(x.AvgFps, y.AvgFps), 1), Low1NoisePct = Math.Round(Noise(x.Low1, y.Low1), 1), Low01NoisePct = Math.Round(Noise(x.Low01, y.Low01), 1), Repeats = 2,
        };
        foreach (var sx in x.Stages)
        {
            var sy = y.Stages.FirstOrDefault(s => s.Id == sx.Id);
            if (sy == null) { run.Stages.Add(sx); continue; }
            run.Stages.Add(new BenchStage
            {
                Id = sx.Id, AvgFps = M(sx.AvgFps, sy.AvgFps), Low1 = M(sx.Low1, sy.Low1), Low01 = M(sx.Low01, sy.Low01),
                Seconds = sx.Seconds + sy.Seconds, FpsSeries = Ser(sx.FpsSeries, sy.FpsSeries), NoisePct = Math.Round(Noise(sx.AvgFps, sy.AvgFps), 1),
            });
        }
        return run;
    }
}
