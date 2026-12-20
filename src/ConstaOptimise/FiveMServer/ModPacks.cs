using System.IO;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace ConstaOptimise.FiveMServer;

/// <summary>O mașină dintr-un pachet mare (un folder de stream + folderul ei de meta-uri).</summary>
public sealed class PackCar
{
    public string Unit { get; set; }                 // numele folderului (ex. rs6)
    public string Brand { get; set; }                // marca (din [AUDI] -> audi)
    public List<string> Models { get; set; } = new();
    public List<string> StreamDirs { get; set; } = new();
    public string DataDir { get; set; }
    public long Bytes { get; set; }
    public List<string> Problems { get; set; } = new();
    public List<string> SkipFiles { get; set; } = new(); // fișiere prea mari, care nu sunt modelul principal
    public bool Selected { get; set; } = true;
    public string Label => $"{Brand.ToUpperInvariant()} · {string.Join(", ", Models)} · {Bytes / 1048576.0:0} MB" + (Problems.Count > 0 ? "  ·  " + string.Join("; ", Problems) : "");
}

/// <summary>Înregistrarea unei mașini într-o resursă făcută de aplicație (pentru /carcheck și „scoate stricatele”).</summary>
public sealed class ModCar
{
    public string Unit { get; set; }
    public List<string> Models { get; set; } = new();
}

/// <summary>
/// Pachete mari de mașini (ex. FiveM-Civ-Car-Pack): le analizează mașină cu mașină, te lasă să alegi,
/// le împarte pe mărci și poate scoate ulterior mașinile marcate „Stricată” în /carcheck.
/// </summary>
public static class ModPacks
{
    private static readonly Dictionary<string, string> MetaTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        ["handling.meta"] = "HANDLING_FILE", ["vehicles.meta"] = "VEHICLE_METADATA_FILE", ["carcols.meta"] = "CARCOLS_FILE",
        ["carvariations.meta"] = "VEHICLE_VARIATION_FILE", ["vehiclelayouts.meta"] = "VEHICLE_LAYOUTS_FILE", ["dlctext.meta"] = "DLCTEXT_FILE",
    };
    private const long Big = 16L * 1024 * 1024;

    /// <summary>Un folder e „pachet” dacă are mai multe vehicles.meta (câte unul pe mașină).</summary>
    public static bool IsPack(string root) =>
        Directory.EnumerateFiles(root, "vehicles.meta", SearchOption.AllDirectories).Take(6).Count() >= 6;

    public static List<PackCar> Analyze(string root)
    {
        var files = Directory.EnumerateFiles(root, "*", SearchOption.AllDirectories)
            .Where(f => f.EndsWith(".yft", StringComparison.OrdinalIgnoreCase) || f.EndsWith(".ytd", StringComparison.OrdinalIgnoreCase))
            .GroupBy(f => Path.GetFileName(f).ToLowerInvariant()).ToDictionary(g => g.Key, g => g.First());
        var cars = new List<PackCar>();
        foreach (var meta in Directory.EnumerateFiles(root, "vehicles.meta", SearchOption.AllDirectories))
        {
            string txt;
            try { txt = File.ReadAllText(meta); } catch { continue; }
            var items = Regex.Matches(txt, @"<modelName>\s*([^<\s]+)\s*</modelName>\s*<txdName>\s*([^<\s]+)\s*</txdName>", RegexOptions.IgnoreCase)
                .Select(m => (model: m.Groups[1].Value, txd: m.Groups[2].Value)).ToList();
            if (items.Count == 0) continue;
            var car = new PackCar { DataDir = Path.GetDirectoryName(meta), Unit = Path.GetFileName(Path.GetDirectoryName(meta)) };
            foreach (var (model, txd) in items)
            {
                car.Models.Add(model);
                files.TryGetValue(model.ToLowerInvariant() + ".yft", out var yft);
                files.TryGetValue(txd.ToLowerInvariant() + ".ytd", out var ytd);
                if (yft == null) car.Problems.Add($"lipsește modelul {model}.yft");
                if (ytd == null) car.Problems.Add($"lipsesc texturile {txd}.ytd");
                foreach (var f in new[] { yft, ytd }.Where(x => x != null))
                {
                    var d = Path.GetDirectoryName(f)!;
                    if (!car.StreamDirs.Contains(d)) car.StreamDirs.Add(d);
                }
            }
            // marca: folderul de tip [AUDI] de deasupra
            var probe = car.StreamDirs.FirstOrDefault() ?? car.DataDir;
            var brand = probe?.Split(Path.DirectorySeparatorChar).LastOrDefault(p => p.StartsWith("[") && p.EndsWith("]"));
            car.Brand = brand != null ? Regex.Replace(brand.Trim('[', ']').ToLowerInvariant(), "[^a-z0-9]+", "") : "pachet";
            if (car.Brand.Length == 0) car.Brand = "pachet";
            var main = items.SelectMany(i => new[] { i.model + ".yft", i.model + "_hi.yft", i.txd + ".ytd" }).Select(x => x.ToLowerInvariant()).ToHashSet();
            foreach (var d in car.StreamDirs)
                foreach (var f in Directory.EnumerateFiles(d))
                {
                    var len = new FileInfo(f).Length;
                    var fn = Path.GetFileName(f).ToLowerInvariant();
                    if (len > Big)
                    {
                        if (main.Contains(fn)) { car.Problems.Add($"{fn} are {len / 1048576} MB (prea mare)"); car.Selected = false; }
                        else { car.SkipFiles.Add(f); continue; }
                    }
                    car.Bytes += len;
                }
            if (car.SkipFiles.Count > 0) car.Problems.Add($"scot {car.SkipFiles.Count} piese prea mari (restul mașinii rămâne)");
            if (car.Problems.Any(p => p.StartsWith("lipse"))) car.Selected = false;
            cars.Add(car);
        }
        // aceeași mașină de două ori (variante): păstrăm prima
        return cars.GroupBy(c => string.Join(",", c.Models).ToLowerInvariant()).Select(g => g.First()).OrderBy(c => c.Brand).ThenBy(c => c.Unit).ToList();
    }

    /// <summary>Instalează mașinile alese, câte o resursă pe marcă.</summary>
    public static List<ModInfo> Install(List<PackCar> chosen, string packTitle, string source, Action<string> progress)
    {
        var made = new List<ModInfo>();
        var slug = Regex.Replace(packTitle.ToLowerInvariant(), "[^a-z0-9]+", "_").Trim('_');
        if (slug.Length > 18) slug = slug[..18].Trim('_');
        if (slug.Length == 0) slug = "pachet";
        foreach (var g in chosen.GroupBy(c => c.Brand))
        {
            var name = $"{slug}_{g.Key}";
            var dest = Path.Combine(ModInstaller.ModsDir, name);
            progress?.Invoke($"Copiez {g.Key.ToUpperInvariant()} ({g.Count()} mașini)...");
            Directory.CreateDirectory(dest);
            var info = ReadInfo(dest) ?? new ModInfo { Name = name, Title = $"{packTitle} · {g.Key.ToUpperInvariant()}", Kind = "vehicle", Source = source, Added = DateTime.Now };
            foreach (var car in g)
            {
                var unit = Regex.Replace(car.Unit.ToLowerInvariant(), "[^a-z0-9_]+", "_");
                foreach (var d in car.StreamDirs)
                    foreach (var f in Directory.EnumerateFiles(d))
                    {
                        if (car.SkipFiles.Contains(f)) continue;
                        Directory.CreateDirectory(Path.Combine(dest, "stream", unit));
                        File.Copy(f, Path.Combine(dest, "stream", unit, Path.GetFileName(f)), true);
                    }
                foreach (var f in Directory.EnumerateFiles(car.DataDir).Where(f => MetaTypes.ContainsKey(Path.GetFileName(f))))
                {
                    Directory.CreateDirectory(Path.Combine(dest, "data", unit));
                    File.Copy(f, Path.Combine(dest, "data", unit, Path.GetFileName(f)), true);
                }
                info.Cars.RemoveAll(c => c.Unit == unit);
                info.Cars.Add(new ModCar { Unit = unit, Models = car.Models });
                foreach (var p in car.Problems) info.Notes.Add($"{car.Unit}: {p}");
            }
            Finish(dest, info);
            ModInstaller.Enable(name, true);
            made.Add(info);
        }
        return made;
    }

    /// <summary>Scoate mașinile marcate „Stricată” în /carcheck (carcheck.json din consta_rpg).</summary>
    public static (int removed, List<string> models) RemoveBroken()
    {
        var file = Path.Combine(ServerManager.Resources, "[consta]", "consta_rpg", "carcheck.json");
        if (!File.Exists(file)) return (0, new());
        var bad = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        try
        {
            using var doc = JsonDocument.Parse(File.ReadAllText(file));
            foreach (var p in doc.RootElement.EnumerateObject())
                if (p.Value.ValueKind == JsonValueKind.Object && p.Value.TryGetProperty("mark", out var m) && m.GetString() == "bad") bad.Add(p.Name);
        }
        catch { return (0, new()); }
        var removed = new List<string>();
        if (!Directory.Exists(ModInstaller.ModsDir)) return (0, removed);
        foreach (var dir in Directory.GetDirectories(ModInstaller.ModsDir))
        {
            var info = ReadInfo(dir);
            if (info == null || info.Kind != "vehicle") continue;
            bool changed = false;
            if (info.Cars.Count > 0)
            {
                foreach (var car in info.Cars.Where(c => c.Models.Any(bad.Contains)).ToList())
                {
                    TryDelete(Path.Combine(dir, "stream", car.Unit));
                    TryDelete(Path.Combine(dir, "data", car.Unit));
                    info.Cars.Remove(car);
                    removed.AddRange(car.Models);
                    changed = true;
                }
                if (changed)
                {
                    if (info.Cars.Count == 0) { ModInstaller.Delete(Path.GetFileName(dir)); continue; }
                    Finish(dir, info);
                    if (ServerManager.IsRunning) { ServerManager.Send("refresh"); ServerManager.Send("restart " + Path.GetFileName(dir)); }
                }
            }
            else if (info.Models.Count > 0 && info.Models.All(bad.Contains))
            {
                // un mod cu o singură mașină: îl oprim (nu-l ștergem, poate vrei să-l repari)
                ModInstaller.Enable(Path.GetFileName(dir), false);
                removed.AddRange(info.Models);
            }
        }
        return (removed.Count, removed);
    }

    private static void TryDelete(string d) { try { if (Directory.Exists(d)) Directory.Delete(d, true); } catch { } }

    private static ModInfo ReadInfo(string dir)
    {
        try { var p = Path.Combine(dir, "consta-mod.json"); return File.Exists(p) ? JsonSerializer.Deserialize<ModInfo>(File.ReadAllText(p)) : null; } catch { return null; }
    }

    /// <summary>Rescrie fxmanifest.lua și consta-mod.json după ce s-a schimbat ce e în resursă.</summary>
    private static void Finish(string dest, ModInfo info)
    {
        var sb = new StringBuilder();
        sb.AppendLine("-- Resursă făcută de CONSTA Optimise din: " + info.Source);
        sb.AppendLine("fx_version 'cerulean'");
        sb.AppendLine("game 'gta5'");
        sb.AppendLine("lua54 'yes'");
        sb.AppendLine($"description '{(info.Title ?? "").Replace("'", "")}'");
        sb.AppendLine();
        sb.AppendLine("files {");
        sb.AppendLine("    'data/**/*.meta',");
        sb.AppendLine("}");
        sb.AppendLine();
        var dataDir = Path.Combine(dest, "data");
        if (Directory.Exists(dataDir))
            foreach (var f in Directory.EnumerateFiles(dataDir, "*.meta", SearchOption.AllDirectories).OrderBy(x => x))
                if (MetaTypes.TryGetValue(Path.GetFileName(f), out var t))
                    sb.AppendLine($"data_file '{t}' '{Path.GetRelativePath(dest, f).Replace('\\', '/')}'");
        File.WriteAllText(Path.Combine(dest, "fxmanifest.lua"), sb.ToString(), new UTF8Encoding(false));
        info.Models = info.Cars.SelectMany(c => c.Models).Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(x => x).ToList();
        info.Bytes = Directory.EnumerateFiles(dest, "*", SearchOption.AllDirectories).Sum(f => new FileInfo(f).Length);
        info.Notes = info.Notes.Distinct().Take(40).ToList();
        File.WriteAllText(Path.Combine(dest, "consta-mod.json"), JsonSerializer.Serialize(info, new JsonSerializerOptions { WriteIndented = true }), new UTF8Encoding(false));
    }
}
