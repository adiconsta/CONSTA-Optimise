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
                Width = r.GetProperty("width").GetInt32(), Height = r.GetProperty("height").GetInt32(), Quality = extreme ? "extreme" : "normal",
            };
        }
        finally { try { File.Delete(outFile); } catch { } }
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
