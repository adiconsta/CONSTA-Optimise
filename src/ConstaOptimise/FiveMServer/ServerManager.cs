using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net.Http;
using System.Net.NetworkInformation;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace ConstaOptimise.FiveMServer;

/// <summary>Setările unui server, salvate lângă el în consta.json.</summary>
public sealed class ServerInfo
{
    public string Name { get; set; } = "CONSTA RPG";
    public string Template { get; set; } = "rpg";
    public int MaxPlayers { get; set; } = 10;
    public int Port { get; set; } = 30120;
    public string Build { get; set; } = "";
    public string TemplateVersion { get; set; } = "";
    /// <summary>Cheia Cfx.re criptată cu DPAPI (doar contul Windows curent o poate citi).</summary>
    public string KeyProtected { get; set; } = "";
    public long Created { get; set; }
    /// <summary>Contul de owner din login-ul serverului (doar hash cu sare, parola nu e salvata). Se trimite la pornire, nu in server.cfg.</summary>
    public string OwnerUser { get; set; } = "adiconsta";
    public string OwnerSalt { get; set; } = "c4e71d65bb1f0be359e3a3360ecec4f1";
    public string OwnerHash { get; set; } = "e7c94d1575992b2acf05fee1bf86bdedd8deb69df203a90d873991b4226bacb4";
    /// <summary>Mod-urile gratuite instalate de aplicație (nume → versiune), în resources/[extra].</summary>
    public Dictionary<string, string> Mods { get; set; } = new();
}

/// <summary>
/// „Serverul meu FiveM”: instalează FXServer de la Cfx.re, resursele de bază și template-ul CONSTA,
/// scrie server.cfg și pornește serverul cu consola în aplicație. Separat complet de Cloth Studio.
/// Totul stă în %USERPROFILE%\CONSTA-Servers (FXServer comun în artifacts, fiecare server în servers\&lt;folder&gt;).
/// </summary>
public static class ServerManager
{
    public const string FolderName = "consta-rpg";
    public static string Root => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "CONSTA-Servers");
    public static string ArtifactsDir => Path.Combine(Root, "artifacts");
    public static string ServerDir => Path.Combine(Root, "servers", FolderName);
    public static string DataDir => Path.Combine(ServerDir, "server-data");
    public static string Resources => Path.Combine(DataDir, "resources");
    public static string Cfg => Path.Combine(DataDir, "server.cfg");
    public static string InfoFile => Path.Combine(ServerDir, "consta.json");
    public static string LogFile => Path.Combine(ServerDir, "logs", "app.log");
    public static string TemplatesDir => Path.Combine(AppContext.BaseDirectory, "FiveMTemplates");

    public static event Action<string> Output;      // un rând nou în consolă
    public static event Action StateChanged;        // pornit / oprit
    public static event Action<string> ProgressChanged;

    private static readonly HttpClient Http = CreateHttp();
    private static Process _proc;
    private static readonly object Gate = new();

    private static HttpClient CreateHttp()
    {
        var h = new HttpClient { Timeout = TimeSpan.FromMinutes(20) };
        h.DefaultRequestHeaders.UserAgent.ParseAdd("CONSTA-Optimise");
        return h;
    }

    // ---------------- stare ----------------
    public static ServerInfo Info { get; private set; } = Load();

    public static bool IsInstalled => File.Exists(InfoFile) && File.Exists(Cfg) && File.Exists(ExePath(Info));

    public static string ExePath(ServerInfo i) => i == null || string.IsNullOrEmpty(i.Build) ? "" : Path.Combine(ArtifactsDir, i.Build, "FXServer.exe");

    public static bool HasKey => !string.IsNullOrEmpty(GetKey());

    private static ServerInfo Load()
    {
        try { if (File.Exists(InfoFile)) return JsonSerializer.Deserialize<ServerInfo>(File.ReadAllText(InfoFile)) ?? new ServerInfo(); }
        catch (Exception ex) { Log("consta.json: " + ex.Message); }
        return new ServerInfo();
    }

    public static void Save()
    {
        Directory.CreateDirectory(ServerDir);
        File.WriteAllText(InfoFile, JsonSerializer.Serialize(Info, new JsonSerializerOptions { WriteIndented = true }), new UTF8Encoding(false));
    }

    public static string GetKey()
    {
        try
        {
            if (string.IsNullOrEmpty(Info.KeyProtected)) return "";
            var b = ProtectedData.Unprotect(Convert.FromBase64String(Info.KeyProtected), null, DataProtectionScope.CurrentUser);
            return Encoding.UTF8.GetString(b);
        }
        catch { return ""; }
    }

    /// <summary>Cheia de pe portal.cfx.re (format cfxk_…). Nu ajunge în server.cfg: o dăm serverului la pornire.</summary>
    public static string SetKey(string key)
    {
        key = (key ?? "").Trim().Trim('"');
        if (key.Length < 10 || key.Any(char.IsWhiteSpace)) return "Cheia nu arată bine. Copiaz-o din nou de pe portal.cfx.re (Servers › cheia ta › Copy).";
        Info.KeyProtected = Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(key), null, DataProtectionScope.CurrentUser));
        Save();
        return null;
    }

    public static bool IsRunning
    {
        get
        {
            lock (Gate) { if (_proc != null && !_proc.HasExited) return true; }
            return ExternalProcess() != null;
        }
    }

    /// <summary>Serverul nostru pornit din afara aplicației (ex. aplicația a fost repornită între timp).</summary>
    private static Process ExternalProcess()
    {
        try
        {
            var exe = ExePath(Info);
            if (string.IsNullOrEmpty(exe)) return null;
            foreach (var p in Process.GetProcessesByName("FXServer"))
            {
                try { if (string.Equals(p.MainModule?.FileName, exe, StringComparison.OrdinalIgnoreCase)) return p; } catch { }
            }
        }
        catch { }
        return null;
    }

    // ---------------- verificări ----------------
    public sealed record Check(string Title, string Detail, bool Ok, bool Blocking);

    public static List<Check> RunChecks(int port)
    {
        var list = new List<Check>();
        bool x64 = Environment.Is64BitOperatingSystem;
        list.Add(new Check("Windows 64-bit", x64 ? "OK" : "Serverul FiveM merge doar pe Windows 64-bit.", x64, true));
        try
        {
            var drive = new DriveInfo(Path.GetPathRoot(Root)!);
            var gb = drive.AvailableFreeSpace / 1024d / 1024 / 1024;
            list.Add(new Check("Spațiu liber pe disc", $"{gb:0.#} GB liberi pe {drive.Name} (trebuie minim 3 GB)", gb >= 3, true));
        }
        catch { list.Add(new Check("Spațiu liber pe disc", "Nu am putut citi discul.", true, false)); }
        bool portFree = PortFree(port);
        list.Add(new Check($"Portul {port}", portFree ? "Liber" : "Ocupat de alt program (alt server FiveM deschis?)", portFree || IsRunning, false));
        bool fivem = Directory.Exists(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FiveM"));
        list.Add(new Check("FiveM instalat", fivem ? "Găsit: poți intra pe server din aplicație" : "Nu l-am găsit. Serverul merge, dar ca să intri îți trebuie FiveM.", fivem, false));
        return list;
    }

    private static bool PortFree(int port)
    {
        try
        {
            var props = IPGlobalProperties.GetIPGlobalProperties();
            if (props.GetActiveTcpListeners().Any(e => e.Port == port)) return false;
            if (props.GetActiveUdpListeners().Any(e => e.Port == port)) return false;
            return true;
        }
        catch { return true; }
    }

    // ---------------- instalare ----------------
    /// <summary>Instalează sau repară serverul. Nu atinge resursele tale din [mods] și nici server.cfg dacă există deja.</summary>
    public static async Task InstallAsync(string name, int maxPlayers, string template)
    {
        Directory.CreateDirectory(ServerDir);
        Directory.CreateDirectory(ArtifactsDir);
        var tmp = Path.Combine(Root, "tmp");
        Directory.CreateDirectory(tmp);
        Info.Name = string.IsNullOrWhiteSpace(name) ? "CONSTA RPG" : name.Trim();
        Info.MaxPlayers = Math.Clamp(maxPlayers, 1, 48);
        Info.Template = template == "empty" ? "empty" : "rpg";
        if (Info.Created == 0) Info.Created = DateTimeOffset.UtcNow.ToUnixTimeSeconds();

        // 1. FXServer (build-ul recomandat de Cfx.re)
        Step("Caut versiunea recomandată a serverului FiveM…");
        var (url, build) = await RecommendedArtifactAsync();
        Log($"artifact {build}: {url}");
        var exe = Path.Combine(ArtifactsDir, build, "FXServer.exe");
        if (!File.Exists(exe))
        {
            var archive = Path.Combine(tmp, "server.7z");
            await DownloadAsync(url, archive, "Descarc serverul FiveM (Cfx.re)");
            Step("Dezarhivez serverul…");
            await Extract7zAsync(archive, Path.Combine(ArtifactsDir, build), tmp);
            if (!File.Exists(exe)) throw new IOException("Arhiva serverului nu conține FXServer.exe. Încearcă din nou peste câteva minute.");
        }
        Info.Build = build;
        Save();

        // 2. resursele de bază (spawn, chat, hartă) – doar la prima instalare
        if (!File.Exists(Path.Combine(Resources, "[managers]", "spawnmanager", "fxmanifest.lua")) && !Directory.EnumerateDirectories(Directory.CreateDirectory(Resources).FullName, "spawnmanager", SearchOption.AllDirectories).Any())
        {
            var zip = Path.Combine(tmp, "cfx-server-data.zip");
            await DownloadAsync("https://github.com/citizenfx/cfx-server-data/archive/refs/heads/master.zip", zip, "Descarc resursele de bază (spawn, chat, hartă)");
            Step("Pun resursele de bază…");
            ExtractResources(zip);
        }
        Directory.CreateDirectory(Path.Combine(Resources, "[mods]"));

        // 3. template-ul CONSTA (resursele noastre, mereu la zi cu aplicația)
        if (Info.Template == "rpg") { Step("Pun resursele CONSTA RPG…"); CopyTemplate(); }

        // 3b. mod-urile gratuite folosite de template (de la autorii lor, versiuni fixate)
        if (Info.Template == "rpg") await EnsureModsAsync(tmp);

        // 4. server.cfg (doar dacă nu există: schimbările tale se păstrează)
        if (!File.Exists(Cfg)) { Step("Scriu configurația serverului…"); WriteConfig(); }
        Save();
        try { Directory.Delete(tmp, true); } catch { }
        Step("Gata");
        StateChanged?.Invoke();
    }

    /// <summary>Actualizează doar resursele CONSTA din [consta] (după un update al aplicației).</summary>
    public static void UpdateTemplate()
    {
        if (Info.Template != "rpg") return;
        CopyTemplate();
        Save();
    }

    public static string BundledTemplateVersion()
    {
        try
        {
            var f = Path.Combine(TemplatesDir, "rpg", "version.txt");
            return File.Exists(f) ? File.ReadAllText(f).Trim() : "";
        }
        catch { return ""; }
    }

    public static bool TemplateOutdated => Info.Template == "rpg" && IsInstalled && BundledTemplateVersion() is var v && v.Length > 0 && v != Info.TemplateVersion;

    private static void CopyTemplate()
    {
        var src = Path.Combine(TemplatesDir, "rpg", "resources");
        if (!Directory.Exists(src)) throw new DirectoryNotFoundException("Template-ul CONSTA RPG lipsește din aplicație (" + src + "). Reinstalează aplicația.");
        var dst = Path.Combine(Resources, "[consta]");
        foreach (var dir in Directory.GetDirectories(src))
        {
            var target = Path.Combine(dst, Path.GetFileName(dir));
            // resursa se înlocuiește complet, ca fișierele scoase din template să nu rămână în urmă
            if (Directory.Exists(target)) Directory.Delete(target, true);
            CopyDir(dir, target);
        }
        Info.TemplateVersion = BundledTemplateVersion();
        Log("template rpg " + Info.TemplateVersion);
        MigrateConfig();
    }

    /// <summary>
    /// Adaugă în server.cfg resursele noi cerute de template (ensure.txt) și dezactivează pe cele înlocuite
    /// (ex. chat-ul de bază → consta_chat). Restul fișierului rămâne cum l-a lăsat utilizatorul.
    /// </summary>
    public static void MigrateConfig()
    {
        try
        {
            var spec = Path.Combine(TemplatesDir, Info.Template, "ensure.txt");
            if (!File.Exists(spec) || !File.Exists(Cfg)) return;
            var lines = File.ReadAllLines(Cfg).ToList();
            bool changed = Info.Template == "rpg" && AddVoiceConfig(lines);
            if (Info.Template == "rpg") changed |= AddEasyAdminConfig(lines);
            static string Ensured(string l) { var m = Regex.Match(l.Trim(), @"^(ensure|start)\s+(\S+)", RegexOptions.IgnoreCase); return m.Success ? m.Groups[2].Value : null; }
            var order = File.ReadAllLines(spec).Select(x => x.Trim()).Where(x => x.Length > 0 && !x.StartsWith('#') && !x.StartsWith('-')).ToList();
            foreach (var raw in File.ReadAllLines(spec))
            {
                var item = raw.Trim();
                if (item.Length == 0 || item.StartsWith('#')) continue;
                if (item.StartsWith('-'))
                {
                    var old = item[1..];
                    for (int i = 0; i < lines.Count; i++)
                        if (string.Equals(Ensured(lines[i]), old, StringComparison.OrdinalIgnoreCase)) { lines[i] = "# " + lines[i].Trim() + "   # înlocuit de CONSTA"; changed = true; }
                    continue;
                }
                if (lines.Any(l => string.Equals(Ensured(l), item, StringComparison.OrdinalIgnoreCase))) continue;
                // îl punem înaintea primei resurse care trebuie să pornească după el (ordinea din ensure.txt),
                // altfel după ultima resursă CONSTA (sau la final)
                var later = order.Skip(order.IndexOf(item) + 1).ToList();
                int before = lines.FindIndex(l => Ensured(l) is string n && later.Contains(n, StringComparer.OrdinalIgnoreCase));
                if (before >= 0) lines.Insert(before, "ensure " + item);
                else
                {
                    int at = lines.FindLastIndex(l => (Ensured(l) ?? "").StartsWith("consta_", StringComparison.OrdinalIgnoreCase));
                    if (at < 0) at = lines.FindLastIndex(l => Ensured(l) != null);
                    lines.Insert(at < 0 ? lines.Count : at + 1, "ensure " + item);
                }
                changed = true;
            }
            if (changed) { File.WriteAllLines(Cfg, lines, new UTF8Encoding(false)); Log("server.cfg actualizat pentru template " + Info.TemplateVersion); }
        }
        catch (Exception ex) { Log("server.cfg: " + ex.Message); }
    }

    // ---------------- mod-uri gratuite ----------------
    private sealed record ThirdMod(string Name, string Version, string Url, string What);
    /// <summary>Resurse gratuite, descărcate de pe GitHub-ul autorilor (nu le redistribuim). Versiunile sunt fixate, ca să nu se strice nimic la un update al lor.</summary>
    private static readonly ThirdMod[] ModList =
    {
        new("bob74_ipl", "2.7.1", "https://github.com/Bob74/bob74_ipl/archive/refs/tags/2.7.1.zip", "interioarele hărții (bob74_ipl, MIT)"),
        new("pma-voice", "v7.0.0", "https://github.com/AvarianKnight/pma-voice/archive/refs/tags/v7.0.0.zip", "vocea în joc (pma-voice, GPL-3.0)"),
        new("rpemotes-reborn", "v2.2.1", "https://github.com/alberttheprince/rpemotes-reborn/archive/refs/tags/v2.2.1.zip", "animațiile (rpemotes-reborn, GPL-3.0)"),
        new("screenshot-basic", "5e89d4a", "https://github.com/citizenfx/screenshot-basic/archive/5e89d4afb3e28b490344e84b5e2b5ac8cc5d9c75.zip", "capturile de ecran pentru staff (screenshot-basic, MIT)"),
        new("EasyAdmin", "8.0.0", "https://github.com/Blumlaut/EasyAdmin/releases/download/8.0.0/EasyAdmin-8.0.0.zip", "meniul de moderare (EasyAdmin, AGPL-3.0)"),
        new("xsound", "1.5.1", "https://github.com/Xogy/xsound/archive/refs/tags/1.5.1.zip", "muzica în joc (xsound, MIT)"),
        new("consta_icons", "686660f", "https://github.com/SwisserDev/fivem-icons-photoreal/archive/686660f08e2ff290e955d5393f057e0105f6ed42.zip", "iconițele foto pentru iteme (SwisserDev, CC0, ~110 MB o singură dată)"),
    };

    /// <summary>Folderul cu iconițele foto (webp-256 pentru joc, png-256 pentru aplicație).</summary>
    public static string IconsDir => Path.Combine(Resources, "[extra]", "consta_icons");

    /// <summary>Pachetul de iconițe nu e o resursă FiveM: păstrăm webp-256 (jocul) și png-256 (aplicația) și facem fxmanifest-ul.</summary>
    private static void PrepareIcons(string dir)
    {
        foreach (var d in new[] { "webp-100", "preview" })
            try { var p = Path.Combine(dir, d); if (Directory.Exists(p)) Directory.Delete(p, true); } catch { }
        File.WriteAllText(Path.Combine(dir, "fxmanifest.lua"),
            "-- Iconite foto pentru iteme: SwisserDev/fivem-icons-photoreal (CC0 1.0, domeniu public). Descarcate de CONSTA Optimise.\n" +
            "fx_version 'cerulean'\ngame 'gta5'\n\nfiles {\n    'webp-256/**/*.webp',\n}\n", new UTF8Encoding(false));
    }

    public static bool ModsMissing => Info.Template == "rpg" && ModList.Any(m => !ModOk(m));

    private static string ModDir(ThirdMod m) => Path.Combine(Resources, "[extra]", m.Name);
    private static bool ModOk(ThirdMod m) => Info.Mods.TryGetValue(m.Name, out var v) && v == m.Version && File.Exists(Path.Combine(ModDir(m), "fxmanifest.lua"));

    /// <summary>Descarcă mod-urile care lipsesc sau au altă versiune. O eroare la unul nu oprește serverul: se reîncearcă la următoarea pornire.</summary>
    public static async Task<string> EnsureModsAsync(string tmp = null)
    {
        if (Info.Template != "rpg") return null;
        tmp ??= Path.Combine(Root, "tmp");
        Directory.CreateDirectory(tmp);
        var errors = new List<string>();
        foreach (var m in ModList)
        {
            if (ModOk(m)) continue;
            try
            {
                var zip = Path.Combine(tmp, m.Name + ".zip");
                await DownloadAsync(m.Url, zip, "Descarc " + m.What);
                var dir = ModDir(m);
                if (Directory.Exists(dir)) Directory.Delete(dir, true);
                ExtractStripped(zip, dir);
                if (m.Name == "consta_icons") PrepareIcons(dir);
                if (!File.Exists(Path.Combine(dir, "fxmanifest.lua"))) throw new IOException("arhiva nu conține fxmanifest.lua");
                if (m.Name == "rpemotes-reborn") PatchEmotes(dir);
                if (m.Name == "xsound") PatchXsound(dir);
                try { File.Delete(zip); } catch { }
                Info.Mods[m.Name] = m.Version;
                Save();
                Log($"mod {m.Name} {m.Version} instalat");
            }
            catch (Exception ex) { Log($"mod {m.Name}: {ex.Message}"); errors.Add(m.Name); }
        }
        try { CustomContent.EnsureResource(); } catch (Exception ex) { Log("consta_custom: " + ex.Message); }
        MigrateConfig();
        return errors.Count == 0 ? null : "Nu am putut descărca: " + string.Join(", ", errors) + ". Serverul pornește fără ele; reîncerc la următoarea pornire.";
    }

    /// <summary>Dezarhivează un zip de pe GitHub fără folderul de sus (nume-versiune/), dacă toate fișierele sunt într-unul.</summary>
    private static void ExtractStripped(string zip, string dest)
    {
        Directory.CreateDirectory(dest);
        var full = Path.GetFullPath(dest) + Path.DirectorySeparatorChar;
        using var z = ZipFile.OpenRead(zip);
        var tops = z.Entries.Select(e => e.FullName.Replace('\\', '/')).Where(n => n.Length > 0)
            .Select(n => n.Contains('/') ? n[..n.IndexOf('/')] : "\0file").Distinct().ToList();
        bool strip = tops.Count == 1 && tops[0] != "\0file";
        foreach (var e in z.Entries)
        {
            var name = e.FullName.Replace('\\', '/');
            var i = name.IndexOf('/');
            if (strip && i < 0) continue;
            var rel = strip ? name[(i + 1)..] : name;
            if (rel.Length == 0) continue;
            var target = Path.GetFullPath(Path.Combine(dest, rel));
            if (!target.StartsWith(full, StringComparison.OrdinalIgnoreCase)) continue;
            if (e.FullName.EndsWith('/')) { Directory.CreateDirectory(target); continue; }
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            e.ExtractToFile(target, true);
        }
    }

    /// <summary>xsound: mesajele în română (modul streamer oprește muzica doar pentru tine).</summary>
    private static void PatchXsound(string dir)
    {
        try
        {
            var p = Path.Combine(dir, "config.lua");
            if (!File.Exists(p)) return;
            var s = File.ReadAllText(p);
            s = s.Replace("Streamer mode is on. From now you will not hear any music/sound.", "Modul streamer e pornit: nu mai auzi muzica pusa de jucatori.")
                 .Replace("Streamer mode is off. From now you will be able to listen to music that players might play.", "Modul streamer e oprit: auzi din nou muzica pusa de jucatori.")
                 .Replace("You cant use this command, you dont have permissions for it!", "Nu ai acces la comanda asta.");
            File.WriteAllText(p, s, new UTF8Encoding(false));
        }
        catch (Exception ex) { Log("xsound: " + ex.Message); }
    }

    /// <summary>rpemotes: limba română și meniul pe F1 (F4 e tasta de staff pentru invizibil).</summary>
    private static void PatchEmotes(string dir)
    {
        var cfg = Path.Combine(dir, "config.lua");
        if (!File.Exists(cfg)) return;
        var s = File.ReadAllText(cfg);
        s = Regex.Replace(s, @"MenuLanguage\s*=\s*'[a-z]+'", "MenuLanguage = 'ro'");
        s = Regex.Replace(s, @"MenuKeybind\s*=\s*'[A-Z0-9]+'", "MenuKeybind = 'F1'");
        File.WriteAllText(cfg, s, new UTF8Encoding(false));
    }

    /// <summary>Drepturile pentru EasyAdmin: grupurile le dă CONSTA după rang (consta_staff/easyadmin.lua).</summary>
    private static bool AddEasyAdminConfig(List<string> lines)
    {
        if (lines.Any(l => l.Contains("group.moderator easyadmin", StringComparison.OrdinalIgnoreCase))) return false;
        int at = lines.FindIndex(l => Regex.IsMatch(l.Trim(), @"^(ensure|start)\s", RegexOptions.IgnoreCase));
        if (at < 0) at = lines.Count;
        var mod = new[] { "player.ban.temporary", "player.ban.view", "player.kick", "player.spectate", "player.teleport.single", "player.freeze", "player.screenshot", "player.mute", "player.warn",
            "player.actionhistory.view", "player.actionhistory.add", "player.adminnotes.view", "player.adminnotes.add", "player.namehistory.view", "player.reports.view", "player.reports.claim", "player.reports.process", "server.cleanup.cars", "server.cleanup.peds", "server.cleanup.props" };
        var helper = new[] { "player.warn", "player.teleport.single", "player.spectate", "player.reports.view", "player.reports.claim", "player.reports.process", "player.namehistory.view" };
        var block = new List<string>
        {
            "# EasyAdmin: grupurile le dă CONSTA automat după rangul contului (owner/admin, moderator, helper), doar la /adminduty.",
            "add_ace resource.EasyAdmin command allow",
            "add_ace resource.consta_staff command.add_principal allow",
            "add_ace resource.consta_staff command.remove_principal allow",
            "add_ace group.admin easyadmin allow",
        };
        block.AddRange(mod.Select(p => $"add_ace group.moderator easyadmin.{p} allow"));
        block.AddRange(helper.Select(p => $"add_ace group.helper easyadmin.{p} allow"));
        block.AddRange(new[]
        {
            "set ea_LanguageName \"en\"",
            "set ea_enableSplash \"false\"",
            "set ea_banMessageServerName \"" + (Info.Name ?? "CONSTA RPG").Replace("\"", "") + "\"",
            "set ea_enableReportCommand \"true\"",
            "",
        });
        lines.InsertRange(at, block);
        return true;
    }

    /// <summary>Setările vocii în server.cfg (o singură dată; după aceea le poți schimba tu acolo).</summary>
    private static bool AddVoiceConfig(List<string> lines)
    {
        if (lines.Any(l => l.Contains("voice_defaultCycle", StringComparison.OrdinalIgnoreCase))) return false;
        int at = lines.FindIndex(l => Regex.IsMatch(l.Trim(), @"^(ensure|start)\s", RegexOptions.IgnoreCase));
        if (at < 0) at = lines.Count;
        lines.InsertRange(at, new[]
        {
            "# vocea (pma-voice): vorbești ținând N (tasta de vorbit din GTA, o schimbi din Setări › Taste).",
            "# O schimbă raza (șoaptă / normal / strigăt), Caps Lock vorbește pe stația facțiunii. Tastele se schimbă și din Setări › Taste › FiveM.",
            "setr voice_useNativeAudio true",
            "setr voice_useSendingRangeOnly true",
            "setr voice_enableUi 0",
            "setr voice_defaultCycle \"O\"",
            "setr voice_defaultRadio \"CAPITAL\"",
            "setr voice_defaultVoiceMode 2",
            "",
        });
        return true;
    }

    private static void CopyDir(string from, string to)
    {
        Directory.CreateDirectory(to);
        foreach (var f in Directory.GetFiles(from)) File.Copy(f, Path.Combine(to, Path.GetFileName(f)), true);
        foreach (var d in Directory.GetDirectories(from)) CopyDir(d, Path.Combine(to, Path.GetFileName(d)));
    }

    private static void ExtractResources(string zip)
    {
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

    private static void WriteConfig()
    {
        var map = Directory.EnumerateDirectories(Resources, "fivem-map-skater", SearchOption.AllDirectories).Any() ? "fivem-map-skater" : "";
        var sb = new StringBuilder();
        sb.AppendLine("# Serverul tău FiveM, făcut de CONSTA Optimise.");
        sb.AppendLine("# Poți schimba orice aici; aplicația nu rescrie fișierul. Cheia Cfx.re NU stă aici: aplicația o dă serverului la pornire.");
        sb.AppendLine();
        sb.AppendLine($"endpoint_add_tcp \"0.0.0.0:{Info.Port}\"");
        sb.AppendLine($"endpoint_add_udp \"0.0.0.0:{Info.Port}\"");
        sb.AppendLine();
        sb.AppendLine($"sv_hostname \"{Info.Name.Replace("\"", "'")}\"");
        sb.AppendLine($"sets sv_projectName \"{Info.Name.Replace("\"", "'")}\"");
        sb.AppendLine("sets sv_projectDesc \"Server făcut cu CONSTA Optimise\"");
        sb.AppendLine("sets locale \"ro-RO\"");
        sb.AppendLine("# hainele custom merg gratis cu maxim 10 locuri (peste: abonament Element Club)");
        sb.AppendLine($"sv_maxclients {Info.MaxPlayers}");
        sb.AppendLine("# serverul nu apare în lista publică FiveM (șterge rândul ca să apară)");
        sb.AppendLine("sv_master1 \"\"");
        sb.AppendLine("sv_scriptHookAllowed 0");
        sb.AppendLine("set onesync on");
        sb.AppendLine("set steam_webApiKey \"none\"");
        sb.AppendLine();
        sb.AppendLine("ensure mapmanager");
        if (Info.Template == "rpg") sb.AppendLine("ensure consta_loading");
        sb.AppendLine(Info.Template == "rpg" ? "ensure consta_chat" : "ensure chat");
        sb.AppendLine("ensure spawnmanager");
        sb.AppendLine("ensure basic-gamemode");
        if (map.Length > 0) sb.AppendLine($"ensure {map}");
        sb.AppendLine();
        if (Info.Template == "rpg")
        {
            sb.AppendLine("# CONSTA RPG Fun (resursele din resources/[consta], actualizate de aplicație)");
            sb.AppendLine("ensure consta_rpg");
            sb.AppendLine("ensure consta_staff");
            sb.AppendLine("# drepturi de staff: contul de owner îl setează aplicația; alții: /setrank <id> admin|moderator|helper");
            sb.AppendLine();
        }
        sb.AppendLine("# mod-urile tale: pune-le în resources/[mods] și adaugă câte un rând „ensure numele_resursei” aici");
        Directory.CreateDirectory(DataDir);
        File.WriteAllText(Cfg, sb.ToString(), new UTF8Encoding(false));
    }

    private static async Task<(string url, string build)> RecommendedArtifactAsync()
    {
        const string page = "https://runtime.fivem.net/artifacts/fivem/build_server_windows/master/";
        try
        {
            var json = await Http.GetStringAsync("https://changelogs-live.fivem.net/api/changelog/versions/win32/server");
            using var d = JsonDocument.Parse(json);
            var r = d.RootElement;
            if (r.TryGetProperty("recommended_download", out var u) && u.GetString() is string s && s.StartsWith("http"))
            {
                var b = r.TryGetProperty("recommended", out var rb) ? rb.ToString() : "";
                if (string.IsNullOrWhiteSpace(b)) b = Regex.Match(s, @"/(\d{4,6})-").Groups[1].Value;
                return (s, string.IsNullOrWhiteSpace(b) ? "recommended" : b);
            }
        }
        catch (Exception ex) { Log("API versiuni: " + ex.Message); }
        var html = await Http.GetStringAsync(page);
        var links = Regex.Matches(html, "href=\"([^\"]*server\\.7z)\"", RegexOptions.IgnoreCase);
        if (links.Count == 0) throw new IOException("Nu găsesc serverul pe pagina FiveM.");
        var rec = html.IndexOf("RECOMMENDED", StringComparison.OrdinalIgnoreCase);
        var pick = links[0];
        if (rec > 0) foreach (Match l in links) if (l.Index < rec) pick = l;
        var link = new Uri(new Uri(page), pick.Groups[1].Value).ToString();
        var build = Regex.Match(link, @"/(\d{4,6})-").Groups[1].Value;
        return (link, string.IsNullOrEmpty(build) ? "recommended" : build);
    }

    private static async Task DownloadAsync(string url, string file, string what)
    {
        Step(what + "…");
        for (int attempt = 1; ; attempt++)
        {
            try
            {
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
                        Step(total > 0 ? $"{what}… {done * 100 / total}% ({done / 1048576} / {total / 1048576} MB)" : $"{what}… {done / 1048576} MB");
                    }
                }
                return;
            }
            catch (Exception ex) when (attempt < 3)
            {
                Log($"descărcare {url} (încercarea {attempt}): {ex.Message}");
                Step($"{what}: conexiunea a căzut, reîncerc ({attempt + 1}/3)…");
                await Task.Delay(2000 * attempt);
            }
        }
    }

    private static async Task Extract7zAsync(string archive, string dest, string tmp)
    {
        Directory.CreateDirectory(dest);
        var sevenZr = Path.Combine(tmp, "7zr.exe");
        bool ok = false;
        try
        {
            if (!File.Exists(sevenZr)) await DownloadAsync("https://www.7-zip.org/a/7zr.exe", sevenZr, "Descarc dezarhivatorul 7-Zip");
            Step("Dezarhivez serverul…");
            ok = await RunAsync(sevenZr, $"x \"{archive}\" -o\"{dest}\" -y") && File.Exists(Path.Combine(dest, "FXServer.exe"));
        }
        catch (Exception ex) { Log("7zr: " + ex.Message); }
        if (!ok) await RunAsync("tar.exe", $"-xf \"{archive}\" -C \"{dest}\"");
    }

    private static async Task<bool> RunAsync(string exe, string args)
    {
        var psi = new ProcessStartInfo(exe, args) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true };
        using var p = Process.Start(psi)!;
        var o = p.StandardOutput.ReadToEndAsync();
        var e = p.StandardError.ReadToEndAsync();
        await p.WaitForExitAsync();
        var err = await e; await o;
        if (p.ExitCode != 0) Log($"{Path.GetFileName(exe)} a ieșit cu {p.ExitCode}: {err.Trim()}");
        return p.ExitCode == 0;
    }

    // ---------------- pornire / oprire ----------------
    private static readonly Regex Ansi = new("\u001b\\[[0-9;?]*[A-Za-z]", RegexOptions.Compiled);

    public static string Start()
    {
        if (!IsInstalled) return "Serverul nu e instalat.";
        var key = GetKey();
        if (string.IsNullOrEmpty(key)) return "Pune întâi cheia de server de pe portal.cfx.re.";
        if (IsRunning) return null;
        if (TemplateOutdated) { try { UpdateTemplate(); Emit("[CONSTA] Resursele CONSTA au fost actualizate la versiunea " + Info.TemplateVersion); } catch (Exception ex) { Log("template: " + ex.Message); } }
        if (Info.Template == "rpg") MigrateConfig();
        var psi = new ProcessStartInfo(ExePath(Info))
        {
            WorkingDirectory = DataDir,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            RedirectStandardInput = true,
            StandardOutputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8,
        };
        psi.ArgumentList.Add("+set"); psi.ArgumentList.Add("sv_licenseKey"); psi.ArgumentList.Add(key);
        if (Info.Template == "rpg" && !string.IsNullOrWhiteSpace(Info.OwnerUser) && !string.IsNullOrWhiteSpace(Info.OwnerHash))
        {
            // contul de owner pentru login-ul din joc (hash, nu parola)
            psi.ArgumentList.Add("+set"); psi.ArgumentList.Add("consta_owner_user"); psi.ArgumentList.Add(Info.OwnerUser);
            psi.ArgumentList.Add("+set"); psi.ArgumentList.Add("consta_owner_salt"); psi.ArgumentList.Add(Info.OwnerSalt);
            psi.ArgumentList.Add("+set"); psi.ArgumentList.Add("consta_owner_hash"); psi.ArgumentList.Add(Info.OwnerHash);
        }
        psi.ArgumentList.Add("+exec"); psi.ArgumentList.Add("server.cfg");
        var p = new Process { StartInfo = psi, EnableRaisingEvents = true };
        p.OutputDataReceived += (_, e) => { if (e.Data != null) Emit(e.Data); };
        p.ErrorDataReceived += (_, e) => { if (e.Data != null) Emit(e.Data); };
        p.Exited += (_, _) => { Emit("[CONSTA] Serverul s-a oprit."); lock (Gate) { _proc = null; } StateChanged?.Invoke(); };
        try { p.Start(); }
        catch (Exception ex) { Log("start: " + ex); return "Serverul nu a pornit: " + ex.Message; }
        p.BeginOutputReadLine();
        p.BeginErrorReadLine();
        lock (Gate) { _proc = p; }
        Emit($"[CONSTA] Pornesc serverul (FXServer {Info.Build})…");
        Log("pornit");
        StateChanged?.Invoke();
        return null;
    }

    public static async Task StopAsync()
    {
        Process p; lock (Gate) { p = _proc; }
        if (p != null && !p.HasExited)
        {
            Send("quit Oprit din CONSTA Optimise");
            for (int i = 0; i < 40 && !p.HasExited; i++) await Task.Delay(200);
            try { if (!p.HasExited) p.Kill(true); } catch { }
        }
        var ext = ExternalProcess();
        if (ext != null) { try { ext.Kill(true); } catch { } }
        lock (Gate) { _proc = null; }
        Log("oprit");
        StateChanged?.Invoke();
    }

    /// <summary>O comandă în consola serverului (ex. „say salut”, „ensure consta_rpg”).</summary>
    public static bool Send(string command)
    {
        Process p; lock (Gate) { p = _proc; }
        if (p == null || p.HasExited || string.IsNullOrWhiteSpace(command)) return false;
        try { p.StandardInput.WriteLine(command.Trim()); p.StandardInput.Flush(); return true; }
        catch (Exception ex) { Log("comandă: " + ex.Message); return false; }
    }

    private static void Emit(string line)
    {
        line = Ansi.Replace(line, "").TrimEnd();
        if (line.Length == 0) return;
        Output?.Invoke(line);
    }

    // ---------------- altele ----------------
    /// <summary>Intră pe server: linkul fivem:// îl deschide explorer (FiveM nu pornește ca administrator).</summary>
    public static void Connect()
    {
        var uri = $"fivem://connect/127.0.0.1:{Info.Port}";
        try
        {
            var explorer = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe");
            Process.Start(new ProcessStartInfo(explorer, "\"" + uri + "\"") { UseShellExecute = false });
        }
        catch { Process.Start(new ProcessStartInfo(uri) { UseShellExecute = true }); }
    }

    public static void OpenFolder(string path = null)
    {
        path ??= Directory.Exists(DataDir) ? DataDir : Root;
        Directory.CreateDirectory(path);
        Process.Start(new ProcessStartInfo(path) { UseShellExecute = true });
    }

    public static void OpenUrl(string url)
    {
        try
        {
            var explorer = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe");
            Process.Start(new ProcessStartInfo(explorer, "\"" + url + "\"") { UseShellExecute = false });
        }
        catch { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); }
    }

    /// <summary>Windows Defender scanează miile de fișiere mici ale serverului și îl pornește greu: excludem doar folderul CONSTA-Servers.</summary>
    public static async Task<string> AddDefenderExclusionAsync()
    {
        try
        {
            Directory.CreateDirectory(Root);
            var ok = await RunAsync("powershell.exe", $"-NoProfile -NonInteractive -Command \"Add-MpPreference -ExclusionPath '{Root.Replace("'", "''")}'\"");
            return ok ? null : "Windows Defender nu a acceptat excluderea (poate e gestionat de alt antivirus).";
        }
        catch (Exception ex) { return ex.Message; }
    }

    private static void Step(string s) { ProgressChanged?.Invoke(s); Log(s); }

    public static void Log(string s)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(LogFile)!);
            File.AppendAllText(LogFile, $"{DateTime.Now:yyyy-MM-dd HH:mm:ss} {s}\r\n");
        }
        catch { }
    }
}
