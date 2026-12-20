using System.IO;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using SharpCompress.Archives;
using SharpCompress.Common;

namespace ConstaOptimise.FiveMServer;

/// <summary>Un mod instalat (citit din resources/[mods]/nume/consta-mod.json).</summary>
public sealed class ModInfo
{
    public string Name { get; set; }          // numele resursei (ensure nume)
    public string Title { get; set; }         // numele frumos, din fișierul descărcat
    public string Kind { get; set; }          // vehicle, map, script, replace, weapon, ped, mixed
    public List<string> Models { get; set; } = new();
    public string Source { get; set; }
    public DateTime Added { get; set; }
    public long Bytes { get; set; }
    public List<string> Notes { get; set; } = new();
    public bool Enabled { get; set; } = true;
    public bool Managed { get; set; } = true;  // false = folder pus de mână, fără consta-mod.json
    public List<ModCar> Cars { get; set; } = new(); // mașinile pe foldere (doar la pachetele împărțite pe mărci)
    public List<ModCloth> Clothes { get; set; } = new(); // hainele add-on (Kind = clothes)
}

public sealed class ModResult
{
    public bool Ok { get; init; }
    public string Message { get; init; }
    public ModInfo Mod { get; init; }
}

/// <summary>
/// Instalează mod-uri de pe gta5-mods.com (sau alte site-uri) pe serverul FiveM:
/// arhive .zip / .rar / .7z / .oiv, un dlc.rpf, fișiere libere (.yft / .ytd / .ymap) sau resurse FiveM gata făcute.
/// Le transformă într-o resursă FiveM (stream + data_file), o pune în resources/[mods] și o pornește din server.cfg.
/// </summary>
public static class ModInstaller
{
    public static string ModsDir => Path.Combine(ServerManager.Resources, "[mods]");
    private const string InfoFile = "consta-mod.json";
    private static readonly JsonSerializerOptions Json = new() { WriteIndented = true };

    private static readonly HashSet<string> StreamExt = new(StringComparer.OrdinalIgnoreCase)
        { ".yft", ".ytd", ".ydr", ".ydd", ".ybn", ".ymap", ".ytyp", ".ycd", ".ypt", ".ynv", ".ynd", ".yld", ".ymt", ".yvr", ".ywr", ".ysc", ".ymf" };
    internal static readonly HashSet<string> ArchiveExt = new(StringComparer.OrdinalIgnoreCase) { ".zip", ".rar", ".7z", ".oiv", ".tar", ".gz" };
    private static readonly HashSet<string> SpOnlyExt = new(StringComparer.OrdinalIgnoreCase) { ".asi", ".dll", ".exe" };

    // meta-urile cunoscute și tipul lor data_file din FiveM
    private static readonly Dictionary<string, string> MetaTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        ["handling.meta"] = "HANDLING_FILE",
        ["vehicles.meta"] = "VEHICLE_METADATA_FILE",
        ["carcols.meta"] = "CARCOLS_FILE",
        ["carvariations.meta"] = "VEHICLE_VARIATION_FILE",
        ["vehiclelayouts.meta"] = "VEHICLE_LAYOUTS_FILE",
        ["dlctext.meta"] = "DLCTEXT_FILE",
        ["weapons.meta"] = "WEAPONINFO_FILE",
        ["weaponarchetypes.meta"] = "WEAPON_METADATA_FILE",
        ["weaponanimations.meta"] = "WEAPON_ANIMATIONS_FILE",
        ["loadouts.meta"] = "LOADOUTS_FILE",
        ["weaponcomponents.meta"] = "WEAPONCOMPONENTSINFO_FILE",
        ["peds.meta"] = "PED_METADATA_FILE",
        ["pedpersonality.meta"] = "PED_PERSONALITY_FILE",
        ["contentunlocks.meta"] = "CONTENT_UNLOCKING_META_FILE",
        ["explosion.meta"] = "EXPLOSION_INFO_FILE",
    };

    // ---------------- lista ----------------
    public static List<ModInfo> List()
    {
        var list = new List<ModInfo>();
        if (!Directory.Exists(ModsDir)) return list;
        var cfg = File.Exists(ServerManager.Cfg) ? File.ReadAllLines(ServerManager.Cfg) : Array.Empty<string>();
        foreach (var dir in Directory.GetDirectories(ModsDir))
        {
            var name = Path.GetFileName(dir);
            if (!File.Exists(Path.Combine(dir, "fxmanifest.lua")) && !File.Exists(Path.Combine(dir, "__resource.lua"))) continue;
            ModInfo m = null;
            try { var p = Path.Combine(dir, InfoFile); if (File.Exists(p)) m = JsonSerializer.Deserialize<ModInfo>(File.ReadAllText(p)); } catch { }
            m ??= new ModInfo { Name = name, Title = name, Kind = "script", Managed = false, Added = Directory.GetCreationTime(dir) };
            // un pachet de haine pus de mână în [mods]: îl arătăm la Haine, cu ID-urile lui
            if (!m.Managed && m.Kind == "script")
                try { if (ClothesInstaller.HasClothes(dir)) { m.Kind = "clothes"; m.Clothes = ClothesInstaller.Parse(dir); } } catch { }
            m.Name = name;
            m.Enabled = cfg.Any(l => Regex.IsMatch(l.Trim(), @"^(ensure|start)\s+" + Regex.Escape(name) + @"\s*$", RegexOptions.IgnoreCase));
            if (m.Bytes == 0) { try { m.Bytes = Directory.EnumerateFiles(dir, "*", SearchOption.AllDirectories).Sum(f => new FileInfo(f).Length); } catch { } }
            list.Add(m);
        }
        return list.OrderByDescending(m => m.Added).ToList();
    }

    // ---------------- instalare ----------------
    /// <summary>Alegerea mașinilor dintr-un pachet mare (o pune pagina; întoarce null = anulat).</summary>
    public static Func<List<PackCar>, List<PackCar>> ChoosePackCars { get; set; }

    public static ModResult Install(string path, Action<string> progress = null)
    {
        progress ??= _ => { };
        var work = Path.Combine(ServerManager.Root, "tmp", "mod-" + Guid.NewGuid().ToString("N")[..8]);
        try
        {
            Directory.CreateDirectory(work);
            var title = CleanTitle(Path.GetFileNameWithoutExtension(path.TrimEnd('\\', '/')));
            var src = Path.Combine(work, "src");
            Directory.CreateDirectory(src);

            // 1. scoatem tot din arhivă / copiem
            progress("Dezarhivez " + Path.GetFileName(path) + "...");
            if (Directory.Exists(path)) CopyDir(path, Path.Combine(src, Path.GetFileName(path.TrimEnd('\\', '/'))));
            else if (ArchiveExt.Contains(Path.GetExtension(path))) ExtractArchive(path, src);
            else File.Copy(path, Path.Combine(src, Path.GetFileName(path)));
            // arhive în arhivă (des întâlnit: zip cu un rar înăuntru)
            for (int round = 0; round < 2; round++)
                foreach (var a in Directory.EnumerateFiles(src, "*", SearchOption.AllDirectories).Where(f => ArchiveExt.Contains(Path.GetExtension(f))).ToList())
                {
                    try { ExtractArchive(a, Path.Combine(Path.GetDirectoryName(a)!, Path.GetFileNameWithoutExtension(a) + "_x")); File.Delete(a); } catch { }
                }

            // haine: au secțiunea lor (ID-uri, nume, transformare din single player)
            if (ClothesInstaller.LooksLikeClothes(src))
                return new ModResult { Ok = false, Message = "Arhiva conține haine. Pune-o la tab-ul Haine (acolo primesc colecția și ID-urile lor)." };

            // 2. e deja o resursă FiveM? (multe mod-uri au și varianta FiveM în arhivă)
            var manifests = Directory.EnumerateFiles(src, "*", SearchOption.AllDirectories)
                .Where(f => Path.GetFileName(f).Equals("fxmanifest.lua", StringComparison.OrdinalIgnoreCase) || Path.GetFileName(f).Equals("__resource.lua", StringComparison.OrdinalIgnoreCase))
                .Select(Path.GetDirectoryName).Distinct()
                // doar cele de sus (nu resursele dintr-o resursă)
                .OrderBy(d => d!.Length).ToList();
            var tops = new List<string>();
            foreach (var d in manifests) if (!tops.Any(t => d!.StartsWith(t + Path.DirectorySeparatorChar))) tops.Add(d);
            // pachet mare de mașini (ex. FiveM-Civ-Car-Pack): alegi ce mașini vrei, se împarte pe mărci
            if (ModPacks.IsPack(src))
            {
                progress("Verific mașinile din pachet...");
                var cars = ModPacks.Analyze(src);
                if (cars.Count > 0)
                {
                    var chosen = ChoosePackCars != null ? ChoosePackCars(cars) : cars.Where(c => c.Selected).ToList();
                    if (chosen == null) return new ModResult { Ok = false, Message = "Ai anulat instalarea pachetului." };
                    if (chosen.Count == 0) return new ModResult { Ok = false, Message = "N-ai ales nicio mașină." };
                    var made = ModPacks.Install(chosen, title, Path.GetFileName(path), progress);
                    var bad = cars.Count(c => !c.Selected);
                    return new ModResult
                    {
                        Ok = true, Mod = made.LastOrDefault(),
                        Message = $"Am instalat {chosen.Count} mașini din {cars.Count}, împărțite în {made.Count} resurse (câte una pe marcă)." +
                                  (bad > 0 ? $" {bad} aveau probleme (fișiere lipsă sau prea mari)." : "") +
                                  " În joc, /carcheck ți le arată pe rând ca să marchezi ce e stricat.",
                    };
                }
            }
            if (tops.Count > 0) return InstallReady(tops!, title, path, progress);

            // 3. dlc.rpf și alte .rpf: le desfacem
            var notes = new List<string>();
            foreach (var rpf in Directory.EnumerateFiles(src, "*.rpf", SearchOption.AllDirectories).ToList())
            {
                progress("Desfac " + Path.GetFileName(rpf) + "...");
                try { RpfReader.ExtractAll(rpf, Path.Combine(Path.GetDirectoryName(rpf)!, Path.GetFileNameWithoutExtension(rpf) + "_rpf")); File.Delete(rpf); }
                catch (RpfReader.NotOpenException) { notes.Add(Path.GetFileName(rpf) + " e criptat pentru jocul original; caută pe pagina mod-ului varianta FiveM sau deschide-l în OpenIV și salvează-l ca OPEN."); }
                catch (Exception ex) { notes.Add(Path.GetFileName(rpf) + ": " + ex.Message); }
            }

            // 4. strângem fișierele utile
            progress("Construiesc resursa FiveM...");
            var all = Directory.EnumerateFiles(src, "*", SearchOption.AllDirectories).ToList();
            var streams = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase); // nume fișier -> cale
            var metas = new List<(string type, string file, string group)>();
            var audio = new List<string>();
            int dup = 0;
            bool spOnly = false, menyoo = false;
            foreach (var f in all.OrderBy(f => OptionalScore(f)).ThenBy(f => f.Length))
            {
                var ext = Path.GetExtension(f);
                var fn = Path.GetFileName(f);
                if (StreamExt.Contains(ext))
                {
                    if (streams.ContainsKey(fn)) { dup++; continue; }
                    streams[fn] = f;
                }
                else if (MetaTypes.TryGetValue(fn, out var t)) metas.Add((t, f, Path.GetFileName(Path.GetDirectoryName(f))!));
                else if (ext.Equals(".awc", StringComparison.OrdinalIgnoreCase) || fn.EndsWith(".rel", StringComparison.OrdinalIgnoreCase) || fn.EndsWith(".nametable", StringComparison.OrdinalIgnoreCase)) audio.Add(f);
                else if (SpOnlyExt.Contains(ext)) spOnly = true;
                else if (ext.Equals(".xml", StringComparison.OrdinalIgnoreCase) && IsMenyoo(f)) menyoo = true;
            }
            if (dup > 0) notes.Add($"{dup} fișiere aveau același nume (variante opționale); am păstrat varianta principală.");
            if (streams.Count == 0 && metas.Count == 0)
            {
                string why = menyoo ? "E o hartă Menyoo (.xml): FiveM nu o poate încărca direct. Caută varianta .ymap a hărții sau convertește-o cu CodeWalker."
                    : spOnly ? "E un mod de single player (script .asi / .dll pentru ScriptHookV). Mod-urile astea nu merg pe FiveM."
                    : notes.Count > 0 ? string.Join(" ", notes)
                    : "N-am găsit în arhivă fișiere de joc (.yft, .ytd, .ymap, .meta) sau o resursă FiveM.";
                return new ModResult { Ok = false, Message = why };
            }
            if (spOnly) notes.Add("Arhiva avea și fișiere de single player (.asi / .dll); pe FiveM nu se folosesc, le-am lăsat deoparte.");

            // 5. scriem resursa
            var name = UniqueName(title);
            var dest = Path.Combine(ModsDir, name);
            Directory.CreateDirectory(Path.Combine(dest, "stream"));
            long bytes = 0;
            foreach (var (fn, f) in streams)
            {
                File.Copy(f, Path.Combine(dest, "stream", fn), true);
                var len = new FileInfo(f).Length; bytes += len;
                if (len > 16L * 1024 * 1024 && (fn.EndsWith(".ytd", StringComparison.OrdinalIgnoreCase) || fn.EndsWith(".yft", StringComparison.OrdinalIgnoreCase)))
                    notes.Add($"{fn} are {len / 1048576} MB: FiveM îl marchează ca prea mare și poate da lag la încărcare. Caută o variantă optimizată (\"FiveM ready\" / \"lore friendly\").");
            }
            var lines = new List<string>();
            int gi = 0;
            var groups = new Dictionary<string, string>();
            foreach (var (type, f, group) in metas)
            {
                if (!groups.TryGetValue(Path.GetDirectoryName(f)!, out var g)) { g = $"{++gi:00}_{Slug(group)}"; groups[Path.GetDirectoryName(f)!] = g; }
                var rel = $"data/{g}/{Path.GetFileName(f)}";
                Directory.CreateDirectory(Path.Combine(dest, "data", g));
                File.Copy(f, Path.Combine(dest, "data", g, Path.GetFileName(f)), true);
                bytes += new FileInfo(f).Length;
                lines.Add($"data_file '{type}' '{rel}'");
            }
            foreach (var y in streams.Keys.Where(k => k.EndsWith(".ytyp", StringComparison.OrdinalIgnoreCase)))
                lines.Add($"data_file 'DLC_ITYP_REQUEST' 'stream/{y}'");
            // sunetul (motoare custom): .rel în audio/, .awc în audio/sfx/<pachet>/
            var audioLines = new List<string>();
            foreach (var a in audio)
            {
                var fn = Path.GetFileName(a);
                if (fn.EndsWith(".awc", StringComparison.OrdinalIgnoreCase))
                {
                    var pack = Path.GetFileName(Path.GetDirectoryName(a))!;
                    Directory.CreateDirectory(Path.Combine(dest, "audio", "sfx", pack));
                    File.Copy(a, Path.Combine(dest, "audio", "sfx", pack, fn), true);
                    var l = $"data_file 'AUDIO_WAVEPACK' 'audio/sfx/{pack}'";
                    if (!audioLines.Contains(l)) audioLines.Add(l);
                }
                else
                {
                    Directory.CreateDirectory(Path.Combine(dest, "audio"));
                    File.Copy(a, Path.Combine(dest, "audio", fn), true);
                    var m = Regex.Match(fn, @"^(.+?)\.dat(\d+)(\.nametable|\.rel)$", RegexOptions.IgnoreCase);
                    if (m.Success && m.Groups[3].Value.Equals(".rel", StringComparison.OrdinalIgnoreCase))
                    {
                        var typ = m.Groups[2].Value switch { "151" => "AUDIO_GAMEDATA", "54" => "AUDIO_SOUNDDATA", "10" => "AUDIO_SYNTHDATA", "4" => "AUDIO_SPEECHDATA", _ => null };
                        if (typ != null) audioLines.Add($"data_file '{typ}' 'audio/{m.Groups[1].Value}.dat'");
                    }
                }
                bytes += new FileInfo(a).Length;
            }
            lines.AddRange(audioLines);

            var models = new List<string>();
            foreach (var (type, f, _) in metas.Where(x => x.type == "VEHICLE_METADATA_FILE" || x.type == "PED_METADATA_FILE" || x.type == "WEAPONINFO_FILE"))
                try
                {
                    var txt = File.ReadAllText(f);
                    var rx = type == "WEAPONINFO_FILE" ? @"<Name>\s*(WEAPON_[A-Za-z0-9_]+)\s*</Name>"
                        : type == "PED_METADATA_FILE" ? @"<Name>\s*([A-Za-z0-9_]+)\s*</Name>"
                        : @"<modelName>\s*([A-Za-z0-9_]+)\s*</modelName>";
                    foreach (Match mm in Regex.Matches(txt, rx)) if (!models.Contains(mm.Groups[1].Value, StringComparer.OrdinalIgnoreCase)) models.Add(mm.Groups[1].Value);
                }
                catch { }

            bool hasMap = streams.Keys.Any(k => k.EndsWith(".ymap", StringComparison.OrdinalIgnoreCase));
            string kind = metas.Any(m => m.type == "VEHICLE_METADATA_FILE") ? "vehicle"
                : metas.Any(m => m.type == "WEAPONINFO_FILE") ? "weapon"
                : metas.Any(m => m.type == "PED_METADATA_FILE") ? "ped"
                : hasMap || streams.Keys.Any(k => k.EndsWith(".ytyp", StringComparison.OrdinalIgnoreCase)) ? "map"
                : "replace";
            if (kind == "replace") notes.Add("Mod de înlocuire: fișierele au numele unor modele din joc și le înlocuiesc pentru toți jucătorii (ex. adder.yft schimbă Adder-ul).");
            if (kind == "vehicle" && audio.Count == 0) notes.Add("Mașina folosește sunetul de motor din config-ul ei (dacă mod-ul are sunet separat, adaugă-l și pe el).");

            var sb = new StringBuilder();
            sb.AppendLine("-- Resursă făcută de CONSTA Optimise din: " + Path.GetFileName(path));
            sb.AppendLine("fx_version 'cerulean'");
            sb.AppendLine("game 'gta5'");
            sb.AppendLine("lua54 'yes'");
            sb.AppendLine($"description '{title.Replace("'", "")}'");
            if (hasMap) sb.AppendLine("this_is_a_map 'yes'");
            sb.AppendLine();
            sb.AppendLine("files {");
            if (metas.Count > 0) sb.AppendLine("    'data/**/*.meta',");
            if (audio.Count > 0) { sb.AppendLine("    'audio/*.rel',"); sb.AppendLine("    'audio/*.nametable',"); sb.AppendLine("    'audio/sfx/**/*.awc',"); }
            if (streams.Keys.Any(k => k.EndsWith(".ytyp", StringComparison.OrdinalIgnoreCase))) sb.AppendLine("    'stream/*.ytyp',");
            sb.AppendLine("}");
            sb.AppendLine();
            foreach (var l in lines) sb.AppendLine(l);
            File.WriteAllText(Path.Combine(dest, "fxmanifest.lua"), sb.ToString(), new UTF8Encoding(false));

            var info = new ModInfo { Name = name, Title = title, Kind = kind, Models = models, Source = Path.GetFileName(path), Added = DateTime.Now, Bytes = bytes, Notes = notes };
            Save(dest, info);
            Enable(name, true);
            ServerManager.Log($"mod {name} ({kind}) instalat din {Path.GetFileName(path)}");
            return new ModResult { Ok = true, Mod = info, Message = Done(info) };
        }
        catch (Exception ex)
        {
            ServerManager.Log("mod: " + ex);
            return new ModResult { Ok = false, Message = "Nu am putut instala mod-ul: " + ex.Message };
        }
        finally { try { Directory.Delete(work, true); } catch { } }
    }

    private static ModResult InstallReady(List<string> tops, string title, string path, Action<string> progress)
    {
        ModInfo last = null;
        var names = new List<string>();
        foreach (var dir in tops)
        {
            var folder = Path.GetFileName(dir);
            // resursa trebuie sa aiba un nume simplu; daca folderul se cheama "fivem" sau "resource", folosim titlul
            var baseName = Regex.IsMatch(folder ?? "", @"^(fivem|resource|stream|[0-9._-]+)$", RegexOptions.IgnoreCase) ? title : folder;
            var name = UniqueName(baseName);
            progress("Copiez resursa " + name + "...");
            var dest = Path.Combine(ModsDir, name);
            CopyDir(dir, dest);
            var txt = string.Join("\n", Directory.EnumerateFiles(dest, "*.meta", SearchOption.AllDirectories).Where(f => Path.GetFileName(f).Equals("vehicles.meta", StringComparison.OrdinalIgnoreCase)).Select(File.ReadAllText));
            var models = Regex.Matches(txt, @"<modelName>\s*([A-Za-z0-9_]+)\s*</modelName>").Select(m => m.Groups[1].Value).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            bool lua = Directory.EnumerateFiles(dest, "*.lua", SearchOption.AllDirectories).Count() > 1 || Directory.EnumerateFiles(dest, "*.js", SearchOption.AllDirectories).Any();
            bool map = Directory.EnumerateFiles(dest, "*.ymap", SearchOption.AllDirectories).Any();
            var kind = models.Count > 0 ? "vehicle" : lua ? "script" : map ? "map" : "mixed";
            var notes = new List<string>();
            if (lua) notes.Add("E un script FiveM: citește pagina lui, unele cer framework (ESX / QBCore) sau o bază de date și nu merg pe CONSTA RPG fără ele.");
            var bytes = Directory.EnumerateFiles(dest, "*", SearchOption.AllDirectories).Sum(f => new FileInfo(f).Length);
            last = new ModInfo { Name = name, Title = tops.Count > 1 ? folder : title, Kind = kind, Models = models, Source = Path.GetFileName(path), Added = DateTime.Now, Bytes = bytes, Notes = notes };
            Save(dest, last);
            Enable(name, true);
            names.Add(name);
        }
        ServerManager.Log("mod gata de FiveM instalat: " + string.Join(", ", names));
        return new ModResult { Ok = true, Mod = last, Message = names.Count > 1 ? $"Am instalat {names.Count} resurse: {string.Join(", ", names)}." : Done(last) };
    }

    private static string Done(ModInfo m)
    {
        var what = m.Kind switch { "vehicle" => "Mașina", "map" => "Harta", "weapon" => "Arma", "ped" => "Personajul", "script" => "Scriptul", "replace" => "Înlocuirea", _ => "Mod-ul" };
        var s = $"{what} „{m.Title}” e instalat{(m.Kind is "vehicle" or "weapon" or "replace" or "script" or "ped" ? "" : "ă")} și pornește cu serverul.";
        if (m.Kind == "vehicle" && m.Models.Count > 0) s += $" În joc: /car {m.Models[0]}" + (m.Models.Count > 1 ? $" (și încă {m.Models.Count - 1})" : "") + ".";
        if (ServerManager.IsRunning) s += " Serverul merge: am încărcat-o acum, intră din nou pe server ca s-o vezi.";
        return s;
    }

    // ---------------- pornit / oprit / șters ----------------
    public static void Enable(string name, bool on)
    {
        var cfg = ServerManager.Cfg;
        if (!File.Exists(cfg)) return;
        var lines = File.ReadAllLines(cfg).ToList();
        var rx = new Regex(@"^\s*#?\s*(ensure|start)\s+" + Regex.Escape(name) + @"\s*$", RegexOptions.IgnoreCase);
        int i = lines.FindIndex(l => rx.IsMatch(l));
        string line = (on ? "" : "# ") + "ensure " + name;
        if (i >= 0) lines[i] = line;
        else
        {
            if (!lines.Any(l => l.Contains("mod-uri adăugate din CONSTA Optimise"))) { lines.Add(""); lines.Add("# mod-uri adăugate din CONSTA Optimise (pagina Server FiveM › Mod-uri)"); }
            lines.Add(line);
        }
        File.WriteAllLines(cfg, lines, new UTF8Encoding(false));
        if (ServerManager.IsRunning)
        {
            ServerManager.Send("refresh");
            ServerManager.Send((on ? "ensure " : "stop ") + name);
        }
        var info = Path.Combine(ModsDir, name, InfoFile);
        try { if (File.Exists(info)) { var m = JsonSerializer.Deserialize<ModInfo>(File.ReadAllText(info)); m.Enabled = on; File.WriteAllText(info, JsonSerializer.Serialize(m, Json)); } } catch { }
    }

    public static void Delete(string name)
    {
        if (ServerManager.IsRunning) ServerManager.Send("stop " + name);
        var cfg = ServerManager.Cfg;
        if (File.Exists(cfg))
        {
            var rx = new Regex(@"^\s*#?\s*(ensure|start)\s+" + Regex.Escape(name) + @"\s*$", RegexOptions.IgnoreCase);
            File.WriteAllLines(cfg, File.ReadAllLines(cfg).Where(l => !rx.IsMatch(l)), new UTF8Encoding(false));
        }
        var dir = Path.Combine(ModsDir, name);
        if (Directory.Exists(dir) && Path.GetFullPath(dir).StartsWith(Path.GetFullPath(ModsDir) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            Directory.Delete(dir, true);
        ServerManager.Log("mod șters: " + name);
    }

    // ---------------- ajutoare ----------------
    internal static void ExtractArchive(string archive, string dest)
    {
        Directory.CreateDirectory(dest);
        var full = Path.GetFullPath(dest) + Path.DirectorySeparatorChar;
        using var a = ArchiveFactory.Open(archive);
        foreach (var e in a.Entries.Where(e => !e.IsDirectory))
        {
            var key = (e.Key ?? "").Replace('\\', '/').TrimStart('/');
            if (key.Length == 0) continue;
            var target = Path.GetFullPath(Path.Combine(dest, key));
            if (!target.StartsWith(full, StringComparison.OrdinalIgnoreCase)) continue; // fără căi în afara folderului
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            e.WriteToFile(target, new ExtractionOptions { Overwrite = true });
        }
    }

    // fișierele din foldere "optional", "alternative", "old" vin după cele principale
    private static int OptionalScore(string f)
    {
        var p = f.ToLowerInvariant();
        return Regex.IsMatch(p, @"[\\/](optional|optionals|alt|alternative|alternate|extras?|old|legacy|lod|hi ?res|4k|unlocked)[^\\/]*[\\/]") ? 1 : 0;
    }

    private static bool IsMenyoo(string f)
    {
        try { using var r = new StreamReader(f); var head = new char[600]; int n = r.Read(head, 0, head.Length); var s = new string(head, 0, n); return s.Contains("SpoonerPlacements") || s.Contains("<Placement"); }
        catch { return false; }
    }

    internal static string CleanTitle(string t)
    {
        t = Regex.Replace(t, @"[_\-.]+", " ");
        t = Regex.Replace(t, @"\b(v ?\d+(\.\d+)*|fivem|add ?on|replace|addon|lods?|tuning|ready)\b", " ", RegexOptions.IgnoreCase);
        t = Regex.Replace(t, @"\s+", " ").Trim();
        return t.Length == 0 ? "mod" : t;
    }

    private static string Slug(string s)
    {
        s = Regex.Replace((s ?? "").ToLowerInvariant(), @"[^a-z0-9]+", "_").Trim('_');
        if (s.Length > 32) s = s[..32].Trim('_');
        return s.Length == 0 ? "mod" : s;
    }

    internal static string UniqueName(string title)
    {
        var baseName = Slug(title);
        if (char.IsDigit(baseName[0])) baseName = "m_" + baseName;
        Directory.CreateDirectory(ModsDir);
        var name = baseName;
        for (int i = 2; Directory.Exists(Path.Combine(ModsDir, name)) || Directory.Exists(Path.Combine(ServerManager.Resources, "[consta]", name)); i++) name = baseName + "_" + i;
        return name;
    }

    internal static void Save(string dir, ModInfo m) => File.WriteAllText(Path.Combine(dir, InfoFile), JsonSerializer.Serialize(m, Json), new UTF8Encoding(false));

    internal static void CopyDir(string from, string to)
    {
        Directory.CreateDirectory(to);
        foreach (var f in Directory.GetFiles(from)) File.Copy(f, Path.Combine(to, Path.GetFileName(f)), true);
        foreach (var d in Directory.GetDirectories(from)) CopyDir(d, Path.Combine(to, Path.GetFileName(d)));
    }
}
