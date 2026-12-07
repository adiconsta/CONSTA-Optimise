using System.IO.Compression;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text.Json;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

/// <summary>
/// Scena 3D a testului complet: strada Amazon Lumberyard Bistro (Open Research Content Archive, licență CC BY 4.0).
/// Pachetul (~160 MB) nu e în installer: se descarcă o singură dată de pe site, pe bucăți verificate cu SHA-256,
/// și se păstrează în folderul aplicației. Fără el, testul folosește scena procedurală de rezervă.
/// </summary>
public static class BenchSceneService
{
    public const string Version = "bistro-v1";
    public const string Credit = "Amazon Lumberyard Bistro, Open Research Content Archive (ORCA), CC BY 4.0";
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromMinutes(10) };

    public static string Dir => Path.Combine(AppConfig.DataDir, "bench", Version);
    private static string Marker => Path.Combine(Dir, ".ok");

    /// <summary>Scena e descărcată și completă?</summary>
    public static bool Ready => File.Exists(Marker) && File.Exists(Path.Combine(Dir, "geometry.bin")) && File.Exists(Path.Combine(Dir, "scene.json"));

    /// <summary>Mărimea pachetului (pentru întrebarea „descarc?”), din manifest; 0 dacă nu se poate afla.</summary>
    public static async Task<long> SizeAsync()
    {
        try { return (await ManifestAsync()).GetProperty("size").GetInt64(); } catch { return 0; }
    }

    private static async Task<JsonElement> ManifestAsync()
    {
        string json = await Http.GetStringAsync($"{AppConfig.ApiBase}/assets/{Version}/manifest.json");
        return JsonDocument.Parse(json).RootElement.Clone();
    }

    /// <summary>Descarcă și despachetează scena. progress: 0..1. Aruncă excepție dacă ceva nu e în regulă.</summary>
    public static async Task DownloadAsync(IProgress<double> progress, CancellationToken ct)
    {
        var man = await ManifestAsync();
        long total = man.GetProperty("size").GetInt64(), done = 0;
        string root = Path.Combine(AppConfig.DataDir, "bench");
        Directory.CreateDirectory(root);
        string zip = Path.Combine(root, Version + ".zip.part");
        using (var outFs = File.Create(zip))
        {
            foreach (var part in man.GetProperty("parts").EnumerateArray())
            {
                string name = part.GetProperty("name").GetString(), want = part.GetProperty("sha256").GetString();
                using var resp = await Http.GetAsync($"{AppConfig.ApiBase}/assets/{Version}/{name}", HttpCompletionOption.ResponseHeadersRead, ct);
                resp.EnsureSuccessStatusCode();
                using var src = await resp.Content.ReadAsStreamAsync(ct);
                using var sha = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
                var buf = new byte[1 << 20];
                int n;
                while ((n = await src.ReadAsync(buf, ct)) > 0)
                {
                    sha.AppendData(buf, 0, n);
                    await outFs.WriteAsync(buf.AsMemory(0, n), ct);
                    done += n;
                    progress?.Report(Math.Min(0.97, (double)done / total * 0.97));
                }
                if (!string.Equals(Convert.ToHexString(sha.GetHashAndReset()), want, StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException(Loc.T("bench.scene.corrupt"));
            }
        }
        // despachetare într-un folder temporar, apoi mutare (o descărcare întreruptă nu lasă o scenă pe jumătate)
        string tmp = Dir + ".tmp";
        if (Directory.Exists(tmp)) Directory.Delete(tmp, true);
        await Task.Run(() => ZipFile.ExtractToDirectory(zip, tmp), ct);
        File.Delete(zip);
        if (Directory.Exists(Dir)) Directory.Delete(Dir, true);
        Directory.Move(tmp, Dir);
        File.WriteAllText(Marker, Version);
        progress?.Report(1);
        // pachetele vechi (versiuni anterioare ale scenei) nu mai sunt necesare
        foreach (var d in Directory.GetDirectories(root))
            if (!string.Equals(Path.GetFileName(d), Version, StringComparison.OrdinalIgnoreCase)) { try { Directory.Delete(d, true); } catch { } }
    }
}
