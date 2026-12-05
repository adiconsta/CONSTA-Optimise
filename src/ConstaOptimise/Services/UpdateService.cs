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
        string v = r.Ok ? r.Str("version") : null;
        if (v != null && System.Version.TryParse(v, out var remote) && remote > AppConfig.Version)
        {
            Available = new UpdateInfo { Version = v, Notes = r.Str("notes") ?? "", Size = r.Num("size") };
            Found?.Invoke(Available);
            return Available;
        }
        return null;
    }

    public static async Task<string> DownloadAndInstallAsync(IProgress<double> progress)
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
            var buf = new byte[81920]; long done = 0; int n;
            while ((n = await src.ReadAsync(buf)) > 0)
            {
                await dst.WriteAsync(buf.AsMemory(0, n));
                done += n;
                if (total > 0) progress?.Report(done * 100.0 / total);
            }
        }

        await using (var fs = File.OpenRead(path))
        {
            string hash = Convert.ToHexString(await SHA256.HashDataAsync(fs)).ToLowerInvariant();
            if (!string.IsNullOrEmpty(sha) && sha != "x" && hash != sha.ToLowerInvariant()) return Loc.T("upd.corrupt");
        }

        Process.Start(new ProcessStartInfo(path, "/SILENT /SUPPRESSMSGBOXES /NORESTART /CLOSEAPPLICATIONS") { UseShellExecute = true });
        ((App)System.Windows.Application.Current).ExitApp();
        return null;
    }
}
