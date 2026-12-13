using System.Diagnostics;
using System.Globalization;
using System.Text.Json;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

public sealed class BenchRun
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N")[..10];
    public DateTime When { get; set; } = DateTime.Now;
    public string Game { get; set; }
    /// <summary>"before" | "after"</summary>
    public string Label { get; set; } = "before";
    public double Seconds { get; set; }
    public int Frames { get; set; }
    public double AvgFps { get; set; }
    public double Low1 { get; set; }
    public double Low01 { get; set; }
    public double AvgFrameTime { get; set; }
    public double P99FrameTime { get; set; }
    /// <summary>FPS-ul mediu pe fiecare jumătate de secundă (pentru grafic).</summary>
    public double[] FpsSeries { get; set; } = Array.Empty<double>();
    /// <summary>Frametime-ul (ms), redus la ~300 de puncte, păstrând vârfurile (sacadările).</summary>
    public double[] FrameTimeSeries { get; set; } = Array.Empty<double>();
    public int Width { get; set; }
    public int Height { get; set; }
    public string Quality { get; set; }
    /// <summary>"scene" (scena simplă) | "stages" (test complet pe etape) | "game" (captură în joc) | "gamestages" (test în joc pe etape)</summary>
    public string Mode { get; set; }
    /// <summary>Scena testului complet: "bistro" (strada 3D) sau "proc" (scena procedurală de rezervă).</summary>
    public string Scene { get; set; }
    /// <summary>Nivelul testului complet (1080p / 1440p / 4k).</summary>
    public string Preset { get; set; }
    /// <summary>Ce a aplicat FPS Boost la a doua etapă a testului automat.</summary>
    public List<string> BoostApplied { get; set; }
    /// <summary>Rezultatele pe etape (testul complet sau testul ghidat din joc).</summary>
    public List<BenchStage> Stages { get; set; } = new();
    /// <summary>Condițiile în care s-a făcut testul: rezoluție, placă video, driver, plan de energie, temperaturi…</summary>
    public BenchConditions Cond { get; set; }
    /// <summary>Jocul ales pentru testul din joc (id din „Verificare jocuri”) și amprenta setărilor lui grafice din momentul testului.</summary>
    public string GameId { get; set; }
    public string SettingsKey { get; set; }
    public int HeavySettings { get; set; }
    [System.Text.Json.Serialization.JsonIgnore] public List<double> RawFrameTimes { get; set; }
    /// <summary>Testul FPS Boost: rezultatul e media a două rulări identice; marja de eroare = cât au diferit între ele (%).</summary>
    public double? NoisePct { get; set; }
    public double? Low1NoisePct { get; set; }
    public double? Low01NoisePct { get; set; }
    public int Repeats { get; set; } = 1;
}

/// <summary>Rezultatul unei etape.</summary>
public sealed class BenchStage
{
    public string Id { get; set; }
    public double AvgFps { get; set; }
    public double Low1 { get; set; }
    public double Low01 { get; set; }
    public double Seconds { get; set; }
    public double[] FpsSeries { get; set; } = Array.Empty<double>();
    /// <summary>Marja de eroare a etapei (%), când rezultatul e media a două rulări.</summary>
    public double? NoisePct { get; set; }
    public string Title => Loc.T("bench.st." + Id);
    public int Score => BenchmarkService.StageScore(AvgFps, Low1);
}

public sealed class LeaderRow
{
    public int Rank { get; init; }
    public string Name { get; init; }
    public string Gpu { get; init; }
    public int Score { get; init; }
    public bool You { get; init; }
    public string ScoreText => Score.ToString("N0");
}

public sealed class GpuBar
{
    public string Gpu { get; init; }
    public int Median { get; init; }
    public int Count { get; init; }
    public double Fraction { get; init; }
    public bool Mine { get; init; }
    public string MedianText => Median.ToString("N0");
}

public sealed class LeaderResult
{
    public string Gpu { get; init; }
    public int Percentile { get; init; }
    public int SameCount { get; init; }
    public int RankAll { get; init; }
    public int TotalAll { get; init; }
    public List<LeaderRow> Top { get; init; } = new();
    public List<GpuBar> Gpus { get; init; } = new();
}

/// <summary>
/// Benchmark cu FPS real măsurat de PresentMon (Intel, open-source): același instrument folosit de recenzenții hardware.
/// Captează toate aplicațiile 3D și alege automat jocul (aplicația cu cele mai multe cadre).
/// </summary>
public static class BenchmarkService
{
    private static readonly string FilePath = Path.Combine(AppConfig.DataDir, "benchmarks.json");
    public static string PresentMonPath => Path.Combine(AppContext.BaseDirectory, "tools", "PresentMon.exe");
    public static bool Available => File.Exists(PresentMonPath);

    private static readonly HashSet<string> Ignore = new(StringComparer.OrdinalIgnoreCase)
    {
        "dwm.exe", "CONSTA-Optimise.exe", "explorer.exe", "msedge.exe", "chrome.exe", "firefox.exe", "Discord.exe", "steamwebhelper.exe",
        "ShellExperienceHost.exe", "StartMenuExperienceHost.exe", "SearchHost.exe", "TextInputHost.exe", "NVIDIA Overlay.exe", "Widgets.exe", "Taskmgr.exe",
        "<error>", "<unknown>",
    };

    /// <summary>Rulează captura pentru durata dată. Întoarce null dacă niciun joc nu a randat cadre.</summary>
    public static async Task<BenchRun> CaptureAsync(int seconds, string label, IProgress<double> progress, CancellationToken ct)
    {
        string csv = Path.Combine(Path.GetTempPath(), $"consta-bench-{DateTime.Now:yyyyMMddHHmmss}.csv");
        var psi = new ProcessStartInfo(PresentMonPath,
            $"--output_file \"{csv}\" --timed {seconds} --terminate_after_timed --stop_existing_session --no_console_stats --session_name CONSTA_Bench")
        { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true };
        using var p = Process.Start(psi) ?? throw new InvalidOperationException("PresentMon");
        _ = p.StandardOutput.ReadToEndAsync(); _ = p.StandardError.ReadToEndAsync();
        var sw = Stopwatch.StartNew();
        try
        {
            while (!p.HasExited)
            {
                await Task.Delay(250, ct);
                progress?.Report(Math.Min(1, sw.Elapsed.TotalSeconds / seconds));
                if (sw.Elapsed.TotalSeconds > seconds + 20) { try { p.Kill(true); } catch { } break; }
            }
        }
        catch (OperationCanceledException)
        {
            try { p.Kill(true); } catch { }
            throw;
        }
        progress?.Report(1);
        await Task.Delay(300, CancellationToken.None);
        if (!File.Exists(csv)) return null;
        try { return Analyze(csv, label); }
        finally { try { File.Delete(csv); } catch { } }
    }

    private static BenchRun Analyze(string csv, string label)
    {
        using var reader = new StreamReader(csv);
        var header = reader.ReadLine()?.Split(',');
        if (header == null) return null;
        int Col(params string[] names) => names.Select(n => Array.FindIndex(header, h => h.Trim().Equals(n, StringComparison.OrdinalIgnoreCase))).FirstOrDefault(i => i >= 0, -1);
        int app = Col("Application", "ProcessName"), ft = Col("MsBetweenPresents", "FrameTime", "msBetweenPresents"), t = Col("TimeInSeconds", "CPUStartTime", "CPUStartQPCTime");
        if (app < 0 || ft < 0) return null;

        var perApp = new Dictionary<string, List<(double t, double ft)>>(StringComparer.OrdinalIgnoreCase);
        string line; double rowTime = 0;
        while ((line = reader.ReadLine()) != null)
        {
            var c = line.Split(',');
            if (c.Length <= Math.Max(app, ft)) continue;
            string a = c[app];
            if (Ignore.Contains(a)) continue;
            if (!double.TryParse(c[ft], NumberStyles.Float, CultureInfo.InvariantCulture, out var f) || f <= 0 || f > 2000) continue;
            if (t >= 0 && c.Length > t && double.TryParse(c[t], NumberStyles.Float, CultureInfo.InvariantCulture, out var tt)) rowTime = header[t].Contains("CPUStartTime", StringComparison.OrdinalIgnoreCase) ? tt / 1000 : tt;
            else rowTime += f / 1000;
            if (!perApp.TryGetValue(a, out var list)) perApp[a] = list = new();
            list.Add((rowTime, f));
        }
        var best = perApp.OrderByDescending(kv => kv.Value.Count).FirstOrDefault();
        if (best.Value == null || best.Value.Count < 30) return null;

        var frames = best.Value;
        var fts = frames.Select(x => x.ft).ToList();
        double total = fts.Sum() / 1000;
        var sorted = fts.OrderByDescending(x => x).ToList();
        double LowFps(double pct)
        {
            int n = Math.Max(1, (int)Math.Round(sorted.Count * pct));
            return 1000 / sorted.Take(n).Average();
        }

        // FPS pe intervale de 0,5 s (grafic)
        var series = new List<double>();
        double acc = 0; int cnt = 0;
        foreach (var f in fts)
        {
            acc += f; cnt++;
            if (acc >= 500) { series.Add(cnt * 1000 / acc); acc = 0; cnt = 0; }
        }

        // frametime redus la ~300 de puncte, cu maximul din fiecare grup (sacadările rămân vizibile)
        int bucket = Math.Max(1, fts.Count / 300);
        var ftSeries = new List<double>();
        for (int i = 0; i < fts.Count; i += bucket) ftSeries.Add(fts.Skip(i).Take(bucket).Max());

        return new BenchRun
        {
            Game = Path.GetFileNameWithoutExtension(best.Key),
            Label = label,
            Seconds = Math.Round(total, 1),
            Frames = fts.Count,
            AvgFps = fts.Count / total,
            Low1 = LowFps(0.01),
            Low01 = LowFps(0.001),
            AvgFrameTime = fts.Average(),
            P99FrameTime = sorted[Math.Min(sorted.Count - 1, (int)(sorted.Count * 0.01))],
            FpsSeries = series.ToArray(),
            FrameTimeSeries = ftSeries.ToArray(),
            RawFrameTimes = fts,
            Mode = "game",
        };
    }

    // ---------------- scena CONSTA Bench ----------------
    public static string ScenePath => Path.Combine(AppContext.BaseDirectory, "ConstaBench.exe");
    public static bool SceneAvailable => File.Exists(ScenePath);

    /// <summary>Rulează scena de test pe tot ecranul și întoarce rezultatul. Null dacă a fost întreruptă (ESC).</summary>
    public static async Task<BenchRun> RunSceneAsync(int seconds, bool extreme, string label)
    {
        string outFile = Path.Combine(Path.GetTempPath(), $"consta-scene-{Guid.NewGuid():N}.json");
        var psi = new ProcessStartInfo(ScenePath, $"--out \"{outFile}\" --seconds {seconds} --quality {(extreme ? "extreme" : "normal")}") { UseShellExecute = false };
        using var p = Process.Start(psi) ?? throw new InvalidOperationException("ConstaBench");
        await p.WaitForExitAsync();
        if (!File.Exists(outFile)) return null;
        try
        {
            using var doc = JsonDocument.Parse(File.ReadAllText(outFile));
            var r = doc.RootElement;
            if (r.TryGetProperty("error", out var err)) { if (err.GetString() == "aborted") return null; throw new InvalidOperationException(err.GetString()); }
            double D(string k) => r.GetProperty(k).GetDouble();
            return new BenchRun
            {
                Game = $"CONSTA Bench · {Loc.T(extreme ? "bench.q.extreme" : "bench.q.normal")} · {r.GetProperty("width").GetInt32()}×{r.GetProperty("height").GetInt32()}",
                Label = label, Seconds = Math.Round(D("seconds"), 1), Frames = r.GetProperty("frames").GetInt32(),
                AvgFps = D("avgFps"), Low1 = D("low1"), Low01 = D("low01"), AvgFrameTime = D("avgFrameTime"), P99FrameTime = D("p99FrameTime"),
                FpsSeries = r.GetProperty("fpsSeries").EnumerateArray().Select(x => x.GetDouble()).ToArray(),
                Width = r.GetProperty("width").GetInt32(), Height = r.GetProperty("height").GetInt32(), Quality = extreme ? "extreme" : "normal", Mode = "scene",
            };
        }
        finally { try { File.Delete(outFile); } catch { } }
    }

    public const int StageSeconds = 15;

    /// <summary>Testul complet pe 4 etape (ca 3DMark). Null dacă a fost întrerupt (ESC).</summary>
    /// <param name="warmup">Secunde de încălzire nemăsurate înainte de prima etapă (0 = doar încălzirea scurtă obișnuită).</param>
    public static async Task<BenchRun> RunStagesAsync(string label, BenchPreset preset = null, string game = null, Action<Process> onStart = null, int warmup = 0, int seconds = StageSeconds)
    {
        // plafonul de FPS NVIDIA (pentru G-Sync) ar limita și scena de test: îl ridicăm pe durata testului și îl punem la loc
        uint? cap = null;
        try { if (Settings.Current.FpsCapSaved || TweakCatalog.All.Any(t => t.Id == "fpscap")) { cap = await Task.Run(() => NvidiaDrs.GetGlobal(NvidiaDrs.FRL_FPS_ID)); if (cap > 0) await Task.Run(() => NvidiaDrs.SetGlobal(NvidiaDrs.FRL_FPS_ID, null)); } }
        catch { cap = null; }
        try { return await RunStagesCoreAsync(label, preset, game, onStart, warmup, seconds); }
        finally { if (cap > 0) { try { await Task.Run(() => NvidiaDrs.SetGlobal(NvidiaDrs.FRL_FPS_ID, cap)); } catch { } } }
    }

    private static async Task<BenchRun> RunStagesCoreAsync(string label, BenchPreset preset, string game, Action<Process> onStart, int warmup, int seconds)
    {
        string outFile = Path.Combine(Path.GetTempPath(), $"consta-stages-{Guid.NewGuid():N}.json");
        string scene = BenchSceneService.Ready ? $" --scene \"{BenchSceneService.Dir}\"" : "";
        string render = preset != null && BenchSceneService.Ready ? $" --render {preset.Render}" : "";
        var psi = new ProcessStartInfo(ScenePath, $"--out \"{outFile}\" --stages --seconds {seconds}{scene}{render}{(warmup > 0 ? $" --warmup {warmup}" : "")}") { UseShellExecute = false };
        using var p = Process.Start(psi) ?? throw new InvalidOperationException("ConstaBench");
        try { onStart?.Invoke(p); } catch { }
        await p.WaitForExitAsync();
        if (!File.Exists(outFile)) return null;
        try
        {
            using var doc = JsonDocument.Parse(File.ReadAllText(outFile));
            var r = doc.RootElement;
            if (r.TryGetProperty("error", out var err)) { if (err.GetString() == "aborted") return null; throw new InvalidOperationException(err.GetString()); }
            double D(JsonElement e, string k) => e.GetProperty(k).GetDouble();
            double[] Ser(JsonElement e) => e.GetProperty("fpsSeries").EnumerateArray().Select(x => x.GetDouble()).ToArray();
            var run = new BenchRun
            {
                Game = game ?? Loc.T("bench.full.name"), Label = label, Mode = "stages", Quality = "stages",
                Scene = r.TryGetProperty("scene", out var sc) ? sc.GetString() : "proc",
                Preset = preset != null && BenchSceneService.Ready ? preset.Id : null,
                Seconds = Math.Round(D(r, "seconds"), 1), Frames = r.GetProperty("frames").GetInt32(),
                AvgFps = D(r, "avgFps"), Low1 = D(r, "low1"), Low01 = D(r, "low01"), AvgFrameTime = D(r, "avgFrameTime"), P99FrameTime = D(r, "p99FrameTime"),
                FpsSeries = Ser(r), Width = r.GetProperty("width").GetInt32(), Height = r.GetProperty("height").GetInt32(),
            };
            foreach (var st in r.GetProperty("stages").EnumerateArray())
                run.Stages.Add(new BenchStage { Id = st.GetProperty("id").GetString(), AvgFps = D(st, "avgFps"), Low1 = D(st, "low1"), Low01 = D(st, "low01"), Seconds = D(st, "seconds"), FpsSeries = Ser(st) });
            return run;
        }
        finally { try { File.Delete(outFile); } catch { } }
    }

    /// <summary>Unește etapele din testul ghidat în joc într-un singur rezultat (FPS și 1% low calculate pe toate cadrele).</summary>
    public static BenchRun Merge(List<(string id, BenchRun run)> parts, string label)
    {
        var all = parts.SelectMany(x => x.run.RawFrameTimes ?? new()).ToList();
        if (all.Count < 30) return null;
        var sorted = all.OrderByDescending(x => x).ToList();
        double Low(double pct) => 1000 / sorted.Take(Math.Max(1, (int)Math.Round(sorted.Count * pct))).Average();
        double total = all.Sum() / 1000;
        var run = new BenchRun
        {
            Game = parts[0].run.Game, Label = label, Mode = "gamestages", Seconds = Math.Round(total, 1), Frames = all.Count,
            AvgFps = all.Count / total, Low1 = Low(0.01), Low01 = Low(0.001), AvgFrameTime = all.Average(),
            P99FrameTime = sorted[Math.Min(sorted.Count - 1, (int)(sorted.Count * 0.01))],
            FpsSeries = parts.SelectMany(x => x.run.FpsSeries).ToArray(),
            FrameTimeSeries = parts.SelectMany(x => x.run.FrameTimeSeries).ToArray(),
        };
        foreach (var (id, r) in parts)
            run.Stages.Add(new BenchStage { Id = id, AvgFps = r.AvgFps, Low1 = r.Low1, Low01 = r.Low01, Seconds = r.Seconds, FpsSeries = r.FpsSeries });
        return run;
    }

    public static int StageScore(double avg, double low1) => (int)Math.Round((avg * 0.7 + low1 * 0.3) * 10);

    /// <summary>Scorul plăcii video: media armonică a etapelor grafice (o etapă slabă trage scorul în jos, ca la 3DMark).</summary>
    public static int GraphicsScore(BenchRun r)
    {
        var g = r.Stages.Where(s => s.Id != "server").Select(s => (double)Math.Max(1, s.Score)).ToList();
        return g.Count == 0 ? 0 : (int)Math.Round(g.Count / g.Sum(x => 1 / x));
    }

    public static int CpuScore(BenchRun r) => r.Stages.FirstOrDefault(s => s.Id == "server")?.Score ?? 0;

    /// <summary>Scorul total al testului complet: 75% placa video, 25% procesorul (media armonică ponderată).</summary>
    public static int TotalScore(BenchRun r)
    {
        int g = GraphicsScore(r), c = CpuScore(r);
        if (g <= 0) return Score(r);
        if (c <= 0) return g;
        return (int)Math.Round(1 / (0.75 / g + 0.25 / c));
    }

    /// <summary>Trimite scorul în clasamentul online și întoarce poziția față de ceilalți utilizatori.</summary>
    public static async Task<LeaderResult> SubmitAsync(BenchRun r)
    {
        var hw = HardwareMonitorService.Instance.Last;
        var res = await ApiClient.PostAsync("/api/app/bench/submit", new
        {
            refreshToken = AccountService.RefreshToken, gpu = hw?.GpuName ?? "?", cpu = hw?.CpuName ?? "",
            quality = r.Quality, width = r.Width, height = r.Height, score = Score(r), avgFps = r.AvgFps, low1 = r.Low1, version = AppConfig.VersionText,
        });
        if (!res.Ok) return null;
        var b = res.Body;
        int I(JsonElement e, string k) => e.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.Number ? (int)v.GetDouble() : 0;
        string S(JsonElement e, string k) => e.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : "";
        string gpu = S(b, "gpu");
        var top = b.GetProperty("top").EnumerateArray().Select((x, i) => new LeaderRow { Rank = i + 1, Name = S(x, "name"), Gpu = S(x, "gpu"), Score = I(x, "score"), You = x.TryGetProperty("you", out var y) && y.GetBoolean() }).ToList();
        var gl = b.GetProperty("gpus").EnumerateArray().Select(x => (gpu: S(x, "gpu"), median: I(x, "median"), count: I(x, "count"))).ToList();
        double max = Math.Max(1, gl.Count > 0 ? gl.Max(x => x.median) : 1);
        return new LeaderResult
        {
            Gpu = gpu, Percentile = I(b, "percentile"), SameCount = I(b, "sameCount"), RankAll = I(b, "rankAll"), TotalAll = I(b, "totalAll"), Top = top,
            Gpus = gl.Select(x => new GpuBar { Gpu = x.gpu, Median = x.median, Count = x.count, Fraction = x.median / max, Mine = x.gpu == gpu }).ToList(),
        };
    }

    /// <summary>Scorul CONSTA: combină FPS-ul mediu cu 1% low (fluiditatea contează).</summary>
    public static int Score(BenchRun r) => (int)Math.Round((r.AvgFps * 0.7 + r.Low1 * 0.3) * 10);

    // ---------------- istoric ----------------
    public static List<BenchRun> Load()
    {
        try { return File.Exists(FilePath) ? JsonSerializer.Deserialize<List<BenchRun>>(File.ReadAllText(FilePath)) ?? new() : new(); }
        catch { return new(); }
    }

    public static void Save(List<BenchRun> runs)
    {
        try { File.WriteAllText(FilePath, JsonSerializer.Serialize(runs.Take(60).ToList())); } catch { }
    }
}
