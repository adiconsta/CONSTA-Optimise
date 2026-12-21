using System.Diagnostics;
using System.Security.Cryptography;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

public sealed class UpdateInfo
{
    public string Version { get; init; }
    public string Notes { get; init; }
    /// <summary>Versiune de pe canalul Cloth Studio (build-urile din ramura cloth-studio), nu de pe canalul public.</summary>
    public bool Admin { get; init; }
    /// <summary>Titlul update-ului, când nu e doar o versiune (ex. „Acces Cloth Studio”).</summary>
    public string Title { get; init; }
    /// <summary>Update mare = versiune x.y.0. Reparațiile mici (x.y.1, x.y.2) se instalează fără listă de noutăți.</summary>
    public bool IsMajor => IsMajorVersion(Version);
    public static bool IsMajorVersion(string v) => System.Version.TryParse(v, out var x) && x.Build <= 0;

    /// <summary>Noutățile grupate pe secțiuni: Noutăți, Îmbunătățiri, Reparații.</summary>
    public static string FormatNotes(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return Loc.T("upd.nonotes");
        var groups = new Dictionary<string, List<string>> { ["new"] = new(), ["imp"] = new(), ["fix"] = new() };
        foreach (var line in raw.Split('\n'))
        {
            var l = line.Trim().TrimStart('-', '•', '*').Trim();
            if (l.Length < 4) continue;
            var m = System.Text.RegularExpressions.Regex.Match(l, @"^\[([^\]]{2,14})\]\s*");
            string k = "imp";
            if (m.Success)
            {
                var tag = m.Groups[1].Value.ToLowerInvariant();
                k = tag is "nou" or "new" ? "new" : tag.StartsWith("fix") || tag.StartsWith("rem") ? "fix" : "imp";
                l = l[m.Length..];
            }
            if (l.StartsWith("Versiunea ", StringComparison.OrdinalIgnoreCase) && l.Contains(':')) continue; // rândul de versiune nu e o noutate
            groups[k].Add("•  " + l);
        }
        var parts = new List<string>();
        void Add(string key, string title) { if (groups[key].Count > 0) parts.Add(Loc.T(title) + "\n" + string.Join("\n", groups[key])); }
        Add("new", "upd.sec.new"); Add("imp", "upd.sec.imp"); Add("fix", "upd.sec.fix");
        return parts.Count > 0 ? string.Join("\n\n", parts) : Loc.T("upd.nonotes");
    }
    public long Size { get; init; }
    public string SizeText => Fmt.Bytes(Size);
}

/// <summary>Verifică pe server dacă a apărut o versiune nouă, o descarcă, verifică SHA-256 și o instalează silențios.</summary>
public static class UpdateService
{
    public static UpdateInfo Available { get; private set; }
    /// <summary>Ce a spus serverul ultima dată despre accesul la Cloth Studio (null = încă nu știm).</summary>
    public static bool ClothAccess { get; private set; }
    /// <summary>Serverul a răspuns măcar o dată despre accesul la Cloth Studio.</summary>
    public static bool ClothChecked { get; private set; }
    public static event Action ClothAccessChanged;
    /// <summary>Build-ul ăsta are Cloth Studio (vine de pe ramura cloth-studio).</summary>
#if CLOTH_GTA
    public static bool IsClothBuild => true;
#else
    public static bool IsClothBuild => false;
#endif
    public static event Action<UpdateInfo> Found;
    public static bool LastCheckFailed { get; private set; }

    public static async Task<UpdateInfo> CheckAsync()
    {
        var r = await ApiClient.GetAsync("/api/app/latest");
        LastCheckFailed = r.Offline;
        if (r.Ok) SeasonalTheme.SetServer(r.Str("theme"));
        string v = r.Ok ? r.Str("version") : null;
        System.Version.TryParse(v ?? "", out var remote);

        // canalul Cloth Studio: administratorii și cei cărora adminul le-a dat acces (serverul decide, pe cont)
        if (AccountService.RefreshToken != null)
        {
            var a = await ApiClient.PostAsync("/api/app/admin-latest", new { refreshToken = AccountService.RefreshToken });
            if (a.Ok)
            {
                ClothAccess = a.Body.TryGetProperty("cloth", out var c) ? c.ValueKind == System.Text.Json.JsonValueKind.True : AccountService.Current?.IsAdmin == true;
                ClothChecked = true;
                ClothAccessChanged?.Invoke();
            }
            string av = a.Ok ? a.Str("version") : null;
            // funcțiile de admin sunt legate de cont, nu de numărul versiunii:
            // cine are acces trece pe build-ul de admin (chiar dacă are număr mai mic) și nu mai primește versiunile publice
            bool adminVerOk = System.Version.TryParse(av ?? "", out var adminVer);
            if (adminVerOk && ((ClothAccess && !IsClothBuild && adminVer != AppConfig.Version) || adminVer > AppConfig.Version))
            {
                Available = new UpdateInfo { Version = av, Notes = a.Str("notes") ?? "", Size = a.Num("size"), Admin = true, Title = a.Str("title") };
                Found?.Invoke(Available);
                return Available;
            }
            if (a.Ok && ClothAccess && adminVerOk) return null; // pe canalul de admin: versiunile publice nu înlocuiesc build-ul cu funcțiile contului
            // accesul a fost scos: build-ul cu Cloth Studio se înlocuiește cu versiunea publică (chiar dacă are număr mai mic)
            if (a.Ok && !ClothAccess && IsClothBuild && remote != null && remote != AppConfig.Version)
            {
                Available = new UpdateInfo { Version = v, Notes = r.Str("notes") ?? "", Size = r.Num("size"), Title = Loc.T("upd.cloth.removed") };
                Found?.Invoke(Available);
                return Available;
            }
        }

        if (remote != null && remote > AppConfig.Version)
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
            var r = await ApiClient.PostAsync(Available?.Admin == true ? "/api/app/admin-download" : "/api/app/download", new { refreshToken = AccountService.RefreshToken });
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
