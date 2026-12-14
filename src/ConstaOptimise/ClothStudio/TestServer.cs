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
        vmenu = File.Exists(Path.Combine(Resources, "vMenu", "fxmanifest.lua")),
        vmenuError = VMenuError,
        live = Preview.Active,
        look = Preview.Look,
        liveSeen = Preview.SeenRecently,
        packs = ReadPacks(),
    };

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
        var dir = Path.Combine(Resources, "vMenu");
        if (File.Exists(Path.Combine(dir, "fxmanifest.lua"))) return;
        Step("Caut vMenu…");
        var rel = await Http.GetStringAsync("https://api.github.com/repos/TomGrobbe/vMenu/releases/latest");
        string url = null;
        using (var d = JsonDocument.Parse(rel))
            foreach (var a in d.RootElement.GetProperty("assets").EnumerateArray())
            {
                var n = a.GetProperty("name").GetString() ?? "";
                if (n.EndsWith(".zip", StringComparison.OrdinalIgnoreCase)) { url = a.GetProperty("browser_download_url").GetString(); break; }
            }
        if (url == null) throw new IOException("ultima versiune vMenu nu are arhivă .zip");
        var zip = Path.Combine(tmp, "vmenu.zip");
        await DownloadAsync(url, zip, "Descarc vMenu (meniu de haine, noclip, vreme)");
        var x = Path.Combine(tmp, "vmenu");
        if (Directory.Exists(x)) Directory.Delete(x, true);
        ZipFile.ExtractToDirectory(zip, x);
        var manifest = Directory.EnumerateFiles(x, "fxmanifest.lua", SearchOption.AllDirectories).OrderBy(f => f.Length).FirstOrDefault()
            ?? throw new IOException("arhiva vMenu nu are fxmanifest.lua");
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
        bool vmenu = File.Exists(Path.Combine(Resources, "vMenu", "fxmanifest.lua"));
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
            sb.AppendLine("exec @vMenu/config/permissions.cfg");
            sb.AppendLine("setr vmenu_use_permissions false");
            sb.AppendLine("ensure vMenu");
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

    /// <summary>
    /// Resursa de probă la zi cu aplicația: dacă s-a schimbat (update nou) și serverul merge, o repornim prin rcon,
    /// ca să nu fie nevoie de restartul serverului.
    /// </summary>
    public static void RefreshResource()
    {
        try
        {
            if (!Directory.Exists(Resources)) return;
            var client = Path.Combine(Resources, "cstudio", "client.lua");
            var server = Path.Combine(Resources, "cstudio", "server.lua");
            bool same = File.Exists(client) && File.ReadAllText(client) == ClientLua && File.Exists(server) && File.ReadAllText(server) == ServerLua;
            if (same) return;
            WriteOurResource();
            if (IsRunning()) { Rcon("refresh"); Thread.Sleep(300); Rcon("ensure cstudio"); }
            Log("resursa cstudio actualizată");
        }
        catch (Exception ex) { Log("resursa cstudio: " + ex.Message); }
    }

    private static void WriteOurResource()
    {
        var dir = Path.Combine(Resources, "cstudio");
        Directory.CreateDirectory(dir);
        var utf8 = new UTF8Encoding(false);
        File.WriteAllText(Path.Combine(dir, "fxmanifest.lua"), FxManifest, utf8);
        File.WriteAllText(Path.Combine(dir, "client.lua"), ClientLua, utf8);
        File.WriteAllText(Path.Combine(dir, "server.lua"), ServerLua, utf8);
    }

    // ---------------- pornire / oprire ----------------

    public static void Start()
    {
        if (!File.Exists(Exe)) throw new InvalidOperationException("Serverul de test nu e instalat.");
        if (!HasKey()) throw new InvalidOperationException("Pune întâi cheia de server (de pe portal.cfx.re).");
        if (IsRunning()) return;
        WriteOurResource();   // resursa de probă, mereu la zi cu aplicația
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
                    Rcon("exec @vMenu/config/permissions.cfg");
                    await Task.Delay(300);
                    Rcon("setr vmenu_use_permissions false");
                    await Task.Delay(300);
                    Rcon("refresh");
                    await Task.Delay(500);
                    Rcon("ensure vMenu");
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

        public static void SetLook(string look)
        {
            look = look is "mafiot" or "scurt" or "chel" or "simplu" ? look : "mafiot";
            lock (Gate) { Look = look; _layout++; }
        }
        public static bool SeenRecently => (DateTime.UtcNow - _lastHit).TotalSeconds < 5;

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
                    }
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
                    txd = p.Target.Txd,
                    txn = p.Target.Txn,
                    w = Math.Clamp(p.Target.Width, 256, 2048),
                    h = Math.Clamp(p.Target.Height, 256, 2048),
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
                    var buf = new byte[8192]; int len = 0;
                    while (len < buf.Length)
                    {
                        var n = await s.ReadAsync(buf.AsMemory(len));
                        if (n <= 0) break;
                        len += n;
                        if (Encoding.ASCII.GetString(buf, 0, len).Contains("\r\n\r\n")) break;
                    }
                    var head = Encoding.ASCII.GetString(buf, 0, len);
                    var first = head.Split("\r\n")[0].Split(' ');
                    var path = first.Length > 1 ? first[1] : "/";
                    var q = path.IndexOf('?');
                    if (q >= 0) path = path[..q];
                    _lastHit = DateTime.UtcNow;

                    int status = 200; string type = "application/json"; byte[] body;
                    if (path == "/state") body = StateJson();
                    else if (path.StartsWith("/tex/") && path.EndsWith(".png"))
                    {
                        var key = path[5..^4];
                        lock (Gate) body = Pieces.TryGetValue(key, out var p) ? p.Png : null;
                        if (body == null || body.Length == 0) { status = 404; body = Array.Empty<byte>(); }
                        type = "image/png";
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

    // ---------------- resursa „cstudio” (Lua) ----------------

    private const string FxManifest = """
fx_version 'cerulean'
game 'gta5'

author 'CONSTA Cloth Studio'
description 'Proba live: designul din Cloth Studio apare pe tine, fara export si fara restart'

client_script 'client.lua'
server_script 'server.lua'
""";

    private const string ServerLua = """
-- CONSTA Cloth Studio: serverul întreabă aplicația ce haine sunt în probă și le trimite jucătorilor.
local base = GetConvar('cstudio_url', 'http://127.0.0.1:30125')
local layout, current = nil, nil

CreateThread(function()
  while true do
    PerformHttpRequest(base .. '/state', function(code, body)
      if code ~= 200 or not body then return end
      local ok, s = pcall(json.decode, body)
      if ok and s and s.layout and s.layout ~= layout then
        layout = s.layout
        current = s
        TriggerClientEvent('cstudio:state', -1, s)
      end
    end, 'GET', '', {})
    Wait(1000)
  end
end)

RegisterNetEvent('cstudio:hello', function()
  local src = source
  if current then TriggerClientEvent('cstudio:state', src, current) end
end)
""";

    private const string ClientLua = """
-- CONSTA Cloth Studio: proba live. Textura desenată acum în editor se pune peste textura originală a hainei
-- (o pagină DUI care se schimbă singură), iar haina ți se pune pe ped.
-- Comenzi: /cs (pune din nou designul), /csoff (îl scoate: vezi pachetul trimis sau haina originală).
local state = nil
local duis = {}
local off = false

local function msg(text)
  TriggerEvent('chat:addMessage', { color = { 200, 161, 90 }, multiline = true, args = { 'Cloth Studio', text } })
end

local function ensureModel(gender)
  local model = GetHashKey(gender == 'f' and 'mp_f_freemode_01' or 'mp_m_freemode_01')
  if GetEntityModel(PlayerPedId()) == model then return end
  RequestModel(model)
  local t = GetGameTimer()
  while not HasModelLoaded(model) and GetGameTimer() - t < 10000 do Wait(0) end
  if not HasModelLoaded(model) then return end
  SetPlayerModel(PlayerId(), model)
  SetModelAsNoLongerNeeded(model)
  SetPedDefaultComponentVariation(PlayerPedId())
end

-- numele pachetului fără prefixe: „mp_m_business2”, „mp_m_freemode_01_mp_m_business2” și „male_freemode_business2” devin „business2”
local function core(s)
  s = string.lower(s or '')
  s = (s:gsub('^mp_[mf]_freemode_01_', ''))
  s = (s:gsub('^mp_[mf]_', ''))
  s = (s:gsub('^male_freemode_', ''))
  s = (s:gsub('^female_freemode_', ''))
  s = (s:gsub('^male_', ''))
  s = (s:gsub('^female_', ''))
  s = (s:gsub('^freemode_', ''))
  s = (s:gsub('_0?1$', ''))
  return s
end

local function findCollection(ped, p)
  if p.dlc == 'base' or p.dlc == '' then return '' end
  local want = string.lower(p.dlc)
  local folder = string.lower(p.folder or '')
  local cw = core(p.dlc)
  local n = GetPedCollectionsCount(ped)
  local names, best, bestLen = {}, nil, 0
  for i = 0, n - 1 do
    local c = GetPedCollectionName(ped, i)
    if c and c ~= '' then
      names[#names + 1] = c
      local lc = string.lower(c)
      local cc = core(c)
      if lc == want or lc == folder or cc == cw then return c end
      if #cc > 2 and #cw > 2 and (cc:find(cw, 1, true) or cw:find(cc, 1, true)) and #cc > bestLen then best, bestLen = c, #cc end
    end
  end
  if best then return best end
  print('[cstudio] nu găsesc pachetul ' .. p.dlc .. ' printre colecțiile pedului: ' .. table.concat(names, ', '))
  return nil
end

-- cum arată pedul (aleși din Cloth Studio): păr, barbă, sprâncene
local LOOKS = {
  mafiot = { m = { hair = 9, beard = 10 }, f = { hair = 4 } },
  scurt  = { m = { hair = 12, beard = 11 }, f = { hair = 10 } },
  chel   = { m = { hair = 0, beard = 18 }, f = { hair = 4 } },
}

local function applyLook(ped, gender, look)
  local L = LOOKS[look or 'mafiot']
  if not L then return end
  local g = gender == 'f' and 'f' or 'm'
  local s = L[g]
  if g == 'm' then
    SetPedHeadBlendData(ped, 4, 21, 0, 4, 21, 0, 0.15, 0.25, 0.0, false)
  else
    SetPedHeadBlendData(ped, 4, 21, 0, 4, 21, 0, 0.85, 0.75, 0.0, false)
  end
  SetPedComponentVariation(ped, 2, s.hair or 0, 0, 0)
  SetPedHairColor(ped, 0, 0)
  if s.beard then
    SetPedHeadOverlay(ped, 1, s.beard, 1.0)
    SetPedHeadOverlayColor(ped, 1, 1, 0, 0)
  else
    SetPedHeadOverlay(ped, 1, 255, 0.0)
  end
  SetPedHeadOverlay(ped, 2, g == 'm' and 12 or 1, 1.0)
  SetPedHeadOverlayColor(ped, 2, 1, 0, 0)
end

local function wear()
  if not state or not state.pieces or #state.pieces == 0 then return end
  ensureModel(state.pieces[1].gender)
  local ped = PlayerPedId()
  applyLook(ped, state.pieces[1].gender, state.look)
  for _, p in ipairs(state.pieces) do
    if p.comp and p.comp >= 0 then
      local coll = findCollection(ped, p)
      if coll then
        local ok = pcall(SetPedCollectionComponentVariation, ped, p.comp, coll, p.drawable, p.texture, 0)
        if not ok then msg('Nu am putut pune ' .. p.name) end
      else
        msg('Nu găsesc în joc pachetul ' .. p.dlc .. ' (pentru ' .. p.name .. ').')
      end
    end
  end
end

local function removeAll(keep)
  for key, d in pairs(duis) do
    if not keep or not keep[key] then
      for _, name in ipairs(d.txd) do RemoveReplaceTexture(name, d.txn) end
      if not keep then
        -- păstrăm pagina DUI, ca /cs să meargă repede
      else
        DestroyDui(d.obj)
        duis[key] = nil
      end
    end
  end
end

local function applyTextures()
  for _, p in ipairs(state.pieces) do
    local d = duis[p.key]
    if not d then
      local obj = CreateDui(p.url, p.w, p.h)
      local t = GetGameTimer()
      while not IsDuiAvailable(obj) and GetGameTimer() - t < 10000 do Wait(50) end
      local txdName = 'cstudio_' .. p.key
      local txd = CreateRuntimeTxd(txdName)
      CreateRuntimeTextureFromDuiHandle(txd, 'tex', GetDuiHandle(obj))
      d = { obj = obj, rtxd = txdName, txd = p.txd, txn = p.txn }
      duis[p.key] = d
    end
    for _, name in ipairs(p.txd) do AddReplaceTexture(name, p.txn, d.rtxd, 'tex') end
  end
end

RegisterNetEvent('cstudio:state', function(s)
  local first = state == nil
  state = s
  CreateThread(function()
    local keep = {}
    for _, p in ipairs(s.pieces or {}) do keep[p.key] = true end
    removeAll(keep)
    if #(s.pieces or {}) == 0 then
      if not first then msg('Proba live s-a oprit din Cloth Studio.') end
      return
    end
    if off then return end
    applyTextures()
    wear()
    if first then
      msg('Designul din Cloth Studio e pe tine și se schimbă live. /cs îl pune din nou, /csoff îl scoate. M = vMenu.')
    end
  end)
end)

AddEventHandler('playerSpawned', function()
  if state and not off then CreateThread(function() Wait(500) wear() end) end
end)

CreateThread(function()
  Wait(3000)
  TriggerServerEvent('cstudio:hello')
end)

RegisterCommand('cs', function()
  off = false
  if not state or not state.pieces or #state.pieces == 0 then
    msg('Nu vine nimic din Cloth Studio: apasă „Probă live” în aplicație.')
    return
  end
  CreateThread(function() applyTextures() wear() end)
end, false)

RegisterCommand('csoff', function()
  off = true
  removeAll(nil)
  msg('Ai scos proba live: acum vezi pachetul trimis pe server (sau haina originală). /cs o pune înapoi.')
end, false)
""";
}
