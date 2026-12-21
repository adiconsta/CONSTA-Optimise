using System.Diagnostics;
using System.IO.Compression;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

/// <summary>
/// CONSTA Shaders pentru FiveM (Legacy): add-on ReShade cu meniu în joc.
/// Totul merge în folderul oficial „plugins” al FiveM; fișierele jocului nu sunt atinse, iar ce înlocuim păstrăm în „consta-backup”.
/// ReShade se descarcă de pe reshade.me (nu îl redistribuim) și e verificat după SHA-256.
/// Accesul: add-on-ul citește tokenul semnat al contului (consta-shaders.key); fără claim „sh” nu schimbă nimic în joc.
/// </summary>
public static class ShadersService
{
    private const string ReShadeUrl = "https://reshade.me/downloads/ReShade_Setup_6.9.1_Addon.exe";
    private const string ReShadeSha = "BBC176D567B1C4F68B91F1362FB24F3F607104A494F431D99427C2D819551F5A";
    private const string AddonName = "consta-shaders.addon64", KeyName = "consta-shaders.key";
    private static readonly Regex AckRx = new(@"ReShade5=ID:[0-9a-fA-F]+ acknowledged that ReShade 5\.x has a bug that will lead to game crashes", RegexOptions.Compiled);

    public static string AppDir => FiveMService.AppDir;
    public static string Plugins => Path.Combine(AppDir, "plugins");
    private static string BackupDir => Path.Combine(AppDir, "consta-backup");
    private static string StateFile => Path.Combine(BackupDir, "instalat.json");
    private static string CitizenIni => Path.Combine(AppDir, "CitizenFX.ini");
    private static string Bundled(bool dev) => Path.Combine(AppContext.BaseDirectory, "shaders", dev ? "consta-shaders-dev.addon64" : AddonName);
    public static string ShotsDir => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyPictures), "CONSTA Shaders");

    public static bool CanUse => AccountService.Current?.CanShaders == true;
    public static bool FiveMFound => File.Exists(CitizenIni);
    public static bool Installed => File.Exists(Path.Combine(Plugins, AddonName));
    public static bool BundleOk => File.Exists(Bundled(false));
    public static bool DevBundleOk => File.Exists(Bundled(true));
    public static bool FiveMRunning => Process.GetProcesses().Any(p => p.ProcessName.StartsWith("FiveM", StringComparison.OrdinalIgnoreCase));
    public static bool InstalledDev => State()?.Dev == true;
    /// <summary>Un alt dxgi/d3d11 (ENB sau alt pachet) pe care l-am pus deoparte la instalare.</summary>
    public static bool ReplacedOther => State()?.Dxgi == "inlocuit";

    private sealed class InstallState { public string Dxgi { get; set; } = "nou"; public string Ini { get; set; } = "nou"; public bool Dev { get; set; } public string Version { get; set; } public long Date { get; set; } }
    private static InstallState State() { try { return File.Exists(StateFile) ? JsonSerializer.Deserialize<InstallState>(File.ReadAllText(StateFile)) : null; } catch { return null; } }
    private static void SaveState(InstallState s) { Directory.CreateDirectory(BackupDir); File.WriteAllText(StateFile, JsonSerializer.Serialize(s)); }

    // ---------------- licența pentru add-on ----------------
    private static bool _started;
    public static void Start()
    {
        if (_started) return; _started = true;
        AccountService.Changed += SyncKey;
        SyncKey();
    }

    /// <summary>Ține fișierul de licență de lângă add-on la zi: tokenul nou după fiecare reînnoire, șters când accesul e scos.</summary>
    public static void SyncKey()
    {
        try
        {
            if (!Installed) return;
            string key = Path.Combine(Plugins, KeyName);
            if (CanUse && !string.IsNullOrEmpty(AccountService.Token))
            {
                if (!File.Exists(key) || File.ReadAllText(key).Trim() != AccountService.Token) File.WriteAllText(key, AccountService.Token);
            }
            else if (File.Exists(key)) File.Delete(key);
            // add-on-ul inclus în aplicație e mai nou decât cel din joc: îl actualizăm cât FiveM e închis
            var st = State();
            if (st != null && st.Version != AppConfig.VersionText && !FiveMRunning && File.Exists(Bundled(st.Dev)))
            {
                File.Copy(Bundled(st.Dev), Path.Combine(Plugins, AddonName), true);
                st.Version = AppConfig.VersionText; SaveState(st);
            }
        }
        catch (Exception ex) { Debug.WriteLine("shaders key: " + ex.Message); }
    }

    // ---------------- acordul cerut de FiveM pentru ReShade 5+ ----------------
    /// <summary>Linia pe care FiveM o cere în CitizenFX.ini, citită din jurnalul lui (diferă de la PC la PC). Null dacă FiveM nu a scris-o încă.</summary>
    public static string AckLineFromLogs()
    {
        try
        {
            var logs = new DirectoryInfo(Path.Combine(AppDir, "logs"));
            if (!logs.Exists) return null;
            foreach (var f in logs.GetFiles("CitizenFX_log*.log").OrderByDescending(f => f.LastWriteTimeUtc).Take(8))
            {
                string text; using (var s = new FileStream(f.FullName, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) using (var r = new StreamReader(s)) text = r.ReadToEnd();
                var m = AckRx.Matches(text); if (m.Count > 0) return m[^1].Value;
            }
        }
        catch { }
        return null;
    }

    public static bool AckDone()
    {
        try
        {
            if (!File.Exists(CitizenIni)) return false;
            string ini = File.ReadAllText(CitizenIni), line = AckLineFromLogs();
            return line != null ? ini.Contains(line) : AckRx.IsMatch(ini);
        }
        catch { return false; }
    }

    public static void WriteAck(string line)
    {
        if (!File.Exists(Path.Combine(BackupDir, "CitizenFX.ini"))) { Directory.CreateDirectory(BackupDir); File.Copy(CitizenIni, Path.Combine(BackupDir, "CitizenFX.ini")); }
        string t = File.ReadAllText(CitizenIni);
        t = Regex.Replace(t, @"(?m)^ReShade5=.*\r?\n?", "");
        var sec = new Regex(@"(?m)^\[Addons\][ \t]*\r?$");
        t = sec.IsMatch(t) ? sec.Replace(t, "[Addons]\r\n" + line, 1) : t.TrimEnd() + "\r\n\r\n[Addons]\r\n" + line + "\r\n";
        File.WriteAllText(CitizenIni, t);
    }

    // ---------------- instalare ----------------
    /// <summary>Instalează sau actualizează. Întoarce null dacă a mers, altfel mesajul de eroare pentru utilizator.</summary>
    public static async Task<string> InstallAsync(bool dev, IProgress<string> progress = null)
    {
        if (!CanUse) return Loc.T("sh.err.access");
        if (!FiveMFound) return Loc.T("sh.err.nofivem");
        if (FiveMRunning) return Loc.T("sh.err.running");
        if (!File.Exists(Bundled(dev))) return Loc.T("sh.err.bundle");
        try
        {
            Directory.CreateDirectory(Plugins); Directory.CreateDirectory(BackupDir);
            var old = State();
            var st = old ?? new InstallState();
            string dll = Path.Combine(Plugins, "dxgi.dll"), ini = Path.Combine(Plugins, "ReShade.ini");

            progress?.Report(Loc.T("sh.prog.download"));
            byte[] exe;
            using (var http = new HttpClient { Timeout = TimeSpan.FromMinutes(3) })
            {
                http.DefaultRequestHeaders.UserAgent.ParseAdd("Mozilla/5.0 CONSTA-Optimise");
                exe = await http.GetByteArrayAsync(ReShadeUrl);
            }
            if (!Convert.ToHexString(SHA256.HashData(exe)).Equals(ReShadeSha, StringComparison.OrdinalIgnoreCase)) return Loc.T("sh.err.hash");
            byte[] reshade = ExtractReShade(exe);
            if (reshade == null) return Loc.T("sh.err.extract");

            progress?.Report(Loc.T("sh.prog.copy"));
            if (File.Exists(dll) && !File.ReadAllBytes(dll).AsSpan().SequenceEqual(reshade))
            {
                if (old == null || old.Dxgi != "nou")
                {
                    string bk = Path.Combine(BackupDir, "dxgi.dll");
                    if (!File.Exists(bk)) File.Copy(dll, bk);
                    st.Dxgi = "inlocuit";
                }
            }
            else if (File.Exists(dll) && old == null) st.Dxgi = "pastrat";
            File.WriteAllBytes(dll, reshade);
            if (File.Exists(ini)) { if (old == null) st.Ini = "pastrat"; }
            else File.WriteAllText(ini, "[OVERLAY]\r\nTutorialProgress=4\r\n", Encoding.ASCII);
            File.Copy(Bundled(dev), Path.Combine(Plugins, AddonName), true);
            st.Dev = dev; st.Version = AppConfig.VersionText; st.Date = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            SaveState(st);
            SyncKey();
            Debug.WriteLine($"shaders: instalat (dev={dev}, dxgi={st.Dxgi})");
            return null;
        }
        catch (UnauthorizedAccessException) { return Loc.T("sh.err.denied"); }
        catch (HttpRequestException) { return Loc.T("sh.err.net"); }
        catch (TaskCanceledException) { return Loc.T("sh.err.net"); }
        catch (Exception ex) { Debug.WriteLine("shaders install: " + ex); return Loc.F("sh.err.other", ex.Message); }
    }

    /// <summary>Instalatorul ReShade are o arhivă zip lipită la final; din ea luăm ReShade64.dll.</summary>
    private static byte[] ExtractReShade(byte[] exe)
    {
        for (int at = 0; at < exe.Length - 4; at++)
        {
            if (exe[at] != 0x50 || exe[at + 1] != 0x4B || exe[at + 2] != 3 || exe[at + 3] != 4) continue;
            try
            {
                using var zip = new ZipArchive(new MemoryStream(exe, at, exe.Length - at, false), ZipArchiveMode.Read);
                var e = zip.GetEntry("ReShade64.dll"); if (e == null) continue;
                using var s = e.Open(); using var m = new MemoryStream(); s.CopyTo(m); return m.ToArray();
            }
            catch { }
        }
        return null;
    }

    public static string Uninstall()
    {
        if (FiveMRunning) return Loc.T("sh.err.running");
        try
        {
            var st = State();
            foreach (var n in new[] { AddonName, KeyName, "consta-shaders.ini", "consta-fxmap.txt" }) { var p = Path.Combine(Plugins, n); if (File.Exists(p)) File.Delete(p); }
            string dll = Path.Combine(Plugins, "dxgi.dll");
            if (st?.Dxgi == "nou" && File.Exists(dll)) File.Delete(dll);
            else if (st?.Dxgi == "inlocuit" && File.Exists(Path.Combine(BackupDir, "dxgi.dll"))) File.Copy(Path.Combine(BackupDir, "dxgi.dll"), dll, true);
            if (st?.Ini == "nou") { var p = Path.Combine(Plugins, "ReShade.ini"); if (File.Exists(p)) File.Delete(p); }
            if (File.Exists(StateFile)) File.Delete(StateFile);
            Debug.WriteLine("shaders: dezinstalat");
            return null;
        }
        catch (Exception ex) { return Loc.F("sh.err.other", ex.Message); }
    }
}
