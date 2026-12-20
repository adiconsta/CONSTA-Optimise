using System.IO;
using System.Text;
using System.Text.RegularExpressions;

namespace ConstaOptimise.FiveMServer;

/// <summary>O haină dintr-un pachet add-on: colecția + numărul ei în colecție (ID-ul care nu se schimbă).</summary>
public sealed class ModCloth
{
    public string G { get; set; }            // m / f
    public string Slot { get; set; }         // „11” (componentă) sau „p0” (prop)
    public int Local { get; set; }           // numărul în colecție
    public int Tex { get; set; }             // câte culori are
    public string Collection { get; set; }   // ex. mp_m_cs_geci
    public string Label { get; set; }        // numele dat de tine (apare în /personaj și /haineid)
    public string Key => Slot + ":" + Local;
    public string SlotName => ClothesInstaller.SlotName(Slot);
    public string DefaultLabel => $"{SlotName} {Local + 1}";
}

/// <summary>
/// Instalează pachete de haine (de pe gta5-mods): add-on FiveM gata făcute (fișiere cu „^”) sau mod-uri de
/// single player care înlocuiesc haine (le transformă în add-on, cu colecția lor, prin AddonBuilder din Cloth Studio).
/// </summary>
public static class ClothesInstaller
{
    private static readonly Dictionary<string, int> Comps = new(StringComparer.OrdinalIgnoreCase)
    {
        ["head"] = 0, ["berd"] = 1, ["hair"] = 2, ["uppr"] = 3, ["lowr"] = 4, ["hand"] = 5, ["feet"] = 6, ["teef"] = 7, ["accs"] = 8, ["task"] = 9, ["decl"] = 10, ["jbib"] = 11,
    };
    private static readonly Dictionary<string, int> Props = new(StringComparer.OrdinalIgnoreCase)
    {
        ["head"] = 0, ["eyes"] = 1, ["ears"] = 2, ["mouth"] = 3, ["lhand"] = 4, ["rhand"] = 5, ["lwrist"] = 6, ["rwrist"] = 7, ["hip"] = 8, ["lfoot"] = 9, ["rfoot"] = 10,
    };
    private static readonly Regex CompYdd = new(@"^mp_(?<g>[mf])_freemode_01_(?<coll>[^\^]+)\^(?<c>[a-z]+)_(?<n>\d{3})_(?<s>[ur])\.ydd$", RegexOptions.IgnoreCase);
    private static readonly Regex CompYtd = new(@"^mp_(?<g>[mf])_freemode_01_(?<coll>[^\^]+)\^(?<c>[a-z]+)_diff_(?<n>\d{3})_(?<v>[a-z])_", RegexOptions.IgnoreCase);
    private static readonly Regex PropYdd = new(@"^mp_(?<g>[mf])_freemode_01_p_(?<coll>[^\^]+)\^p_(?<p>[a-z]+)_(?<n>\d{3})\.ydd$", RegexOptions.IgnoreCase);
    private static readonly Regex PropYtd = new(@"^mp_(?<g>[mf])_freemode_01_p_(?<coll>[^\^]+)\^p_(?<p>[a-z]+)_diff_(?<n>\d{3})_(?<v>[a-z])", RegexOptions.IgnoreCase);
    private static readonly Regex RepYdd = new(@"^(?<c>[a-z]+)_(?<n>\d{3})_[ur]\.ydd$", RegexOptions.IgnoreCase);
    private static readonly Regex RepProp = new(@"^p_[a-z]+_\d{3}\.ydd$", RegexOptions.IgnoreCase);

    public static string SlotName(string slot) => slot switch
    {
        "1" => "Mască", "3" => "Brațe", "4" => "Pantaloni", "5" => "Rucsac", "6" => "Pantofi", "7" => "Lanț", "8" => "Sub geacă",
        "9" => "Vestă", "10" => "Abțibild", "11" => "Geacă / tricou", "2" => "Păr", "0" => "Cap",
        "p0" => "Pălărie", "p1" => "Ochelari", "p2" => "Cercei", "p6" => "Ceas", "p7" => "Brățară",
        _ => slot.StartsWith('p') ? "Accesoriu " + slot[1..] : "Componenta " + slot,
    };

    /// <summary>Hainele dintr-o resursă (după numele fișierelor din stream).</summary>
    public static List<ModCloth> Parse(string dir)
    {
        var files = Directory.EnumerateFiles(dir, "*", SearchOption.AllDirectories).Select(Path.GetFileName).ToList();
        var tex = new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase);
        foreach (var f in files)
        {
            var m = PropYtd.Match(f);
            string key = null;
            if (m.Success && Props.TryGetValue(m.Groups["p"].Value, out var pi)) key = $"{m.Groups["g"].Value}|{m.Groups["coll"].Value}|p{pi}|{int.Parse(m.Groups["n"].Value)}";
            else if ((m = CompYtd.Match(f)).Success && Comps.TryGetValue(m.Groups["c"].Value, out var ci)) key = $"{m.Groups["g"].Value}|{m.Groups["coll"].Value}|{ci}|{int.Parse(m.Groups["n"].Value)}";
            if (key == null) continue;
            if (!tex.TryGetValue(key, out var set)) tex[key] = set = new();
            set.Add(m.Groups["v"].Value.ToLowerInvariant());
        }
        var list = new List<ModCloth>();
        foreach (var f in files)
        {
            var m = PropYdd.Match(f);
            if (m.Success && Props.TryGetValue(m.Groups["p"].Value, out var pi))
                Add(m, "p" + pi);
            else if ((m = CompYdd.Match(f)).Success && Comps.TryGetValue(m.Groups["c"].Value, out var ci))
                Add(m, ci.ToString());
        }
        return list.OrderBy(c => c.G).ThenBy(c => c.Collection).ThenBy(c => c.Slot.StartsWith('p') ? 100 + int.Parse(c.Slot[1..]) : int.Parse(c.Slot)).ThenBy(c => c.Local).ToList();

        void Add(Match m, string slot)
        {
            var g = m.Groups["g"].Value.ToLowerInvariant();
            var coll = m.Groups["coll"].Value.ToLowerInvariant();
            var n = int.Parse(m.Groups["n"].Value);
            if (list.Any(c => c.G == g && c.Collection == coll && c.Slot == slot && c.Local == n)) return;
            tex.TryGetValue($"{g}|{coll}|{slot}|{n}", out var t);
            list.Add(new ModCloth { G = g, Slot = slot, Local = n, Tex = Math.Max(1, t?.Count ?? 1), Collection = coll });
        }
    }

    /// <summary>Arhiva are haine (add-on sau de single player) și nimic altceva important (mașini, hărți)?</summary>
    public static bool LooksLikeClothes(string dir)
    {
        var files = Directory.EnumerateFiles(dir, "*", SearchOption.AllDirectories).Select(Path.GetFileName).ToList();
        if (files.Any(f => f.EndsWith(".yft", StringComparison.OrdinalIgnoreCase) || f.EndsWith(".ymap", StringComparison.OrdinalIgnoreCase))) return false;
        return files.Any(f => CompYdd.IsMatch(f) || PropYdd.IsMatch(f) || (RepYdd.Match(f) is { Success: true } m && Comps.ContainsKey(m.Groups["c"].Value) && m.Groups["c"].Value != "head" && m.Groups["c"].Value != "hair"));
    }

    public static bool HasClothes(string dir) =>
        Directory.EnumerateFiles(dir, "*.ydd", SearchOption.AllDirectories).Any(f => { var n = Path.GetFileName(f); return CompYdd.IsMatch(n) || PropYdd.IsMatch(n); });

    /// <param name="gender">„m”, „f” sau null (după numele folderelor)</param>
    public static ModResult Install(string path, string gender, Action<string> progress = null)
    {
        progress ??= _ => { };
        var work = Path.Combine(ServerManager.Root, "tmp", "haine-" + Guid.NewGuid().ToString("N")[..8]);
        try
        {
            Directory.CreateDirectory(work);
            var title = ModInstaller.CleanTitle(Path.GetFileNameWithoutExtension(path.TrimEnd('\\', '/')));
            var src = Path.Combine(work, "src");
            Directory.CreateDirectory(src);
            progress("Dezarhivez " + Path.GetFileName(path) + "...");
            if (Directory.Exists(path)) ModInstaller.CopyDir(path, Path.Combine(src, Path.GetFileName(path.TrimEnd('\\', '/'))));
            else if (ModInstaller.ArchiveExt.Contains(Path.GetExtension(path))) ModInstaller.ExtractArchive(path, src);
            else File.Copy(path, Path.Combine(src, Path.GetFileName(path)));
            for (int round = 0; round < 2; round++)
                foreach (var a in Directory.EnumerateFiles(src, "*", SearchOption.AllDirectories).Where(f => ModInstaller.ArchiveExt.Contains(Path.GetExtension(f))).ToList())
                    try { ModInstaller.ExtractArchive(a, Path.Combine(Path.GetDirectoryName(a)!, Path.GetFileNameWithoutExtension(a) + "_x")); File.Delete(a); } catch { }
            var notes = new List<string>();
            foreach (var rpf in Directory.EnumerateFiles(src, "*.rpf", SearchOption.AllDirectories).ToList())
            {
                progress("Desfac " + Path.GetFileName(rpf) + "...");
                try { RpfReader.ExtractAll(rpf, Path.Combine(Path.GetDirectoryName(rpf)!, Path.GetFileNameWithoutExtension(rpf) + "_rpf")); File.Delete(rpf); }
                catch (RpfReader.NotOpenException) { notes.Add(Path.GetFileName(rpf) + " e criptat; deschide-l în OpenIV și salvează-l ca OPEN."); }
                catch (Exception ex) { notes.Add(Path.GetFileName(rpf) + ": " + ex.Message); }
            }

            var name = ModInstaller.UniqueName("haine_" + title);
            var dest = Path.Combine(ModInstaller.ModsDir, name);
            string how;
            if (HasClothes(src))
            {
                progress("Copiez hainele add-on...");
                how = "add-on FiveM";
                CopyReady(src, dest, title, notes);
            }
            else
            {
#if CLOTH_GTA
                bool rep = Directory.EnumerateFiles(src, "*.ydd", SearchOption.AllDirectories).Any(f => RepYdd.IsMatch(Path.GetFileName(f)) && Comps.ContainsKey(RepYdd.Match(Path.GetFileName(f)).Groups["c"].Value));
                if (!rep)
                    return new ModResult { Ok = false, Message = Directory.EnumerateFiles(src, "*.ydd", SearchOption.AllDirectories).Any(f => RepProp.IsMatch(Path.GetFileName(f)))
                        ? "Pachetul are doar accesorii (pălării, ochelari) de single player. Pe astea încă nu le pot transforma în add-on; caută varianta FiveM a mod-ului."
                        : "N-am găsit haine în arhivă (fișiere .ydd + .ytd)." };
                progress("Transform mod-ul de single player în haine add-on (nu înlocuiesc nimic din joc)...");
                var input = src;
                if (gender is "m" or "f")
                {
                    input = Path.Combine(work, "gen", $"mp_{gender}_freemode_01");
                    Directory.CreateDirectory(input);
                    foreach (var f in Directory.EnumerateFiles(src, "*", SearchOption.AllDirectories).Where(f => Path.GetExtension(f).ToLowerInvariant() is ".ydd" or ".ytd" or ".yld"))
                        File.Copy(f, Path.Combine(input, Path.GetFileName(f)), true);
                    input = Path.GetDirectoryName(input)!;
                }
                var col = Regex.Replace(name.Replace("haine_", "cs_"), "[^a-z0-9_]", "");
                if (col.Length > 24) col = col[..24].Trim('_');
                var r = ConstaOptimise.ClothStudio.AddonBuilder.Build(input, dest, col);
                notes.AddRange(r.Notes.Take(12));
                if (Directory.EnumerateFiles(src, "*.ydd", SearchOption.AllDirectories).Any(f => RepProp.IsMatch(Path.GetFileName(f))))
                    notes.Add("Accesoriile (pălării, ochelari) din pachet nu le pot transforma încă; doar hainele.");
                how = "transformat din single player";
#else
                return new ModResult { Ok = false, Message = "Mod-ul e de single player (înlocuiește haine). Transformarea în add-on vine cu Cloth Studio, care nu e în versiunea asta a aplicației." };
#endif
            }

            var clothes = Parse(dest);
            if (clothes.Count == 0)
            {
                try { Directory.Delete(dest, true); } catch { }
                return new ModResult { Ok = false, Message = "N-am găsit haine pe care să le pot folosi în pachet." + (notes.Count > 0 ? " " + string.Join(" ", notes) : "") };
            }
            var info = new ModInfo
            {
                Name = name, Title = title, Kind = "clothes", Source = Path.GetFileName(path), Added = DateTime.Now, Notes = notes, Clothes = clothes,
                Models = clothes.Select(c => c.Collection).Distinct().ToList(),
                Bytes = Directory.EnumerateFiles(dest, "*", SearchOption.AllDirectories).Sum(f => new FileInfo(f).Length),
            };
            ModInstaller.Save(dest, info);
            ModInstaller.Enable(name, true);
            CustomContent.RebuildClothes();
            var m = clothes.Count(c => c.G == "m"); var w = clothes.Count(c => c.G == "f");
            return new ModResult
            {
                Ok = true, Mod = info,
                Message = $"Am adăugat {clothes.Count} haine ({how}): {m} pentru bărbați, {w} pentru femei. Le găsești în joc în /personaj, la capătul listei, cu eticheta NOU." +
                          (clothes.Any(c => c.Tex > 1) ? "" : "") + (notes.Count > 0 ? " " + string.Join(" ", notes.Take(3)) : ""),
            };
        }
        catch (Exception ex)
        {
            ServerManager.Log("haine: " + ex);
            return new ModResult { Ok = false, Message = "Nu am putut instala hainele: " + ex.Message };
        }
        finally { try { Directory.Delete(work, true); } catch { } }
    }

    /// <summary>Pachet add-on gata făcut: îl copiem cu fișierele lui; dacă n-are fxmanifest, îl facem noi.</summary>
    private static void CopyReady(string src, string dest, string title, List<string> notes)
    {
        var man = Directory.EnumerateFiles(src, "fxmanifest.lua", SearchOption.AllDirectories)
            .Concat(Directory.EnumerateFiles(src, "__resource.lua", SearchOption.AllDirectories))
            .Select(Path.GetDirectoryName).Where(d => HasClothes(d!)).OrderBy(d => d!.Length).FirstOrDefault();
        if (man != null) { ModInstaller.CopyDir(man, dest); return; }
        Directory.CreateDirectory(Path.Combine(dest, "stream"));
        var metas = new List<string>();
        foreach (var f in Directory.EnumerateFiles(src, "*", SearchOption.AllDirectories))
        {
            var fn = Path.GetFileName(f);
            var ext = Path.GetExtension(f).ToLowerInvariant();
            if (ext is ".ydd" or ".ytd" or ".yld" or ".ymt") File.Copy(f, Path.Combine(dest, "stream", fn), true);
            else if (ext == ".meta")
            {
                string head = "";
                try { head = File.ReadAllText(f); } catch { }
                if (head.Contains("ShopPedApparel")) { File.Copy(f, Path.Combine(dest, fn), true); metas.Add(fn); }
            }
        }
        if (!Directory.EnumerateFiles(Path.Combine(dest, "stream"), "*.ymt").Any())
            notes.Add("Pachetul n-are fișierul .ymt al colecției; e posibil ca hainele să nu apară în joc.");
        var sb = new StringBuilder();
        sb.AppendLine("-- Haine add-on instalate de CONSTA Optimise");
        sb.AppendLine("fx_version 'cerulean'");
        sb.AppendLine("game 'gta5'");
        sb.AppendLine($"description '{title.Replace("'", "")}'");
        if (metas.Count > 0)
        {
            sb.AppendLine();
            sb.AppendLine("files {");
            sb.AppendLine(string.Join(",\n", metas.Select(m => $"    '{m}'")));
            sb.AppendLine("}");
            foreach (var m in metas) sb.AppendLine($"data_file 'SHOP_PED_APPAREL_META_FILE' '{m}'");
        }
        File.WriteAllText(Path.Combine(dest, "fxmanifest.lua"), sb.ToString(), new UTF8Encoding(false));
    }

    /// <summary>Schimbă numele unei haine (apare în /personaj și /haineid).</summary>
    public static void Rename(string mod, string collection, string key, string label)
    {
        var dir = Path.Combine(ModInstaller.ModsDir, mod);
        var m = ModInstaller.List().FirstOrDefault(x => x.Name == mod);
        if (m == null) return;
        var c = m.Clothes.FirstOrDefault(x => x.Collection == collection && x.Key == key);
        if (c == null) return;
        c.Label = string.IsNullOrWhiteSpace(label) ? null : label.Trim()[..Math.Min(40, label.Trim().Length)];
        ModInstaller.Save(dir, m);
        CustomContent.RebuildClothes();
    }
}
