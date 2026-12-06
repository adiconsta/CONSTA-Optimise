using System.Diagnostics;
using System.Security.Cryptography;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

public sealed class UpdateInfo
{
    public string Version { get; init; }
    public string Notes { get; init; }
    public long Size { get; init; }
    public string SizeText => Fmt.Bytes(Size);
}

/// <summary>Verifică pe server dacă a apărut o versiune nouă, o descarcă, verifică SHA-256 și o instalează silențios.</summary>
public static class UpdateService
{
    public static UpdateInfo Available { get; private set; }
    public static event Action<UpdateInfo> Found;
    public static bool LastCheckFailed { get; private set; }

    public static async Task<UpdateInfo> CheckAsync()
    {
        var r = await ApiClient.GetAsync("/api/app/latest");
        LastCheckFailed = r.Offline;
        if (r.Ok) SeasonalTheme.SetServer(r.Str("theme"));
        string v = r.Ok ? r.Str("version") : null;
        if (v != null && System.Version.TryParse(v, out var remote) && remote > AppConfig.Version)
        {
            Available = new UpdateInfo { Version = v, Notes = r.Str("notes") ?? "", Size = r.Num("size") };
            Found?.Invoke(Available);
            return Available;
        }
        return null;
    }

    // ---------------- descărcare în fundal + repornire ----------------
    /// <summary>Installerul descărcat și verificat, gata de instalat (null dacă nu există).</summary>
    public static string ReadyPath { get; private set; }
    public static string ReadyVersion { get; private set; }
    public static bool Downloading { get; private set; }
    public static double DownloadProgress { get; private set; }
    public static event Action<double> ProgressChanged;
    public static event Action Ready;
    private static Task<string> _download;

    /// <summary>Descarcă versiunea nouă în fundal (o singură dată, chiar dacă e cerută din mai multe locuri). Întoarce mesajul de eroare sau null.</summary>
    public static Task<string> DownloadAsync() => _download is { IsCompleted: false } ? _download : (_download = DownloadCoreAsync());

    private static async Task<string> DownloadCoreAsync()
    {
        if (ReadyPath != null && File.Exists(ReadyPath)) return null;
        Downloading = true; DownloadProgress = 0; ProgressChanged?.Invoke(0);
        try
        {
            var r = await ApiClient.PostAsync("/api/app/download", new { refreshToken = AccountService.RefreshToken });
            if (!r.Ok) return r.Message;
            string url = r.Str("url"), sha = r.Str("sha256"), ver = r.Str("version");
            string path = Path.Combine(Path.GetTempPath(), $"CONSTA-Optimise-Setup-{ver}.exe");

            using (var res = await ApiClient.Http.GetAsync(url, System.Net.Http.HttpCompletionOption.ResponseHeadersRead))
            {
                if (!res.IsSuccessStatusCode) return Loc.T("upd.downloadfail");
                long total = res.Content.Headers.ContentLength ?? r.Num("size");
                await using var src = await res.Content.ReadAsStreamAsync();
                await using var dst = File.Create(path);
                var buf = new byte[81920]; long done = 0; int n; double lastPct = -1;
                while ((n = await src.ReadAsync(buf)) > 0)
                {
                    await dst.WriteAsync(buf.AsMemory(0, n));
                    done += n;
                    if (total > 0)
                    {
                        DownloadProgress = done * 100.0 / total;
                        if (DownloadProgress - lastPct >= 1) { lastPct = DownloadProgress; ProgressChanged?.Invoke(DownloadProgress); }
                    }
                }
            }

            await using (var fs = File.OpenRead(path))
            {
                string hash = Convert.ToHexString(await SHA256.HashDataAsync(fs)).ToLowerInvariant();
                if (!string.IsNullOrEmpty(sha) && sha != "x" && hash != sha.ToLowerInvariant()) { try { File.Delete(path); } catch { } return Loc.T("upd.corrupt"); }
            }
            ReadyPath = path; ReadyVersion = ver;
            Ready?.Invoke();
            return null;
        }
        catch (Exception ex) { return Loc.T("upd.downloadfail") + " " + ex.Message; }
        finally { Downloading = false; }
    }

    /// <summary>Instalează complet invizibil (fără fereastra installerului) și repornește aplicația.</summary>
    public static void InstallAndRestart()
    {
        if (ReadyPath == null || !File.Exists(ReadyPath)) return;
        Process.Start(new ProcessStartInfo(ReadyPath, "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /CLOSEAPPLICATIONS") { UseShellExecute = true });
        ((App)System.Windows.Application.Current).ExitApp();
    }

    /// <summary>Compatibilitate: descarcă și repornește imediat.</summary>
    public static async Task<string> DownloadAndInstallAsync(IProgress<double> progress)
    {
        void P(double v) => progress?.Report(v);
        ProgressChanged += P;
        try
        {
            string err = await DownloadAsync();
            if (err != null) return err;
            InstallAndRestart();
            return null;
        }
        finally { ProgressChanged -= P; }
    }
}
