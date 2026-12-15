using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace ConstaOptimise.ClothStudio;

/// <summary>
/// Serverul FiveM de test, doar pe PC-ul tău (gratis: maxim 10 locuri, deci hainele custom merg fără abonament).
/// - Instalare: serverul oficial (FXServer, ultima versiune recomandată), resursele de bază cfx-server-data, vMenu
///   și resursa noastră „cstudio” (proba live), cu server.cfg gata scris.
/// - Proba live: un mic server HTTP pe 127.0.0.1:30125 dă jocului textura desenată acum; resursa „cstudio” o pune peste
///   textura originală (AddReplaceTexture cu o pagină DUI), fără export și fără restart.
/// - Pachetul final: aceleași .ytd ca la export, puse în resources/[cstudio] și pornite prin rcon.
/// </summary>
public static class TestServer
{
    public const int GamePort = 30120;
    public const int PreviewPort = 30125;
    /// <summary>Versiunea de conținut GTA cerută de server (Kortz Center Heist, 2026): hainele din DLC-urile noi.</summary>
    public const string GameBuild = "3889";

    public static string Root => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "CONSTA-ServerTest");
    private static string ServerDir => Path.Combine(Root, "server");
    private static string DataDir => Path.Combine(Root, "server-data");
    private static string Resources => Path.Combine(DataDir, "resources");
    private static string Exe => Path.Combine(ServerDir, "FXServer.exe");
    private static string Cfg => Path.Combine(DataDir, "server.cfg");
    private static string PacksCfg => Path.Combine(DataDir, "cstudio.cfg");
    public static string PacksDir => Path.Combine(Resources, "[cstudio]");

    public static bool Busy { get; private set; }
    public static string VMenuError { get; private set; } = "";
    public static string Progress { get; private set; } = "";
    public static string LastError { get; private set; } = "";
    private static Process _proc;

    private static readonly HttpClient Http = CreateHttp();
    private static HttpClient CreateHttp()
    {
        var h = new HttpClient(new HttpClientHandler { AutomaticDecompression = DecompressionMethods.All }) { Timeout = TimeSpan.FromMinutes(15) };
        h.DefaultRequestHeaders.UserAgent.ParseAdd("CONSTA-Optimise-ClothStudio/1.0");
        return h;
    }

    private static void Log(string m) => GtaWardrobe.Log("server test: " + m);
    private static void Step(string m) { Progress = m; Log(m); }

    // ---------------- stare ----------------

    public static object Status() => new
    {
        installed = File.Exists(Exe) && File.Exists(Cfg),
        hasKey = HasKey(),
        running = IsRunning(),
        busy = Busy,
        progress = Progress,
        error = LastError,
        folder = Root,
        build = GameBuild,
        vmenu = HasVMenu(),
        vmenuError = VMenuError,
        live = Preview.Active,
        report = Preview.Report,
        newMods = Preview.NewMods,
        look = Preview.Look,
        liveSize = Preview.Size,
        liveSeen = Preview.SeenRecently,
        packs = ReadPacks(),
    };

    private static bool HasVMenu() =>
        File.Exists(Path.Combine(VMenuDir, "fxmanifest.lua")) || File.Exists(Path.Combine(VMenuDir, "__resource.lua"));

    /// <summary>vMenu Enhanced (și varianta lui Legacy) pornește doar dacă folderul se numește exact „vMenu.Enhanced”.</summary>
    private const string VMenuName = "vMenu.Enhanced";
    private static string VMenuDir => Path.Combine(Resources, VMenuName);

    /// <summary>Instalările mai vechi l-au pus în „vMenu”: îl mutăm (doar cu serverul oprit).</summary>
    private static void MigrateVMenu()
    {
        try
        {
            var old = Path.Combine(Resources, "vMenu");
            if (Directory.Exists(old) && !Directory.Exists(VMenuDir) && !IsRunning()) { Directory.Move(old, VMenuDir); Log("vMenu mutat în " + VMenuName); }
        }
        catch (Exception ex) { Log("vMenu (mutare): " + ex.Message); }
    }

    private static bool HasKey()
    {
        if (!File.Exists(Cfg)) return false;
        var m = Regex.Match(File.ReadAllText(Cfg), "^\\s*sv_licenseKey\\s+\"?([^\"\\s]+)", RegexOptions.Multiline);
        return m.Success && m.Groups[1].Value.Length > 8 && !m.Groups[1].Value.Contains("CHEIA");
    }

    public static bool IsRunning()
    {
        try { if (_proc != null && !_proc.HasExited) return true; } catch { }
        foreach (var p in Process.GetProcessesByName("FXServer"))
        {
            try
            {
                if (p.MainModule?.FileName?.StartsWith(ServerDir, StringComparison.OrdinalIgnoreCase) == true) { _proc = p; return true; }
            }
            catch { }
        }
        return false;
    }

    // ---------------- instalare ----------------

    /// <summary>Pornește instalarea în fundal (editorul întreabă de progres prin Status).</summary>
    public static void BeginInstall(string key)
    {
        if (Busy) return;
        Busy = true; LastError = ""; Progress = "Pornesc…";
        _ = Task.Run(async () =>
        {
            try { await InstallAsync(key); }
            catch (Exception ex) { LastError = ex.Message; Progress = ""; Log("eroare: " + ex); }
            finally { Busy = false; }
        });
    }

    private static async Task InstallAsync(string key)
    {
        Directory.CreateDirectory(Root);
        var tmp = Path.Combine(Root, "_descarcari");
        Directory.CreateDirectory(tmp);

        // 1. serverul FiveM (FXServer)
        if (!File.Exists(Exe))
        {
            Step("Caut ultima versiune recomandată a serverului FiveM…");
            var url = await RecommendedArtifactAsync();
            Log("artifact: " + url);
            var archive = Path.Combine(tmp, "server.7z");
            await DownloadAsync(url, archive, "Descarc serverul FiveM");
            Step("Dezarhivez serverul…");
            await Extract7zAsync(archive, ServerDir, tmp);
            if (!File.Exists(Exe)) throw new IOException("Arhiva serverului nu conține FXServer.exe. Încearcă din nou peste câteva minute.");
        }

        // 2. resursele de bază (spawn, chat, hartă)
        if (!Directory.Exists(Path.Combine(Resources, "[gameplay]")) && !File.Exists(Path.Combine(Resources, "[system]", "spawnmanager", "fxmanifest.lua")) && !File.Exists(Path.Combine(Resources, "[managers]", "spawnmanager", "fxmanifest.lua")))
        {
            var zip = Path.Combine(tmp, "cfx-server-data.zip");
            await DownloadAsync("https://github.com/citizenfx/cfx-server-data/archive/refs/heads/master.zip", zip, "Descarc resursele de bază (spawn, chat, hartă)");
            Step("Pun resursele de bază…");
            Directory.CreateDirectory(Resources);
            var full = Path.GetFullPath(Resources) + Path.DirectorySeparatorChar;
            using var z = ZipFile.OpenRead(zip);
            foreach (var e in z.Entries)
            {
                var i = e.FullName.IndexOf("/resources/", StringComparison.Ordinal);
                if (i < 0) continue;
                var rel = e.FullName[(i + "/resources/".Length)..];
                if (rel.Length == 0) continue;
                var target = Path.GetFullPath(Path.Combine(Resources, rel));
                if (!target.StartsWith(full, StringComparison.OrdinalIgnoreCase)) continue;
                if (e.FullName.EndsWith('/')) { Directory.CreateDirectory(target); continue; }
                Directory.CreateDirectory(Path.GetDirectoryName(target)!);
                e.ExtractToFile(target, true);
            }
        }

        // 3. vMenu: meniul cu haine, noclip, vreme (opțional: dacă nu merge, serverul pornește fără el)
        try { await InstallVMenuAsync(tmp); VMenuError = ""; }
        catch (Exception ex) { VMenuError = ex.Message; Log("vMenu nu s-a instalat: " + ex); }

        // 4. resursa noastră + server.cfg
        Step("Scriu configurația…");
        WriteOurResource();
        WriteConfig(key);
        Directory.CreateDirectory(PacksDir);
        if (!File.Exists(PacksCfg)) File.WriteAllText(PacksCfg, "# pachetele trimise din Cloth Studio\r\n", new UTF8Encoding(false));
        try { Directory.Delete(tmp, true); } catch { }
        Step("Gata");
    }

    private const string ArtifactsPage = "https://runtime.fivem.net/artifacts/fivem/build_server_windows/master/";

    /// <summary>Linkul către server.7z „LATEST RECOMMENDED” (din API-ul de versiuni sau din pagina cu build-uri).</summary>
    private static async Task<string> RecommendedArtifactAsync()
    {
        try
        {
            var json = await Http.GetStringAsync("https://changelogs-live.fivem.net/api/changelog/versions/win32/server");
            using var d = JsonDocument.Parse(json);
            if (d.RootElement.TryGetProperty("recommended_download", out var u) && u.GetString() is string s && s.StartsWith("http")) return s;
        }
        catch (Exception ex) { Log("API versiuni: " + ex.Message); }
        var html = await Http.GetStringAsync(ArtifactsPage);
        var links = Regex.Matches(html, "href=\"([^\"]*server\\.7z)\"", RegexOptions.IgnoreCase);
        if (links.Count == 0) throw new IOException("Nu găsesc serverul pe pagina FiveM.");
        var rec = html.IndexOf("RECOMMENDED", StringComparison.OrdinalIgnoreCase);
        var pick = links[0];
        if (rec > 0) foreach (Match l in links) if (l.Index < rec) pick = l;
        return new Uri(new Uri(ArtifactsPage), pick.Groups[1].Value).ToString();
    }

    private static async Task DownloadAsync(string url, string file, string what)
    {
        Step(what + "…");
        using var r = await Http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead);
        r.EnsureSuccessStatusCode();
        var total = r.Content.Headers.ContentLength ?? 0;
        await using var src = await r.Content.ReadAsStreamAsync();
        await using var dst = File.Create(file);
        var buf = new byte[1 << 16];
        long done = 0; int n; var last = DateTime.MinValue;
        while ((n = await src.ReadAsync(buf)) > 0)
        {
            await dst.WriteAsync(buf.AsMemory(0, n));
            done += n;
            if ((DateTime.Now - last).TotalMilliseconds > 300)
            {
                last = DateTime.Now;
                Progress = total > 0 ? $"{what}… {done * 100 / total}% ({done / 1048576} / {total / 1048576} MB)" : $"{what}… {done / 1048576} MB";
            }
        }
    }

    /// <summary>server.7z: cu 7zr.exe (dezarhivatorul oficial 7-Zip, de pe 7-zip.org); dacă nu merge, cu tar-ul din Windows.</summary>
    private static async Task Extract7zAsync(string archive, string dest, string tmp)
    {
        Directory.CreateDirectory(dest);
        var sevenZr = Path.Combine(tmp, "7zr.exe");
        bool ok = false;
        try
        {
            if (!File.Exists(sevenZr)) await DownloadAsync("https://www.7-zip.org/a/7zr.exe", sevenZr, "Descarc dezarhivatorul 7-Zip");
            Step("Dezarhivez serverul…");
            ok = await RunAsync(sevenZr, $"x \"{archive}\" -o\"{dest}\" -y") && File.Exists(Exe);
        }
        catch (Exception ex) { Log("7zr: " + ex.Message); }
        if (!ok) await RunAsync("tar.exe", $"-xf \"{archive}\" -C \"{dest}\"");
    }

    private static async Task<bool> RunAsync(string exe, string args)
    {
        var psi = new ProcessStartInfo(exe, args) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true };
        using var p = Process.Start(psi)!;
        var outTask = p.StandardOutput.ReadToEndAsync();
        var errTask = p.StandardError.ReadToEndAsync();
        await p.WaitForExitAsync();
        var err = await errTask; await outTask;
        if (p.ExitCode != 0) Log($"{Path.GetFileName(exe)} a ieșit cu {p.ExitCode}: {err.Trim()}");
        return p.ExitCode == 0;
    }

    private static async Task InstallVMenuAsync(string tmp)
    {
        MigrateVMenu();
        var dir = VMenuDir;
        if (File.Exists(Path.Combine(dir, "fxmanifest.lua")) || File.Exists(Path.Combine(dir, "__resource.lua"))) return;
        Step("Caut vMenu…");
        var rel = await Http.GetStringAsync("https://api.github.com/repos/TomGrobbe/vMenu/releases/latest");
        // versiunea are mai multe arhive: vMenu pentru FiveM Enhanced, vMenu pentru FiveM Legacy (a noastră, GTA Legacy)
        // și configurări pentru txAdmin; o alegem pe cea Legacy
        var assets = new List<(string name, string url)>();
        using (var d = JsonDocument.Parse(rel))
            foreach (var a in d.RootElement.GetProperty("assets").EnumerateArray())
                assets.Add((a.GetProperty("name").GetString() ?? "", a.GetProperty("browser_download_url").GetString() ?? ""));
        bool IsMenuZip(string n) => n.EndsWith(".zip", StringComparison.OrdinalIgnoreCase) && n.StartsWith("vmenu", StringComparison.OrdinalIgnoreCase) && !n.Contains("txadmin", StringComparison.OrdinalIgnoreCase);
        var pick = assets.FirstOrDefault(x => IsMenuZip(x.name) && x.name.Contains("legacy", StringComparison.OrdinalIgnoreCase));
        if (pick.url == null) pick = assets.FirstOrDefault(x => IsMenuZip(x.name) && !x.name.Contains("enhanced", StringComparison.OrdinalIgnoreCase));
        if (pick.url == null) pick = assets.FirstOrDefault(x => IsMenuZip(x.name));
        var url = pick.url;
        if (string.IsNullOrEmpty(url)) throw new IOException("ultima versiune vMenu nu are arhiva pentru FiveM (" + string.Join(", ", assets.Select(x => x.name)) + ")");
        Log("vMenu: " + pick.name);
        var zip = Path.Combine(tmp, "vmenu.zip");
        await DownloadAsync(url, zip, "Descarc vMenu (meniu de haine, noclip, vreme)");
        var x = Path.Combine(tmp, "vmenu");
        if (Directory.Exists(x)) Directory.Delete(x, true);
        ZipFile.ExtractToDirectory(zip, x);
        // vMenu folosește încă manifestul vechi (__resource.lua) în unele versiuni
        var manifest = Directory.EnumerateFiles(x, "fxmanifest.lua", SearchOption.AllDirectories)
            .Concat(Directory.EnumerateFiles(x, "__resource.lua", SearchOption.AllDirectories))
            .OrderBy(f => f.Length).FirstOrDefault();
        if (manifest == null)
        {
            var list = string.Join(", ", Directory.EnumerateFileSystemEntries(x, "*", SearchOption.AllDirectories).Take(25).Select(f => Path.GetRelativePath(x, f)));
            throw new IOException("arhiva vMenu nu are manifest (conține: " + list + ")");
        }
        CopyDir(Path.GetDirectoryName(manifest)!, dir);
    }

    private static void CopyDir(string from, string to)
    {
        foreach (var f in Directory.EnumerateFiles(from, "*", SearchOption.AllDirectories))
        {
            var t = Path.Combine(to, Path.GetRelativePath(from, f));
            Directory.CreateDirectory(Path.GetDirectoryName(t)!);
            File.Copy(f, t, true);
        }
    }

    // ---------------- configurația ----------------

    private static string RconPassword()
    {
        if (File.Exists(Cfg))
        {
            var m = Regex.Match(File.ReadAllText(Cfg), "^\\s*rcon_password\\s+\"([^\"]+)\"", RegexOptions.Multiline);
            if (m.Success) return m.Groups[1].Value;
        }
        return Convert.ToHexString(RandomNumberGenerator.GetBytes(12)).ToLowerInvariant();
    }

    private static void WriteConfig(string key)
    {
        var old = File.Exists(Cfg) ? File.ReadAllText(Cfg) : "";
        if (string.IsNullOrWhiteSpace(key))
        {
            var m = Regex.Match(old, "^\\s*sv_licenseKey\\s+\"?([^\"\\s]+)", RegexOptions.Multiline);
            key = m.Success ? m.Groups[1].Value : "";
        }
        key = (key ?? "").Trim().Trim('"');
        if (key.Length == 0) key = "PUNE_CHEIA_AICI";
        var rcon = RconPassword();
        bool vmenu = HasVMenu();
        var map = Directory.Exists(Resources) && Directory.EnumerateDirectories(Resources, "fivem-map-skater", SearchOption.AllDirectories).Any() ? "fivem-map-skater" : "";
        var sb = new StringBuilder();
        sb.AppendLine("# Serverul de test CONSTA Cloth Studio: doar pe PC-ul tău, nu apare în lista de servere.");
        sb.AppendLine("# Scris de CONSTA Optimise. Schimbările făcute aici se păstrează, mai puțin cheia (o pui din aplicație).");
        sb.AppendLine();
        sb.AppendLine($"endpoint_add_tcp \"127.0.0.1:{GamePort}\"");
        sb.AppendLine($"endpoint_add_udp \"127.0.0.1:{GamePort}\"");
        sb.AppendLine();
        sb.AppendLine("sv_hostname \"CONSTA Cloth Studio - test\"");
        sb.AppendLine("# maxim 10 locuri: hainele custom merg gratis (peste 10 trebuie abonamentul Element Club Argentum)");
        sb.AppendLine("sv_maxclients 4");
        sb.AppendLine($"sv_enforceGameBuild {GameBuild}");
        sb.AppendLine("sv_master1 \"\"");
        sb.AppendLine("sv_scriptHookAllowed 0");
        sb.AppendLine("set steam_webApiKey \"none\"");
        sb.AppendLine($"rcon_password \"{rcon}\"");
        sb.AppendLine($"sv_licenseKey \"{key}\"");
        sb.AppendLine();
        sb.AppendLine("ensure mapmanager");
        sb.AppendLine("ensure chat");
        sb.AppendLine("ensure spawnmanager");
        sb.AppendLine("ensure basic-gamemode");
        if (map.Length > 0) sb.AppendLine($"ensure {map}");
        sb.AppendLine();
        if (vmenu)
        {
            sb.AppendLine("# vMenu: M deschide meniul; pe serverul de test ai acces la tot");
            if (File.Exists(Path.Combine(VMenuDir, "config", "permissions.cfg"))) sb.AppendLine($"exec @{VMenuName}/config/permissions.cfg");
            if (File.Exists(Path.Combine(VMenuDir, "config", "configuration.cfg"))) sb.AppendLine($"exec @{VMenuName}/config/configuration.cfg");
            sb.AppendLine($"add_filesystem_permission {VMenuName} write {VMenuName}");
            sb.AppendLine("setr vmenu_use_permissions false");
            // ora și vremea le alegi tu (F5 → Studio sau vMenu); fără sincronizare de la server, nu mai pâlpâie
            sb.AppendLine("setr vmenu_enable_time_sync false");
            sb.AppendLine("setr vmenu_enable_weather_sync false");
            sb.AppendLine($"ensure {VMenuName}");
            sb.AppendLine();
        }
        sb.AppendLine("# proba live din Cloth Studio");
        sb.AppendLine($"set cstudio_url \"http://127.0.0.1:{PreviewPort}\"");
        sb.AppendLine("ensure cstudio");
        sb.AppendLine();
        sb.AppendLine("# pachetele trimise din Cloth Studio");
        sb.AppendLine("exec cstudio.cfg");
        Directory.CreateDirectory(DataDir);
        File.WriteAllText(Cfg, sb.ToString(), new UTF8Encoding(false));
    }

    /// <summary>Pune (sau schimbă) cheia de server în server.cfg.</summary>
    public static void SetKey(string key)
    {
        if (!File.Exists(Cfg)) throw new InvalidOperationException("Instalează întâi serverul de test.");
        key = (key ?? "").Trim().Trim('"');
        if (key.Length < 8) throw new ArgumentException("Cheia pare prea scurtă: copiaz-o întreagă din portal.cfx.re.");
        var s = File.ReadAllText(Cfg);
        s = Regex.IsMatch(s, "^\\s*sv_licenseKey\\s", RegexOptions.Multiline)
            ? Regex.Replace(s, "^\\s*sv_licenseKey\\s+.*$", $"sv_licenseKey \"{key}\"", RegexOptions.Multiline)
            : s + $"\r\nsv_licenseKey \"{key}\"\r\n";
        File.WriteAllText(Cfg, s, new UTF8Encoding(false));
    }

    /// <summary>Fișierele resursei „cstudio” (Lua, ecranul de încărcare, meniul din joc), livrate cu editorul.</summary>
    private static string ResourceSource => Path.Combine(ClothStudioHost.WebRoot, "fivem", "cstudio");
    private static string ResourceDir => Path.Combine(Resources, "cstudio");

    /// <summary>
    /// Resursa de probă la zi cu aplicația: dacă s-a schimbat (update nou) și serverul merge, o repornim prin rcon,
    /// ca să nu fie nevoie de restartul serverului.
    /// </summary>
    public static void RefreshResource()
    {
        try
        {
            if (!Directory.Exists(Resources) || !Directory.Exists(ResourceSource)) return;
            if (SameResource()) return;
            WriteOurResource();
            if (IsRunning()) { Rcon("refresh"); Thread.Sleep(300); Rcon("ensure cstudio"); }
            Log("resursa cstudio actualizată");
        }
        catch (Exception ex) { Log("resursa cstudio: " + ex.Message); }
    }

    private static bool SameResource()
    {
        foreach (var f in Directory.EnumerateFiles(ResourceSource, "*", SearchOption.AllDirectories))
        {
            var t = Path.Combine(ResourceDir, Path.GetRelativePath(ResourceSource, f));
            if (!File.Exists(t) || !File.ReadAllBytes(t).AsSpan().SequenceEqual(File.ReadAllBytes(f))) return false;
        }
        return true;
    }

    private static void WriteOurResource()
    {
        if (!Directory.Exists(ResourceSource)) throw new IOException("Lipsesc fișierele resursei de probă din aplicație: reinstalează update-ul.");
        Directory.CreateDirectory(ResourceDir);
        CopyDir(ResourceSource, ResourceDir);
    }

    // ---------------- pornire / oprire ----------------

    public static void Start()
    {
        if (!File.Exists(Exe)) throw new InvalidOperationException("Serverul de test nu e instalat.");
        if (!HasKey()) throw new InvalidOperationException("Pune întâi cheia de server (de pe portal.cfx.re).");
        if (IsRunning()) return;
        MigrateVMenu();
        if (HasVMenu()) WriteConfig(null); // config la zi (numele vMenu.Enhanced)
        WriteOurResource();   // resursa de probă, mereu la zi cu aplicația
        try { var n = Preview.SyncMods(live: false); if (n > 0) Log($"{n} mod-uri importate puse pe server la pornire"); } catch (Exception ex) { Log("mod-uri: " + ex.Message); }
        CleanConfig();
        DisableQuickEdit();
        Preview.EnsureListening();
        var psi = new ProcessStartInfo(Exe, "+exec server.cfg") { WorkingDirectory = DataDir, UseShellExecute = true, WindowStyle = ProcessWindowStyle.Minimized };
        _proc = Process.Start(psi);
        Log("pornit");
    }

    public static async Task StopAsync()
    {
        if (!IsRunning()) return;
        Rcon("quit Oprit din Cloth Studio");
        for (int i = 0; i < 30 && IsRunning(); i++) await Task.Delay(200);
        try { if (_proc != null && !_proc.HasExited) _proc.Kill(true); } catch { }
        _proc = null;
        Log("oprit");
    }

    /// <summary>Scoate din server.cfg liniile pe care serverul nu le mai cunoaște (din instalările mai vechi).</summary>
    private static void CleanConfig()
    {
        try
        {
            var lines = File.ReadAllLines(Cfg).ToList();
            var n = lines.RemoveAll(l => Regex.IsMatch(l.Trim(), "^(sv_endpointprivacy\\b|ensure\\s+(sessionmanager|hardcap)\\s*$)", RegexOptions.IgnoreCase));
            if (n > 0) File.WriteAllLines(Cfg, lines, new UTF8Encoding(false));
        }
        catch (Exception ex) { Log("server.cfg: " + ex.Message); }
    }

    /// <summary>
    /// Fără „Quick Edit” în consola serverului: un click în fereastră o trece în „Select” și Windows oprește serverul
    /// până apeși Esc. Setarea e doar pentru FXServer.exe din folderul nostru (cheia din HKCU\Console).
    /// </summary>
    private static void DisableQuickEdit()
    {
        try
        {
            using var k = Microsoft.Win32.Registry.CurrentUser.CreateSubKey(@"Console\" + Exe.Replace('\\', '_'));
            k?.SetValue("QuickEdit", 0, Microsoft.Win32.RegistryValueKind.DWord);
        }
        catch (Exception ex) { Log("quick edit: " + ex.Message); }
    }

    /// <summary>vMenu din nou (dacă la instalare n-a mers): îl descarcă, rescrie server.cfg și îl pornește dacă serverul merge.</summary>
    public static void BeginVMenu()
    {
        if (Busy) return;
        Busy = true; VMenuError = ""; Progress = "Caut vMenu…";
        _ = Task.Run(async () =>
        {
            var tmp = Path.Combine(Root, "_descarcari");
            try
            {
                Directory.CreateDirectory(tmp);
                await InstallVMenuAsync(tmp);
                WriteConfig(null);
                if (IsRunning())
                {
                    if (File.Exists(Path.Combine(VMenuDir, "config", "permissions.cfg"))) { Rcon($"exec @{VMenuName}/config/permissions.cfg"); await Task.Delay(300); }
                    if (File.Exists(Path.Combine(VMenuDir, "config", "configuration.cfg"))) { Rcon($"exec @{VMenuName}/config/configuration.cfg"); await Task.Delay(300); }
                    Rcon($"add_filesystem_permission {VMenuName} write {VMenuName}");
                    Rcon("setr vmenu_use_permissions false");
                    await Task.Delay(300);
                    Rcon("refresh");
                    await Task.Delay(500);
                    Rcon($"ensure {VMenuName}");
                }
                Progress = "Gata";
            }
            catch (Exception ex) { VMenuError = ex.Message; Progress = ""; Log("vMenu: " + ex); }
            finally { Busy = false; try { Directory.Delete(tmp, true); } catch { } }
        });
    }

    /// <summary>
    /// Deschide FiveM și intră direct pe serverul de test. CONSTA Optimise rulează ca administrator, iar FiveM refuză să
    /// pornească așa: linkul îl deschide explorer.exe (shell-ul utilizatorului, fără drepturi de administrator).
    /// </summary>
    public static void Connect()
    {
        var uri = $"fivem://connect/127.0.0.1:{GamePort}";
        try
        {
            var explorer = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe");
            Process.Start(new ProcessStartInfo(explorer, "\"" + uri + "\"") { UseShellExecute = false });
        }
        catch (Exception ex)
        {
            Log("connect prin explorer: " + ex.Message);
            Process.Start(new ProcessStartInfo(uri) { UseShellExecute = true });
        }
    }

    public static void OpenFolder()
    {
        Directory.CreateDirectory(Root);
        Process.Start(new ProcessStartInfo(Root) { UseShellExecute = true });
    }

    /// <summary>O comandă în consola serverului (rcon pe UDP, parola din server.cfg).</summary>
    public static bool Rcon(string command)
    {
        try
        {
            using var udp = new UdpClient();
            var payload = new byte[] { 0xFF, 0xFF, 0xFF, 0xFF }.Concat(Encoding.UTF8.GetBytes($"rcon {RconPassword()} {command}")).ToArray();
            udp.Send(payload, payload.Length, "127.0.0.1", GamePort);
            return true;
        }
        catch (Exception ex) { Log("rcon: " + ex.Message); return false; }
    }

    // ---------------- pachetele trimise ----------------

    private static List<string> ReadPacks()
    {
        if (!File.Exists(PacksCfg)) return new List<string>();
        return File.ReadAllLines(PacksCfg).Select(l => l.Trim()).Where(l => l.StartsWith("ensure ")).Select(l => l[7..].Trim()).ToList();
    }

    /// <summary>După ce pachetul e scris în resources/[cstudio]: îl trecem în cstudio.cfg și îl (re)pornim dacă serverul merge.</summary>
    /// <summary>Doar trece resursa în cstudio.cfg (pornește odată cu serverul).</summary>
    private static void RegisterPackQuiet(string name)
    {
        Directory.CreateDirectory(DataDir);
        var lines = File.Exists(PacksCfg) ? File.ReadAllLines(PacksCfg).ToList() : new List<string> { "# pachetele trimise din Cloth Studio" };
        if (lines.Any(l => l.Trim() == "ensure " + name)) return;
        lines.Add("ensure " + name);
        File.WriteAllLines(PacksCfg, lines, new UTF8Encoding(false));
    }

    public static bool RegisterPack(string name)
    {
        Directory.CreateDirectory(DataDir);
        var lines = File.Exists(PacksCfg) ? File.ReadAllLines(PacksCfg).ToList() : new List<string> { "# pachetele trimise din Cloth Studio" };
        if (!lines.Any(l => l.Trim() == "ensure " + name)) lines.Add("ensure " + name);
        File.WriteAllLines(PacksCfg, lines, new UTF8Encoding(false));
        if (!IsRunning()) return false;
        Rcon("refresh");
        Thread.Sleep(400);
        Rcon("ensure " + name);
        return true;
    }

    // ---------------- proba live ----------------

    /// <summary>
    /// Serverul HTTP local de unde jocul ia designul: /state (ce haine, ce texturi), /tex/&lt;cheie&gt;.png, /dui/&lt;cheie&gt;
    /// (pagina randată în joc). Ascultă doar pe 127.0.0.1.
    /// </summary>
    public static class Preview
    {
        private sealed class Piece
        {
            public string Key, Name, GarmentId, Variant;
            public GameTexture Target;
            public byte[] Png = Array.Empty<byte>();
            public int Version;
        }

        private static readonly object Gate = new();
        private static readonly Dictionary<string, Piece> Pieces = new();
        private static int _layout = 1;
        private static TcpListener _listener;
        private static DateTime _lastHit = DateTime.MinValue;
        public static bool Active { get; private set; }
        /// <summary>Cum arată pedul în joc: mafiot, scurt, chel sau simplu (pedul de bază).</summary>
        public static string Look { get; private set; } = "mafiot";
        /// <summary>
        /// Mărimea paginii cu designul în joc. Pagina (DUI) n-are mipmap-uri, deci la 2048 texturile foarte fine (blug, țesături)
        /// „sclipesc” de la distanță; la 1024 arată netede. Pachetul final are mipmap-uri și arată ca în studio.
        /// </summary>
        public static int Size { get; private set; } = 2048;
        public static void SetSize(int size)
        {
            lock (Gate) { Size = size <= 1024 ? 1024 : 2048; _layout++; }
        }

        public static void SetLook(string look)
        {
            look = look is "mafiot" or "scurt" or "chel" or "simplu" ? look : "mafiot";
            lock (Gate) { Look = look; _layout++; }
        }
        public static bool SeenRecently => (DateTime.UtcNow - _lastHit).TotalSeconds < 5;
        /// <summary>Ce a raportat jocul ultima dată (ce haine a pus, ce colecții are pedul).</summary>
        public static List<string> Report { get; private set; } = new();
        /// <summary>Mod-uri copiate acum pe server: ca să apară, jocul trebuie repornit (ieși și intră din nou).</summary>
        public static List<string> NewMods { get; private set; } = new();

        public static void EnsureListening()
        {
            if (_listener != null) return;
            try
            {
                var l = new TcpListener(IPAddress.Loopback, PreviewPort);
                l.Start();
                _listener = l;
                _ = Task.Run(() => AcceptLoop(l));
                Log($"proba live ascultă pe 127.0.0.1:{PreviewPort}");
            }
            catch (Exception ex) { Log("proba live nu poate asculta: " + ex.Message); throw new InvalidOperationException($"Portul {PreviewPort} e ocupat de alt program."); }
        }

        public static void Start() { EnsureListening(); Active = true; }

        /// <summary>Oprim proba: jocul scoate texturile (lista goală, aspect nou).</summary>
        public static void Stop()
        {
            lock (Gate) { Pieces.Clear(); _layout++; }
            Active = false;
        }

        /// <summary>
        /// Texturile noi din editor. `all` = lista completă (ce lipsește iese din joc); altfel doar se actualizează cele trimise.
        /// Întoarce câte haine au o textură găsită în joc.
        /// </summary>
        public static int Push(IEnumerable<(string garmentId, string variant, string name, byte[] png)> list, bool all)
        {
            Start();
            int ok = 0;
            lock (Gate)
            {
                var keys = new HashSet<string>();
                bool layoutChanged = false;
                foreach (var (gid, variant, name, png) in list)
                {
                    var key = KeyOf(gid, variant);
                    keys.Add(key);
                    if (!Pieces.TryGetValue(key, out var p))
                    {
                        GameTexture target = null;
                        try { target = GtaWardrobe.TextureTarget(gid, variant); } catch (Exception ex) { Log($"{gid}: {ex.Message}"); }
                        if (target == null) { Log($"proba live: nu găsesc textura pentru {gid} {variant}"); continue; }
                        p = new Piece { Key = key, Name = name, GarmentId = gid, Variant = variant, Target = target };
                        Pieces[key] = p;
                        layoutChanged = true;
                        try { EnsureModOnServer(gid); } catch (Exception ex) { Log("mod pe server: " + ex.Message); }
                    }
                    // design pus sau scos: jocul trebuie să afle (altfel doar reîncarcă imaginea)
                    if ((p.Png?.Length > 0) != (png?.Length > 0)) layoutChanged = true;
                    p.Png = png;
                    p.Name = name;
                    p.Version++;
                    ok++;
                }
                if (all)
                    foreach (var k in Pieces.Keys.Where(k => !keys.Contains(k)).ToList()) { Pieces.Remove(k); layoutChanged = true; }
                if (layoutChanged) _layout++;
            }
            return ok;
        }

        /// <summary>Resursele FiveM dintr-un mod importat (folderele cu fxmanifest.lua / __resource.lua).</summary>
        private static List<string> ModResources(string root)
        {
            if (root == null || !Directory.Exists(root)) return new();
            return Directory.EnumerateFiles(root, "fxmanifest.lua", SearchOption.AllDirectories)
                .Concat(Directory.EnumerateFiles(root, "__resource.lua", SearchOption.AllDirectories))
                .Select(f => Path.GetDirectoryName(f)!).Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(d => d.Length).ToList();
        }

        /// <summary>
        /// Numele resursei pe serverul de test. Mod-urile cumpărate cu escrow (.fxap) își păstrează numele (altfel nu pornesc);
        /// celelalte primesc „csmod_”, ca să nu se bată cu resursele serverului.
        /// </summary>
        private static string ModResourceName(string root, string res, int count)
        {
            if (File.Exists(Path.Combine(res, ".fxap"))) return Path.GetFileName(res.TrimEnd('\\', '/'));
            var basis = count <= 1 ? root : res;
            return "csmod_" + Regex.Replace(Path.GetFileName(basis.TrimEnd('\\', '/')).ToLowerInvariant(), "[^a-z0-9_]+", "_").Trim('_');
        }

        /// <summary>Copiază un mod importat pe server (dacă nu e deja). Întoarce numele resurselor noi.</summary>
        private static List<string> CopyModToServer(string root, bool live)
        {
            var added = new List<string>();
            var resList = ModResources(root);
            if (resList.Count == 0 && GtaWardrobe.IsReplacementFolder(root))
            {
                // mod pentru single player (fișiere de înlocuire): îi facem noi resursa, cu fișierele în stream/ ca în jocul de bază
                var rname = "csmod_" + Regex.Replace(Path.GetFileName(root.TrimEnd('\\', '/')).ToLowerInvariant(), "[^a-z0-9_]+", "_").Trim('_');
                var rdest = Path.Combine(PacksDir, rname);
                if (Directory.Exists(rdest)) { RegisterPackQuiet(rname); return added; }
                var stream = Path.Combine(rdest, "stream");
                Directory.CreateDirectory(stream);
                foreach (var f in Directory.EnumerateFiles(root, "*.*", SearchOption.AllDirectories))
                {
                    var ext = Path.GetExtension(f).ToLowerInvariant();
                    if (ext is not (".ydd" or ".ytd" or ".yld")) continue;
                    File.Copy(f, Path.Combine(stream, GtaWardrobe.ReplacementStreamName(f)), true);
                }
                File.WriteAllText(Path.Combine(rdest, "fxmanifest.lua"),
                    "fx_version 'cerulean'\r\ngame 'gta5'\r\n\r\nauthor 'CONSTA Cloth Studio'\r\ndescription 'Mod de înlocuire (single player) pus pe serverul de test: " + Path.GetFileName(root.TrimEnd('\\', '/')) + "'\r\n",
                    new UTF8Encoding(false));
                if (live) RegisterPack(rname); else RegisterPackQuiet(rname);
                added.Add(rname);
                Log($"mod de înlocuire pus pe server: {rname}");
                return added;
            }
            if (resList.Count == 0) { Log($"mod-ul {root} n-are fxmanifest.lua: nu-l pot pune pe server ca resursă"); return added; }
            foreach (var res in resList)
            {
                var name = ModResourceName(root, res, resList.Count);
                var dest = Path.Combine(PacksDir, name);
                if (Directory.Exists(dest))
                {
                    // mod-ul s-a schimbat (ex. pachet add-on refăcut): copiem doar fișierele diferite
                    int changedFiles = 0;
                    foreach (var f in Directory.EnumerateFiles(res, "*", SearchOption.AllDirectories))
                    {
                        var t = Path.Combine(dest, Path.GetRelativePath(res, f));
                        var fi = new FileInfo(f);
                        var ti = new FileInfo(t);
                        if (ti.Exists && ti.Length == fi.Length && ti.LastWriteTimeUtc >= fi.LastWriteTimeUtc) continue;
                        Directory.CreateDirectory(Path.GetDirectoryName(t)!);
                        File.Copy(f, t, true);
                        changedFiles++;
                    }
                    RegisterPackQuiet(name);
                    if (changedFiles > 0)
                    {
                        if (live && IsRunning()) { Rcon("refresh"); Thread.Sleep(300); Rcon("restart " + name); }
                        added.Add(name);
                        Log($"mod actualizat pe server: {name} ({changedFiles} fișiere)");
                    }
                    continue;
                }
                CopyDir(res, dest);
                if (live) RegisterPack(name); else RegisterPackQuiet(name);
                added.Add(name);
                Log($"mod copiat pe server: {name}" + (File.Exists(Path.Combine(res, ".fxap")) ? " (protejat: merge doar cu cheia contului care l-a cumpărat)" : ""));
            }
            return added;
        }

        /// <summary>
        /// Toate mod-urile importate în Cloth Studio, puse pe serverul de test deodată (la pornirea serverului
        /// și după fiecare import nou), ca să intri în joc o singură dată și să le ai pe toate.
        /// </summary>
        public static int SyncMods(bool live)
        {
            int n = 0;
            // resursele de înlocuire puse de versiunile vechi (pantalonii 20 etc.): acum mod-urile astea sunt add-on, le scoatem
            try
            {
                if (Directory.Exists(PacksDir))
                    foreach (var d in Directory.EnumerateDirectories(PacksDir))
                    {
                        var fx = Path.Combine(d, "fxmanifest.lua");
                        if (!File.Exists(fx) || !File.ReadAllText(fx).Contains("Mod de înlocuire (single player)")) continue;
                        var rn = Path.GetFileName(d);
                        if (IsRunning()) Rcon("stop " + rn);
                        Directory.Delete(d, true);
                        if (File.Exists(PacksCfg)) File.WriteAllLines(PacksCfg, File.ReadAllLines(PacksCfg).Where(l => l.Trim() != "ensure " + rn), new UTF8Encoding(false));
                        Log($"resursa veche de înlocuire scoasă: {rn}");
                    }
            }
            catch (Exception ex) { Log("curățare înlocuiri: " + ex.Message); }
            foreach (var root in GtaWardrobe.ImportFolders())
            {
                try
                {
                    var added = CopyModToServer(root, live);
                    n += added.Count;
                    if (live) lock (NewMods) foreach (var a in added) if (!NewMods.Contains(a)) NewMods.Add(a);
                }
                catch (Exception ex) { Log($"mod {root}: {ex.Message}"); }
            }
            return n;
        }

        /// <summary>Haina vine dintr-un mod importat: ne asigurăm că mod-ul e pe server (de obicei e deja, de la pornire).</summary>
        private static void EnsureModOnServer(string gid)
        {
            var root = GtaWardrobe.ImportRoot(gid);
            if (root == null || !Directory.Exists(root)) return;
            var added = CopyModToServer(root, true);
            lock (NewMods) foreach (var a in added) if (!NewMods.Contains(a)) NewMods.Add(a);
        }

        private static string KeyOf(string gid, string variant) =>
            Convert.ToHexString(SHA1.HashData(Encoding.UTF8.GetBytes(gid + "|" + variant)))[..12].ToLowerInvariant();

        private static readonly Dictionary<string, int> CompIds = new()
        {
            ["head"] = 0, ["berd"] = 1, ["hair"] = 2, ["uppr"] = 3, ["lowr"] = 4, ["hand"] = 5,
            ["feet"] = 6, ["teef"] = 7, ["accs"] = 8, ["task"] = 9, ["decl"] = 10, ["jbib"] = 11,
        };

        private static byte[] StateJson()
        {
            lock (Gate)
            {
                var pieces = Pieces.Values.Select(p => new
                {
                    key = p.Key,
                    name = p.Name,
                    gender = p.Target.Gender,
                    dlc = p.Target.Dlc,
                    folder = p.Target.Folder,
                    comp = CompIds.TryGetValue(p.Target.Component ?? "", out var c) ? c : -1,
                    drawable = p.Target.Drawable,
                    texture = Math.Max(0, (p.Variant ?? "a")[0] - 'a'),
                    targets = p.Target.Targets,
                    blend = p.Target.Blend,
                    // pagina din joc la 2048 pe latura mare (nu la mărimea texturii originale, care poate fi 512)
                    w = p.Target.Width >= p.Target.Height ? Size : Math.Max(256, Size * p.Target.Width / Math.Max(1, p.Target.Height)),
                    h = p.Target.Height >= p.Target.Width ? Size : Math.Max(256, Size * p.Target.Height / Math.Max(1, p.Target.Width)),
                    // fără design: haina se poartă cu textura ei originală (nu se înlocuiește nimic)
                    tex = p.Png != null && p.Png.Length > 0,
                    url = $"http://127.0.0.1:{PreviewPort}/dui/{p.Key}",
                    v = p.Version,
                }).ToList();
                return JsonSerializer.SerializeToUtf8Bytes(new { layout = _layout, look = Look, pieces });
            }
        }

        private static async Task AcceptLoop(TcpListener l)
        {
            while (true)
            {
                TcpClient c;
                try { c = await l.AcceptTcpClientAsync(); }
                catch { return; }
                _ = Task.Run(() => Serve(c));
            }
        }

        private static async Task Serve(TcpClient c)
        {
            using (c)
            {
                try
                {
                    c.ReceiveTimeout = 5000; c.SendTimeout = 10000;
                    var s = c.GetStream();
                    var buf = new byte[65536]; int len = 0, headEnd = -1;
                    while (len < buf.Length)
                    {
                        var n = await s.ReadAsync(buf.AsMemory(len));
                        if (n <= 0) break;
                        len += n;
                        if (headEnd < 0)
                        {
                            var txt = Encoding.ASCII.GetString(buf, 0, len);
                            var i = txt.IndexOf("\r\n\r\n", StringComparison.Ordinal);
                            if (i >= 0) headEnd = i + 4;
                        }
                        if (headEnd >= 0)
                        {
                            var hm = Regex.Match(Encoding.ASCII.GetString(buf, 0, headEnd), "Content-Length:\\s*(\\d+)", RegexOptions.IgnoreCase);
                            var want = hm.Success ? int.Parse(hm.Groups[1].Value) : 0;
                            if (len - headEnd >= want) break;
                        }
                    }
                    var head = Encoding.ASCII.GetString(buf, 0, Math.Max(0, headEnd < 0 ? len : headEnd));
                    var bodyIn = headEnd >= 0 ? Encoding.UTF8.GetString(buf, headEnd, len - headEnd) : "";
                    var first = head.Split("\r\n")[0].Split(' ');
                    var path = first.Length > 1 ? first[1] : "/";
                    var q = path.IndexOf('?');
                    if (q >= 0) path = path[..q];
                    _lastHit = DateTime.UtcNow;

                    int status = 200; string type = "application/json"; byte[] body;
                    if (path == "/state") body = StateJson();
                    else if (path == "/report")
                    {
                        try
                        {
                            using var d = JsonDocument.Parse(bodyIn);
                            var lines = d.RootElement.GetProperty("lines").EnumerateArray().Select(x => x.GetString() ?? "").ToList();
                            Report = lines;
                            Log("jocul raportează:\r\n  " + string.Join("\r\n  ", lines));
                        }
                        catch (Exception ex) { Log("raport: " + ex.Message); }
                        body = Encoding.UTF8.GetBytes("{}");
                    }
                    else if (path.StartsWith("/tex/") && path.EndsWith(".png"))
                    {
                        var key = path[5..^4];
                        lock (Gate) body = Pieces.TryGetValue(key, out var p) ? p.Png : null;
                        if (body == null || body.Length == 0) { status = 404; body = Array.Empty<byte>(); }
                        type = body.Length > 12 && body[0] == (byte)'R' && body[8] == (byte)'W' ? "image/webp" : "image/png";
                    }
                    else if (path.StartsWith("/dui/"))
                    {
                        var key = Regex.Replace(path[5..], "[^a-f0-9]", "");
                        body = Encoding.UTF8.GetBytes(DuiPage.Replace("__KEY__", key));
                        type = "text/html; charset=utf-8";
                    }
                    else { status = 404; body = Encoding.UTF8.GetBytes("nu există"); type = "text/plain"; }

                    var hdr = $"HTTP/1.1 {status} {(status == 200 ? "OK" : "Not Found")}\r\nContent-Type: {type}\r\nContent-Length: {body.Length}\r\nCache-Control: no-store\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n";
                    await s.WriteAsync(Encoding.ASCII.GetBytes(hdr));
                    await s.WriteAsync(body);
                    await s.FlushAsync();
                }
                catch { /* conexiune închisă de joc */ }
            }
        }

        /// <summary>Pagina randată de joc (DUI): imaginea hainei pe tot ecranul, schimbată când vine o versiune nouă.</summary>
        private const string DuiPage = """
<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent}
img{position:absolute;inset:0;width:100%;height:100%;display:block}
</style></head><body><img id="a"><img id="b" style="opacity:0"><script>
const KEY='__KEY__';let v=-1,front=document.getElementById('a'),back=document.getElementById('b');
async function tick(){
  try{
    const r=await fetch('/state',{cache:'no-store'});const s=await r.json();
    const p=s.pieces.find(x=>x.key===KEY);
    if(p&&p.v!==v){
      const nv=p.v;
      back.onload=()=>{back.style.opacity=1;front.style.opacity=0;[front,back]=[back,front];v=nv;};
      back.src='/tex/'+KEY+'.png?v='+nv;
    }
  }catch(e){}
  setTimeout(tick,350);
}
tick();
</script></body></html>
""";
    }
}
