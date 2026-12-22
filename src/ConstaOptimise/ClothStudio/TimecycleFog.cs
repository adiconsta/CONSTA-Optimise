using System.IO;
using System.Text.Json;
using System.Text.RegularExpressions;
using ConstaOptimise.Core;
using ConstaOptimise.Services;
#if CLOTH_GTA
using CodeWalker.GameFiles;
#endif

namespace ConstaOptimise.ClothStudio;

/// <summary>
/// „Fără ceață” din fișierele de vreme ale jocului (timecycle w_*.xml), ca pachetele „No Fog”: citește originalele din GTA V-ul utilizatorului,
/// pune densitatea ceții și a pâclei pe zero și le scrie în FiveM.app\citizen\common\data\timecycle (FiveM le citește de acolo în locul celor din joc).
/// Ce era deja acolo (alt pachet grafic) se păstrează în consta-backup și se pune la loc la „Pune ceața înapoi”. Cere repornirea FiveM.
/// </summary>
public static class TimecycleFog
{
    private static readonly string[] Vars = { "fog_density", "fog_haze_density" }; // valorile pe care le înmulțim cu „ceața rămasă”
    private static string TargetDir => Path.Combine(FiveMService.AppDir, "citizen", "common", "data", "timecycle");
    private static string BackupDir => Path.Combine(FiveMService.AppDir, "consta-backup", "timecycle");
    private static string StateFile => Path.Combine(FiveMService.AppDir, "consta-backup", "ceata-fisiere.json");

    private sealed class State { public List<string> Written { get; set; } = new(); public List<string> Backed { get; set; } = new(); public int Left { get; set; } }
    private static State Load() { try { return File.Exists(StateFile) ? JsonSerializer.Deserialize<State>(File.ReadAllText(StateFile)) : null; } catch { return null; } }
    public static bool Active => Load()?.Written.Count > 0;

    public static Task<string> ApplyAsync(float left, IProgress<string> progress) => Task.Run(() => Apply(left, progress));

    private static string Apply(float left, IProgress<string> progress)
    {
#if CLOTH_GTA
        if (ShadersService.FiveMRunning) return Loc.T("sh.err.running");
        if (!ShadersService.FiveMFound) return Loc.T("sh.err.nofivem");
        string dir = FiveMService.GtaDir;
        if (string.IsNullOrEmpty(dir) || !File.Exists(Path.Combine(dir, "GTA5.exe"))) return "Nu găsesc GTA V Legacy (GTA5.exe).";
        Remove(); // pornim mereu de la originale
        progress?.Report("Citesc fișierele de vreme din GTA…");
        GTA5Keys.LoadFromPath(dir, false, null);
        var rpf = new RpfManager(); rpf.Init(dir, false, _ => { }, _ => { }, rootOnly: false, buildIndex: false);
        var files = new Dictionary<string, (byte[] data, bool update)>(StringComparer.OrdinalIgnoreCase);
        foreach (var arch in rpf.AllRpfs)
        {
            if (arch.AllEntries == null || arch.Path.Contains("dlcpacks", StringComparison.OrdinalIgnoreCase)) continue;
            foreach (var e in arch.AllEntries)
            {
                if (e is not RpfFileEntry fe) continue;
                string p = e.Path.Replace('/', '\\').ToLowerInvariant();
                if (!p.Contains("\\data\\timecycle\\w_") || !p.EndsWith(".xml")) continue;
                bool upd = p.StartsWith("update"); string name = Path.GetFileName(p);
                if (files.TryGetValue(name, out var have) && have.update && !upd) continue; // update.rpf are prioritate
                var data = fe.File.ExtractFile(fe); if (data != null) files[name] = (data, upd);
            }
        }
        if (files.Count == 0) return "Nu am găsit fișierele de vreme în GTA.";
        Directory.CreateDirectory(TargetDir); Directory.CreateDirectory(BackupDir);
        var st = new State { Left = (int)Math.Round(left * 100) };
        foreach (var (name, f) in files)
        {
            string text = System.Text.Encoding.UTF8.GetString(f.data);
            foreach (var v in Vars)
                text = Regex.Replace(text, $@"<{v}>([^<]*)</{v}>", m => $"<{v}>" + string.Join(" ", m.Groups[1].Value.Split(' ', StringSplitOptions.RemoveEmptyEntries)
                    .Select(x => float.TryParse(x, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var n) ? (n * left).ToString("0.0000", System.Globalization.CultureInfo.InvariantCulture) : x)) + $"</{v}>");
            string target = Path.Combine(TargetDir, name);
            if (File.Exists(target)) { File.Copy(target, Path.Combine(BackupDir, name), true); st.Backed.Add(name); }
            File.WriteAllText(target, text); st.Written.Add(name);
        }
        File.WriteAllText(StateFile, JsonSerializer.Serialize(st));
        progress?.Report($"Gata: {st.Written.Count} fișiere de vreme.");
        return null;
#else
        return "Build-ul ăsta nu are cititorul GTA.";
#endif
    }

    /// <summary>Scoate fișierele noastre și pune la loc ce era înainte.</summary>
    public static string Remove()
    {
        var st = Load(); if (st == null) return null;
        if (ShadersService.FiveMRunning) return Loc.T("sh.err.running");
        foreach (var n in st.Written) { var p = Path.Combine(TargetDir, n); if (File.Exists(p)) File.Delete(p); }
        foreach (var n in st.Backed) { var b = Path.Combine(BackupDir, n); if (File.Exists(b)) File.Copy(b, Path.Combine(TargetDir, n), true); }
        File.Delete(StateFile);
        return null;
    }
}
