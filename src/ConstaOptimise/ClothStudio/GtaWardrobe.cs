using System.Collections.Concurrent;
using System.IO;
using System.Text.RegularExpressions;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using ConstaOptimise.Services;
#if CLOTH_GTA
using CodeWalker.GameFiles;
using CodeWalker.Utils;
#endif

namespace ConstaOptimise.ClothStudio;

/// <summary>O haină freemode găsită în fișierele jocului.</summary>
public sealed class GarmentInfo
{
    /// <summary>„m|dlc|jbib_024_u”: gen, pachetul (base sau DLC) și numele modelului.</summary>
    public string Id { get; init; }
    public string Gender { get; init; }      // male / female
    public string Component { get; init; }   // jbib, lowr, feet…
    public int Index { get; init; }          // numărul din numele fișierului (în pachetul lui)
    public string Suffix { get; init; }      // u / r
    public string Dlc { get; init; }         // base sau numele pachetului DLC
    public string[] Variants { get; init; }  // literele texturilor: a, b, c…
    /// <summary>game = din GTA V, import = din fișiere descărcate (mod-uri)</summary>
    public string Source { get; init; } = "game";
    /// <summary>are fizică de material (fișier .yld): flutură în joc</summary>
    public bool Physics { get; init; }
    /// <summary>de ce nu e bună de purtat (model gol, placă plată, textură de umplutură…); null = e o haină reală</summary>
    public string Problem { get; set; }
    /// <summary>mod cumpărat de pe Cfx, cu modelul criptat (Asset Escrow): textura se poate edita, forma 3D se vede doar în FiveM</summary>
    public bool Protected { get; init; }
}

/// <summary>
/// Citește hainele freemode (mp_m_freemode_01 / mp_f_freemode_01) din GTA V-ul instalat:
/// lista lor, modelul 3D și texturile. Nimic nu se copiază sau se distribuie: totul vine din jocul utilizatorului.
/// Folosește CodeWalker.Core (dexyfex), care e compilat doar în build-urile cu Cloth Studio.
/// </summary>
public static class GtaWardrobe
{
    public static string State { get; private set; } = "idle"; // idle | loading | ready | error | missing
    public static string Message { get; private set; } = "";
    public static string GamePath { get; private set; }
    public static IReadOnlyList<GarmentInfo> Garments { get; private set; } = Array.Empty<GarmentInfo>();

    private static readonly object Gate = new();
    private static Task _init;

    // verificarea hainelor (o singură dată, apoi din cache): care sunt haine reale și care sunt umplutură
    public static bool Checking { get; private set; }
    public static int CheckDone { get; private set; }
    public static int CheckTotal { get; private set; }
    public static int BrokenCount => Garments.Count(x => x.Problem != null);
    private static int _checkRun;
    private static readonly object QualityGate = new();

    // fișierele de model și de textură, după cheia gen|pachet|nume
    private static readonly Dictionary<string, object> Ydds = new(StringComparer.OrdinalIgnoreCase);
    private static readonly Dictionary<string, object> Ytds = new(StringComparer.OrdinalIgnoreCase);
    private static readonly ConcurrentDictionary<string, byte[]> MeshCache = new();

    private static readonly Regex DirRx = new(@"^mp_([mf])_freemode_01(?:_(.+))?$", RegexOptions.Compiled);
    private static readonly Regex YddRx = new(@"^(head|berd|hair|uppr|lowr|hand|feet|teef|accs|task|decl|jbib)_(\d{3})_([a-z])\.ydd$", RegexOptions.Compiled);
    private static readonly Regex YtdRx = new(@"^([a-z]+)_diff_(\d{3})_([a-z])(?:_([a-z]+))?\.ytd$", RegexOptions.Compiled);

    /// <summary>Jurnal simplu (ClothStudio\\log.txt), ca să vedem de ce nu se citește jocul la cineva.</summary>
    public static void Log(string msg)
    {
        try { File.AppendAllText(Path.Combine(CacheDir, "log.txt"), $"{DateTime.Now:yyyy-MM-dd HH:mm:ss} {msg}{Environment.NewLine}"); } catch { }
    }

    public static string CacheDir
    {
        get
        {
            var d = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "CONSTA-Optimise", "ClothStudio");
            Directory.CreateDirectory(d);
            return d;
        }
    }

    /// <summary>Pornește citirea jocului o singură dată (în fundal).</summary>
    /// <summary>
    /// La ieșirea din Cloth Studio: eliberăm arhivele jocului, lista hainelor și modelele din memorie.
    /// Data viitoare când intri, se citesc din nou (câteva secunde).
    /// </summary>
    public static void Unload()
    {
        lock (Gate)
        {
            if (State == "loading") return; // încă citește: lăsăm să termine, nu rupem la jumătate
            _init = null;
            Interlocked.Increment(ref _checkRun); // oprim verificarea în curs
            Checking = false;
            State = "idle";
            Message = "";
            Garments = Array.Empty<GarmentInfo>();
            Ydds.Clear();
            Ytds.Clear();
            MeshCache.Clear();
            UnloadGame();
        }
        Log("Cloth Studio închis: memoria eliberată");
    }

    /// <summary>Cererile editorului (model, textură) așteaptă până termină de citit jocul, în loc să dea „nu găsesc”.</summary>
    public static async Task WaitLoadedAsync(string path)
    {
        if (path is not ("/mesh" or "/tex" or "/nrm" or "/thumb" or "/list")) return;
        Task t;
        lock (Gate) t = _init;
        if (t == null || t.IsCompleted) return;
        await Task.WhenAny(t, Task.Delay(TimeSpan.FromMinutes(3)));
    }

    // ——— extrase pe disc: modelele și texturile gata convertite, ca la următoarea intrare să se încarce imediat ———
    private static string ExtractDir => Path.Combine(CacheDir, "extrase");
    private const long ExtractMax = 2L << 30; // 2 GB, apoi le ștergem pe cele mai vechi

    /// <summary>
    /// Ia din extrase (dacă haina din joc n-a fost schimbată) sau face acum și păstrează.
    /// Hainele din mod-uri nu se păstrează: sunt fișiere pe disc pe care le poți schimba oricând.
    /// </summary>
    public static byte[] Extracted(string kind, string id, string key, Func<byte[]> make)
    {
        if (id == null || id.Contains("|imp_")) return make();
        string stamp;
        try { stamp = Stamp(id); } catch { return make(); }
        var name = Convert.ToHexString(System.Security.Cryptography.SHA1.HashData(System.Text.Encoding.UTF8.GetBytes($"{kind}|{key}|{stamp}")));
        var file = Path.Combine(ExtractDir, kind, name[..2], name + ".bin");
        try
        {
            if (File.Exists(file))
            {
                var data = File.ReadAllBytes(file);
                try { File.SetLastWriteTimeUtc(file, DateTime.UtcNow); } catch { }
                return data;
            }
        }
        catch { }
        var made = make() ?? Array.Empty<byte>();
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(file));
            var tmp = file + "." + Environment.CurrentManagedThreadId + ".tmp";
            File.WriteAllBytes(tmp, made);
            File.Move(tmp, file, true);
        }
        catch { }
        return made;
    }

    /// <summary>Ține extrasele sub 2 GB: le șterge pe cele nefolosite de cel mai mult timp.</summary>
    private static void TrimExtracts()
    {
        try
        {
            if (!Directory.Exists(ExtractDir)) return;
            var files = new DirectoryInfo(ExtractDir).EnumerateFiles("*", SearchOption.AllDirectories).ToList();
            long total = files.Sum(f => f.Length);
            Log($"Extrase: {files.Count} fișiere, {total >> 20} MB");
            if (total <= ExtractMax) return;
            foreach (var f in files.OrderBy(f => f.LastWriteTimeUtc))
            {
                if (total <= ExtractMax * 3 / 4) break;
                try { total -= f.Length; f.Delete(); } catch { }
            }
        }
        catch (Exception ex) { Log("Extrase: " + ex.Message); }
    }

    public static Task EnsureLoadedAsync()
    {
        lock (Gate)
        {
            if (_init == null || State == "error" || State == "missing") _init = Task.Run(Load);
            return _init;
        }
    }

#if CLOTH_GTA
    private static RpfManager _rpf;

    /// <summary>Eliberează arhivele GTA citite (RPF-urile și indexurile de fișiere).</summary>
    private static void UnloadGame()
    {
        _rpf = null;
        try { Ylds.Clear(); } catch { }
        try { GameYlds.Clear(); } catch { }
    }

    /// <summary>Un model: din arhivele jocului (RpfFileEntry) sau un fișier de pe disc (cale).</summary>
    private static YddFile LoadYdd(object e)
    {
        if (e is string path) { var y = new YddFile(); y.Load(File.ReadAllBytes(path)); return y; }
        lock (Gate) return _rpf?.GetFile<YddFile>((RpfFileEntry)e);
    }
    private static YtdFile LoadYtd(object e)
    {
        if (e is string path) { var y = new YtdFile(); y.Load(File.ReadAllBytes(path)); return y; }
        lock (Gate) return _rpf?.GetFile<YtdFile>((RpfFileEntry)e);
    }

    private static readonly HashSet<string> Ylds = new(StringComparer.OrdinalIgnoreCase);
    /// <summary>fizica (.yld): fișiere de pe disc (cale) sau din arhivele jocului</summary>
    private static readonly Dictionary<string, object> GameYlds = new(StringComparer.OrdinalIgnoreCase);
    private static readonly uint[] ClothShaders = { JenkHash.GenHash("ped_cloth"), JenkHash.GenHash("ped_cloth_enveff") };

    private static YldFile LoadYld(object e)
    {
        if (e is string path) { var y = new YldFile(); RpfFile.LoadResourceFile(y, File.ReadAllBytes(path), 8); return y; }
        lock (Gate) return _rpf?.GetFile<YldFile>((RpfFileEntry)e);
    }

    /// <summary>
    /// Hainele cu fizică (bandane, cozi de geacă) au partea de material „culcată” în model: jocul o așază din fizica .yld.
    /// Luăm pozițiile de repaus ale materialului din .yld, când numărul de vârfuri se potrivește.
    /// </summary>
    private static System.Numerics.Vector3[] ClothPose(string g, string dlc, string name, int vertexCount)
    {
        if (!GameYlds.TryGetValue($"{g}|{dlc}|{name}.yld", out var e)) return null;
        try
        {
            var yld = LoadYld(e);
            foreach (var cloth in yld?.Dict?.Values ?? Enumerable.Empty<CharacterCloth>())
            {
                var c = cloth.Controller;
                var cands = new[] { ("verlet1", c?.VerletCloth1?.Vertices?.data_items), ("controller", c?.Vertices?.data_items), ("verlet2", c?.VerletCloth2?.Vertices?.data_items) };
                foreach (var (label, v) in cands)
                {
                    if (v == null) continue;
                    Log($"Fizică {name}: {label} are {v.Length} vârfuri, modelul {vertexCount}");
                    if (v.Length == vertexCount) return v.Select(x => new System.Numerics.Vector3(x.X, x.Y, x.Z)).ToArray();
                }
            }
        }
        catch (Exception ex) { Log($"Fizică {name}: {ex.Message}"); }
        return null;
    }
    /// <summary>pachet importat -> folderul lui (pentru export: copiem pachetul cu tot cu fizica și .ymt)</summary>
    private static readonly Dictionary<string, string> ImportRoots = new(StringComparer.OrdinalIgnoreCase);
    /// <summary>Folderele tuturor mod-urilor importate (ținute minte între porniri).</summary>
    public static List<string> ImportFolders() => ImportRoots.Values.Distinct(StringComparer.OrdinalIgnoreCase).ToList();
    private static string ImportsFile => Path.Combine(CacheDir, "imports.json");

    /// <summary>
    /// Importă haine descărcate (mod-uri): toate .ydd / .ytd / .yld dintr-un folder, inclusiv numele în stil FiveM
    /// („mp_m_freemode_01_pachet^jbib_000_u.ydd”). Folderul se ține minte și se reîncarcă la pornire.
    /// </summary>
    // ——— mod-uri de înlocuire (single player) → pachete add-on cu colecția lor ———
    private static readonly Dictionary<string, string> Aliases = new(StringComparer.OrdinalIgnoreCase);
    private static string AliasFile => Path.Combine(CacheDir, "haine-redenumite.json");
    private static string AddonsDir => Path.Combine(CacheDir, "mod-uri");

    private static void LoadAliases()
    {
        try
        {
            if (!File.Exists(AliasFile)) return;
            foreach (var kv in System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, string>>(File.ReadAllText(AliasFile)) ?? new())
                Aliases[kv.Key] = kv.Value;
        }
        catch (Exception ex) { Log("Redenumiri: " + ex.Message); }
    }

    /// <summary>
    /// Un mod de single player (lowr_020_u.ydd fără fxmanifest) înlocuia o haină din joc și în FiveM se încurca cu ea.
    /// Îl transformăm o singură dată într-un pachet add-on cu colecția lui (mp_m_cs_&lt;nume&gt;) și lucrăm cu acela.
    /// </summary>
    private static readonly ConcurrentDictionary<string, IReadOnlyDictionary<ushort, int>> PedSkeletons = new();
    private static readonly ConcurrentDictionary<string, IReadOnlyDictionary<ushort, SharpDX.Matrix>> PedPoses = new();

    /// <summary>Oasele pedului freemode (tag → index), din mp_m_freemode_01.yft / mp_f_freemode_01.yft din joc.</summary>
    private static IReadOnlyDictionary<ushort, int> PedSkeletonTags(string g)
    {
        if (PedSkeletons.TryGetValue(g, out var known)) return known;
        try
        {
            var rpf = _rpf;
            if (rpf == null) return null;
            var want = $"mp_{g}_freemode_01.yft";
            RpfFileEntry entry;
            lock (Gate)
                entry = rpf.AllRpfs.SelectMany(r => r.AllEntries ?? new List<RpfEntry>()).OfType<RpfFileEntry>()
                    .Where(e => e.NameLower == want).OrderBy(e => e.Path.Contains("streamedpeds_mp", StringComparison.OrdinalIgnoreCase) ? 0 : 1).FirstOrDefault();
            if (entry == null) { Log("Scheletul pedului: nu găsesc " + want); return null; }
            YftFile yft;
            lock (Gate) yft = rpf.GetFile<YftFile>(entry);
            var bones = yft?.Fragment?.Drawable?.Skeleton?.Bones?.Items;
            if (bones == null) { Log("Scheletul pedului: " + want + " n-are oase"); return null; }
            var map = new Dictionary<ushort, int>();
            // poziția în listă = numărul folosit de vârfurile hainelor
            var pose = new Dictionary<ushort, SharpDX.Matrix>();
            for (int i = 0; i < bones.Length; i++) { map.TryAdd(bones[i].Tag, i); pose.TryAdd(bones[i].Tag, bones[i].AbsTransform); }
            PedPoses[g] = pose;
            Log($"Scheletul pedului {g}: {map.Count} oase · " + string.Join(", ", bones.Take(40).Select((b, i) => $"{i}:{b.Name}" + (b.Index != i ? $"(idx {b.Index})" : ""))));
            PedSkeletons[g] = map;
            return map;
        }
        catch (Exception ex) { Log("Scheletul pedului: " + ex.Message); return null; }
    }

    private static string ConvertReplacement(string dir)
    {
        var folder = Path.GetFileName(dir.TrimEnd('\\', '/'));
        var slug = Regex.Replace(folder.ToLowerInvariant(), "[^a-z0-9]+", "_").Trim('_');
        if (slug.Length > 32) slug = slug[..32].Trim('_');
        var name = "cs_" + (slug.Length > 0 ? slug : "mod");
        var outDir = Path.Combine(AddonsDir, name);
        var src = Directory.EnumerateFiles(dir, "*.*", SearchOption.AllDirectories).Where(f => Path.GetExtension(f).ToLowerInvariant() is ".ydd" or ".ytd" or ".yld").ToList();
        // pachetele doar cu texturi importate (culori noi pentru modelul ăsta)
        var extra = new List<string>();
        try
        {
            if (File.Exists(ImportsFile))
                foreach (var t in System.Text.Json.JsonSerializer.Deserialize<List<string>>(File.ReadAllText(ImportsFile)) ?? new())
                    if (!t.Equals(dir, StringComparison.OrdinalIgnoreCase) && AddonBuilder.IsTextureOnly(t)) extra.AddRange(AddonBuilder.MatchingTextures(dir, t));
        }
        catch (Exception ex) { Log("Pachete de texturi: " + ex.Message); }
        var stamp = "v7|" + dir + "|" + src.Count + "|" + src.Sum(f => new FileInfo(f).Length) + "|" + extra.Count + "|" + extra.Sum(f => new FileInfo(f).Length);
        AddonBuilder.PedSkeleton ??= PedSkeletonTags;
        AddonBuilder.PedBindPose ??= x => { PedSkeletonTags(x); return PedPoses.TryGetValue(x, out var pp) ? pp : null; };
        var stampFile = Path.Combine(outDir, ".sursa");
        if (File.Exists(stampFile) && File.ReadAllText(stampFile) == stamp && File.Exists(Path.Combine(outDir, "fxmanifest.lua"))) return outDir;
        Directory.CreateDirectory(AddonsDir);
        var r = AddonBuilder.Build(dir, outDir, name, extra);
        File.WriteAllText(stampFile, stamp);
        var oldPack = "imp_" + Regex.Replace(folder.ToLowerInvariant(), "[^a-z0-9]+", "_").Trim('_');
        var newPack = "imp_" + name;
        foreach (var kv in r.Renames)
        {
            var g = kv.Key.Split('|')[0];
            Aliases[$"{g}|{oldPack}|{kv.Key.Split('|')[1]}"] = $"{g}|{newPack}|{kv.Value}";
        }
        try { File.WriteAllText(AliasFile, System.Text.Json.JsonSerializer.Serialize(Aliases)); } catch { }
        foreach (var n in r.Notes) Log("Mod de înlocuire: " + n);
        Log($"Mod de înlocuire „{folder}” transformat în pachet add-on: {outDir} ({r.Renames.Count} haine)");
        return outDir;
    }

    public static int ImportFolder(string dir, bool remember = true)
    {
        // mod de single player: lucrăm cu pachetul add-on făcut din el (ținem minte tot folderul original)
        var original = dir;
        if (AddonBuilder.IsTextureOnly(dir))
        {
            // doar texturi: le ținem minte și refacem mod-urile cu modelul potrivit (primesc culorile ca variante noi)
            if (remember)
            {
                var tl = File.Exists(ImportsFile) ? System.Text.Json.JsonSerializer.Deserialize<List<string>>(File.ReadAllText(ImportsFile)) ?? new() : new List<string>();
                if (!tl.Contains(dir, StringComparer.OrdinalIgnoreCase)) { tl.Add(dir); File.WriteAllText(ImportsFile, System.Text.Json.JsonSerializer.Serialize(tl)); }
                int found = 0;
                foreach (var m in tl.Where(x => !x.Equals(dir, StringComparison.OrdinalIgnoreCase) && AddonBuilder.IsReplacement(x)))
                    if (AddonBuilder.MatchingTextures(m, dir).Count > 0) { found++; ImportFolder(m, remember: false); }
                Log($"Pachet de texturi {dir}: adăugat la {found} mod-uri cu modelul potrivit");
                if (found == 0) throw new InvalidOperationException("Folderul are doar texturi, iar modelul lor (ex. lowr_020_u.ydd) nu e importat. Importă întâi mod-ul cu modelul.");
                return 0;
            }
            return 0;
        }
        if (AddonBuilder.IsReplacement(dir))
        {
            if (Aliases.Count == 0) LoadAliases();
            dir = ConvertReplacement(dir);
        }
 int added = 0;
        var pack = "imp_" + Regex.Replace(Path.GetFileName(dir.TrimEnd('\\', '/')).ToLowerInvariant(), "[^a-z0-9]+", "_").Trim('_');
        ImportRoots[pack] = dir;
        foreach (var f in Directory.EnumerateFiles(dir, "*.*", SearchOption.AllDirectories))
        {
            var ext = Path.GetExtension(f).ToLowerInvariant();
            if (ext != ".ydd" && ext != ".ytd" && ext != ".yld") continue;
            var file = Path.GetFileName(f).ToLowerInvariant();
            var prefix = "";
            var caret = file.IndexOf('^');
            if (caret >= 0) { prefix = file[..caret]; file = file[(caret + 1)..]; }
            var lowerPath = f.ToLowerInvariant();
            var g = prefix.StartsWith("mp_f_") || lowerPath.Contains("mp_f_freemode") || lowerPath.Contains("female") ? "f" : "m";
            var key = $"{g}|{pack}|{file}";
            if (ext == ".ydd") { if (!Ydds.ContainsKey(key)) added++; Ydds[key] = f; }
            else if (ext == ".ytd") Ytds[key] = f;
            else { Ylds.Add($"{g}|{pack}|{file[..^4]}"); GameYlds[$"{g}|{pack}|{file}"] = f; }
        }
        if (remember)
        {
            var list = File.Exists(ImportsFile) ? System.Text.Json.JsonSerializer.Deserialize<List<string>>(File.ReadAllText(ImportsFile)) ?? new() : new List<string>();
            if (!list.Contains(original, StringComparer.OrdinalIgnoreCase)) { list.Add(original); File.WriteAllText(ImportsFile, System.Text.Json.JsonSerializer.Serialize(list)); }
        }
        BuildList();
        Log($"Import {dir}: {added} haine noi");
        return added;
    }

    private static void LoadRememberedImports()
    {
        LoadAliases();
        try
        {
            if (!File.Exists(ImportsFile)) return;
            foreach (var d in System.Text.Json.JsonSerializer.Deserialize<List<string>>(File.ReadAllText(ImportsFile)) ?? new())
                if (Directory.Exists(d)) ImportFolder(d, remember: false);
        }
        catch (Exception ex) { Log("Importuri: " + ex.Message); }
    }

    private static void Load()
    {
        try
        {
            State = "loading";
            Message = "Caut GTA V…";
            var target = GameConfigService.Get("gta-legacy", checks: false);
            var dir = target?.InstallDir;
            if (string.IsNullOrEmpty(dir) || !File.Exists(Path.Combine(dir, "GTA5.exe")))
            {
                State = "missing";
                Message = "Nu am găsit GTA V (Legacy). Alege folderul jocului în Jocuri → Verificare jocuri.";
                Log("GTA V nu a fost găsit (cale: " + (dir ?? "nimic") + ")");
                LoadRememberedImports();
                if (Garments.Count > 0) { State = "ready"; Message = $"{Garments.Count} haine importate (GTA V nu e găsit)"; }
                return;
            }
            GamePath = dir;
            Log("GTA V: " + dir);

            Message = "Citesc cheile jocului…";
            GTA5Keys.LoadFromPath(dir, false, null);

            Message = "Citesc arhivele jocului (prima dată durează până la un minut)…";
            var rpf = new RpfManager();
            int scanned = 0;
            rpf.Init(dir, false, s => { if (s != null && s.EndsWith(".rpf", StringComparison.OrdinalIgnoreCase)) Message = $"Citesc arhivele jocului… ({++scanned})"; }, _ => { }, rootOnly: false, buildIndex: false);
            _rpf = rpf;

            Message = "Fac lista hainelor…";
            BuildIndex(rpf);
            State = "ready";
            Message = $"{Garments.Count} haine găsite";
            LoadRememberedImports();
            Message = $"{Garments.Count} haine găsite";
            Log($"Gata: {Garments.Count} haine, {rpf.AllRpfs?.Count ?? 0} arhive");
            _ = Task.Run(TrimExtracts);
        }
        catch (Exception ex)
        {
            State = "error";
            Message = "Nu am putut citi GTA V: " + ex.Message;
            Log("EROARE: " + ex);
        }
    }

    private static void BuildIndex(RpfManager rpf)
    {
        // păstrăm importurile, scoatem doar ce vine din joc
        foreach (var k in Ydds.Where(kv => kv.Value is RpfFileEntry).Select(kv => kv.Key).ToList()) Ydds.Remove(k);
        foreach (var k in Ytds.Where(kv => kv.Value is RpfFileEntry).Select(kv => kv.Key).ToList()) Ytds.Remove(k);
        MeshCache.Clear();
        foreach (var file in rpf.AllRpfs)
        {
            if (file.AllEntries == null) continue;
            foreach (var e in file.AllEntries)
            {
                if (e is not RpfFileEntry fe) continue;
                var dir = fe.Parent?.NameLower;
                if (dir == null || !dir.StartsWith("mp_")) continue;
                var dm = DirRx.Match(dir);
                if (!dm.Success) continue;
                var dlc = dm.Groups[2].Success ? dm.Groups[2].Value : "base";
                if (dlc == "p" || dlc.StartsWith("p_")) continue; // props: mai târziu
                var g = dm.Groups[1].Value;
                var key = $"{g}|{dlc}|{fe.NameLower}";
                if (fe.NameLower.EndsWith(".yld")) { GameYlds[key] = fe; Ylds.Add(key[..^4]); continue; }
                var target = fe.NameLower.EndsWith(".ydd") ? Ydds : fe.NameLower.EndsWith(".ytd") ? Ytds : null;
                if (target == null) continue;
                // update.rpf conține versiunile reparate: au prioritate
                if (!target.ContainsKey(key) || fe.Path.Contains("update", StringComparison.OrdinalIgnoreCase)) target[key] = fe;
            }
        }

        BuildList();
    }

    private static void BuildList()
    {
        // variantele de textură, grupate o singură dată: gen|pachet|componentă|număr -> litere
        var variantsOf = new Dictionary<string, SortedSet<string>>();
        foreach (var key in Ytds.Keys)
        {
            var t = key.Split('|');
            var x = YtdRx.Match(t[2]);
            if (!x.Success) continue;
            var vk = $"{t[0]}|{t[1]}|{x.Groups[1].Value}|{x.Groups[2].Value}";
            if (!variantsOf.TryGetValue(vk, out var set)) variantsOf[vk] = set = new SortedSet<string>();
            set.Add(x.Groups[3].Value);
        }

        var list = new List<GarmentInfo>();
        foreach (var key in Ydds.Keys)
        {
            var p = key.Split('|');
            var m = YddRx.Match(p[2]);
            if (!m.Success) continue;
            var comp = m.Groups[1].Value;
            var num = m.Groups[2].Value;
            var variants = variantsOf.TryGetValue($"{p[0]}|{p[1]}|{comp}|{num}", out var vs) ? vs.ToArray() : Array.Empty<string>();
            list.Add(new GarmentInfo
            {
                Id = $"{p[0]}|{p[1]}|{p[2][..^4]}",
                Gender = p[0] == "m" ? "male" : "female",
                Component = comp,
                Index = int.Parse(num),
                Suffix = m.Groups[3].Value,
                Dlc = p[1],
                Variants = variants,
                Source = p[1].StartsWith("imp_") ? "import" : "game",
                Physics = Ylds.Contains($"{p[0]}|{p[1]}|{p[2][..^4]}"),
                Protected = p[1].StartsWith("imp_") && Ydds[key] is string ep && IsEscrowFile(ep),
            });
        }
        Garments = list.OrderBy(x => x.Gender).ThenBy(x => x.Component).ThenBy(x => x.Source == "import" ? 0 : x.Dlc == "base" ? 1 : 2).ThenBy(x => x.Dlc).ThenBy(x => x.Index).ToList();
        StartCheck();
    }

    // ——— verificarea hainelor ———
    private const string QualityVersion = "q2";

    /// <summary>Fișier criptat de Cfx Asset Escrow (mod cumpărat): începe cu „FXAP”, nu cu „RSC7”.</summary>
    public static bool IsEscrowFile(string path)
    {
        try
        {
            using var f = File.OpenRead(path);
            Span<byte> h = stackalloc byte[4];
            return f.Read(h) == 4 && h[0] == (byte)'F' && h[1] == (byte)'X' && h[2] == (byte)'A' && h[3] == (byte)'P';
        }
        catch { return false; }
    }

    public static bool IsProtected(string id)
    {
        var (g, dlc, name) = SplitId(id);
        return dlc.StartsWith("imp_") && Ydds.TryGetValue($"{g}|{dlc}|{name}.ydd", out var o) && o is string p && IsEscrowFile(p);
    }

    /// <summary>Folderul resursei FiveM din care vine un mod importat (cel cu fxmanifest.lua).</summary>
    public static string ResourceDir(string id)
    {
        var root = ImportRoot(id);
        if (root == null || !Directory.Exists(root)) return null;
        var (g, dlc, name) = SplitId(id);
        // întâi resursa care conține chiar fișierul hainei, apoi prima găsită
        var file = Ydds.TryGetValue($"{g}|{dlc}|{name}.ydd", out var o) ? o as string : null;
        for (var d = file != null ? Path.GetDirectoryName(file) : null; d != null && d.Length >= root.TrimEnd('\\', '/').Length; d = Path.GetDirectoryName(d))
            if (File.Exists(Path.Combine(d, "fxmanifest.lua")) || File.Exists(Path.Combine(d, "__resource.lua"))) return d;
        var m = Directory.EnumerateFiles(root, "fxmanifest.lua", SearchOption.AllDirectories).Concat(Directory.EnumerateFiles(root, "__resource.lua", SearchOption.AllDirectories)).OrderBy(f => f.Length).FirstOrDefault();
        return m != null ? Path.GetDirectoryName(m) : null;
    }

    /// <summary>
    /// Modelul unui mod protejat nu se poate citi (e criptat pentru serverele care l-au cumpărat).
    /// În editor punem în locul lui o „planșă” cu textura, la înălțimea piesei, văzută din față și din spate.
    /// </summary>
    private static byte[] CardMesh(string name)
    {
        var comp = name.Split('_')[0];
        var (y, s) = comp switch
        {
            "berd" => (0.62f, 0.16f), "hair" => (0.75f, 0.16f), "head" => (0.65f, 0.16f), "teef" => (0.42f, 0.16f),
            "lowr" => (-0.45f, 0.36f), "feet" => (-0.9f, 0.16f), "hand" => (0.0f, 0.18f), "decl" => (0.32f, 0.22f),
            _ => (0.3f, 0.32f),
        };
        const float d = 0.26f;
        using var ms = new MemoryStream();
        using var w = new BinaryWriter(ms);
        w.Write("CSM1"u8.ToArray());
        w.Write(1);
        w.Write(8); w.Write(12);
        // față (normal +z), apoi spate (normal -z, oglindit ca să se citească normal)
        float[] pos = { -s, y - s, d,  s, y - s, d,  s, y + s, d,  -s, y + s, d,
                         s, y - s, -d, -s, y - s, -d, -s, y + s, -d,  s, y + s, -d };
        foreach (var f in pos) w.Write(f);
        for (int i = 0; i < 8; i++) { w.Write(0f); w.Write(0f); w.Write(i < 4 ? 1f : -1f); }
        float[] uv = { 0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0 };
        foreach (var f in uv) w.Write(f);
        foreach (var i in new uint[] { 0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7 }) w.Write(i);
        return ms.ToArray();
    }
    private static string QualityFile => Path.Combine(CacheDir, "verificare-haine.json");

    /// <summary>
    /// Trece prin toate hainele și le marchează pe cele care nu sunt haine reale: fără model, model gol sau minuscul,
    /// placă plată, textură lipsă / de umplutură (carouri) / invizibilă. Rezultatul se ține minte pe disc,
    /// așa că doar prima dată durează (câteva minute, în fundal).
    /// </summary>
    public static void StartCheck()
    {
        var run = Interlocked.Increment(ref _checkRun);
        var list = Garments;
        Checking = true; CheckDone = 0; CheckTotal = list.Count;
        Task.Run(() =>
        {
            Dictionary<string, string> cache;
            lock (QualityGate)
            {
                try { cache = File.Exists(QualityFile) ? System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, string>>(File.ReadAllText(QualityFile)) ?? new() : new(); }
                catch { cache = new(); }
            }
            int fresh = 0, bad = 0, errors = 0;
            var sw = System.Diagnostics.Stopwatch.StartNew();
            foreach (var gi in list)
            {
                if (run != _checkRun) return;
                string key, why;
                try { key = $"{QualityVersion}|{gi.Id}|{FileStamp(gi.Id)}"; } catch { key = null; }
                if (key == null || !cache.TryGetValue(key, out why))
                {
                    try { why = Inspect(gi) ?? ""; }
                    catch (OperationCanceledException) { return; }
                    catch (Exception ex) { why = "nu se poate citi"; if (++errors <= 5) Log($"Verificare {gi.Id}: {ex.Message}"); }
                    if (run != _checkRun) return; // între timp s-a închis studioul: nu păstrăm un rezultat greșit
                    if (key != null) { cache[key] = why; fresh++; }
                    if (fresh > 0 && fresh % 400 == 0) SaveQuality(cache);
                }
                gi.Problem = string.IsNullOrEmpty(why) ? null : why;
                if (gi.Problem != null) bad++;
                CheckDone++;
            }
            if (fresh > 0) SaveQuality(cache);
            if (run == _checkRun) Checking = false;
            Log($"Verificare haine: {list.Count} ({fresh} noi, {sw.Elapsed.TotalSeconds:0}s), {bad} nu sunt bune de purtat");
        });
    }

    private static void SaveQuality(Dictionary<string, string> cache)
    {
        lock (QualityGate)
        {
            try { File.WriteAllText(QualityFile, System.Text.Json.JsonSerializer.Serialize(cache)); } catch (Exception ex) { Log("Verificare (salvare): " + ex.Message); }
        }
    }

    private static string Stamp(string id) => FileStamp(id);

    /// <summary>Mărimea fișierului de model: dacă jocul sau mod-ul se schimbă, haina se verifică din nou.</summary>
    private static string FileStamp(string id)
    {
        var (g, dlc, name) = SplitId(id);
        if (!Ydds.TryGetValue($"{g}|{dlc}|{name}.ydd", out var o)) return "0";
        if (o is string p) { var fi = new FileInfo(p); return $"{fi.Length}-{fi.LastWriteTimeUtc.Ticks}"; }
        return ((RpfFileEntry)o).GetFileSize().ToString();
    }

    private static string Inspect(GarmentInfo gi)
    {
        if (gi.Variants == null || gi.Variants.Length == 0) return "fără textură";
        var (g, dlc, name) = SplitId(gi.Id);
        if (!Ydds.TryGetValue($"{g}|{dlc}|{name}.ydd", out var o)) return "fără model 3D";
        if (o is string ep && dlc.StartsWith("imp_") && IsEscrowFile(ep))
        {
            // mod cumpărat (criptat): forma nu se poate verifica, doar textura
            try { var pt = Texture(gi.Id, gi.Variants[0], 64); return pt.rgba == null ? "textură lipsă" : PlaceholderTexture(pt.rgba); }
            catch { return "textură lipsă"; }
        }
        var ydd = LoadYdd(o);
        if (ydd == null && _rpf == null) throw new OperationCanceledException();
        var drawable = ydd?.Drawables?.FirstOrDefault();
        var geoms = (drawable?.DrawableModels?.High ?? Array.Empty<DrawableModel>())
            .Where(m => m?.Geometries != null).SelectMany(m => m.Geometries)
            .Where(x => x?.VertexData?.VertexBytes != null && x.IndexBuffer?.Indices != null).ToList();
        int verts = 0, tris = 0;
        float x0 = float.MaxValue, y0 = float.MaxValue, z0 = float.MaxValue, x1 = float.MinValue, y1 = float.MinValue, z1 = float.MinValue;
        foreach (var geo in geoms)
        {
            var vd = geo.VertexData;
            verts += vd.VertexCount;
            tris += geo.IndexBuffer.Indices.Length / 3;
            for (int v = 0; v < vd.VertexCount; v++)
            {
                var (x, y, z) = Read3(vd, v, 0);
                if (x < x0) x0 = x; if (x > x1) x1 = x;
                if (y < y0) y0 = y; if (y > y1) y1 = y;
                if (z < z0) z0 = z; if (z > z1) z1 = z;
            }
        }
        if (verts == 0 || tris == 0) return "fără model 3D";
        if (tris < 8) return "model gol";
        var dims = new[] { x1 - x0, y1 - y0, z1 - z0 }.OrderBy(d => d).ToArray();
        if (dims[2] < 0.03f) return "model minuscul";
        if (!gi.Physics && dims[0] < 0.002f) return "placă plată, nu e haină";

        (int w, int h, byte[] px) t;
        try { t = Texture(gi.Id, gi.Variants[0], 64); }
        catch { if (_rpf == null && o is RpfFileEntry) throw new OperationCanceledException(); return "textură lipsă"; }
        if (t.px == null || t.px.Length < t.w * t.h * 4) return "textură lipsă";
        if (t.w <= 16 && t.h <= 16) return "textură goală";
        return PlaceholderTexture(t.px);
    }

    /// <summary>Textura de umplutură: carouri gri, magenta „lipsă”, sau complet transparentă.</summary>
    private static string PlaceholderTexture(byte[] px)
    {
        int n = px.Length / 4, clear = 0, magenta = 0, gray = 0;
        var colors = new HashSet<int>();
        int lumMin = 255, lumMax = 0;
        for (int i = 0; i < n; i++)
        {
            int r = px[i * 4], gg = px[i * 4 + 1], b = px[i * 4 + 2], a = px[i * 4 + 3];
            if (a < 10) { clear++; continue; }
            if (r > 180 && b > 180 && gg < 90) magenta++;
            if (Math.Abs(r - gg) < 10 && Math.Abs(gg - b) < 10) gray++;
            if (colors.Count < 8) colors.Add((r >> 4) << 8 | (gg >> 4) << 4 | (b >> 4));
            int lum = (r * 3 + gg * 6 + b) / 10;
            if (lum < lumMin) lumMin = lum; if (lum > lumMax) lumMax = lum;
        }
        int solid = n - clear;
        if (solid < n * 0.02) return "textură invizibilă";
        if (magenta > solid * 0.6) return "textură lipsă (magenta)";
        if (gray > solid * 0.97 && colors.Count >= 2 && colors.Count <= 4 && lumMax - lumMin > 60) return "textură de umplutură (carouri)";
        return null;
    }

    private static (string g, string dlc, string name) SplitId(string id)
    {
        // hainele din mod-urile de înlocuire, transformate în add-on: id-ul vechi (din proiectele salvate) duce la cel nou
        if (id != null && Aliases.TryGetValue(id, out var alias)) id = alias;
        var p = (id ?? "").Split('|');
        if (p.Length != 3) throw new ArgumentException("Id de haină invalid");
        return (p[0], p[1], p[2]);
    }

    /// <summary>
    /// Modelul hainei într-un format binar simplu pentru editor (CSM1):
    /// „CSM1”, nr. de piese; pentru fiecare: nr. vârfuri, nr. indici, poziții xyz, normale xyz, uv, indici (uint32).
    /// Coordonatele sunt convertite din GTA (Z în sus) în Y în sus.
    /// </summary>
    public static byte[] Mesh(string id)
    {
        if (MeshCache.TryGetValue(id, out var cached)) return cached;
        var (g, dlc, name) = SplitId(id);
        if (!Ydds.TryGetValue($"{g}|{dlc}|{name}.ydd", out var o)) throw new FileNotFoundException(name);
        if (o is string ep && dlc.StartsWith("imp_") && IsEscrowFile(ep)) return CardMesh(name);
        var ydd = LoadYdd(o);
        var drawable = ydd?.Drawables?.FirstOrDefault() ?? throw new InvalidDataException("Modelul nu are geometrie");
        var models = drawable.DrawableModels?.High ?? Array.Empty<DrawableModel>();

        using var ms = new MemoryStream();
        using var w = new BinaryWriter(ms);
        w.Write("CSM1"u8.ToArray());
        var geoms = models.Where(mm => mm?.Geometries != null).SelectMany(mm => mm.Geometries).Where(x => x?.VertexData?.VertexBytes != null && x.IndexBuffer?.Indices != null).ToList();
        w.Write(geoms.Count);
        foreach (var geo in geoms)
        {
            var vd = geo.VertexData;
            var info = vd.Info;
            int n = vd.VertexCount;
            var idx = geo.IndexBuffer.Indices;
            w.Write(n);
            w.Write(idx.Length);
            var pose = ClothShaders.Contains(geo.Shader?.Name.Hash ?? 0) ? ClothPose(g, dlc, name, n) : null;
            for (int v = 0; v < n; v++)
            {
                var (x, y, z) = pose != null ? (pose[v].X, pose[v].Y, pose[v].Z) : Read3(vd, v, 0);
                w.Write(x); w.Write(z); w.Write(-y);
            }
            bool hasN = ((info.Flags >> 3) & 1) == 1;
            for (int v = 0; v < n; v++) { var (x, y, z) = hasN ? Read3(vd, v, 3) : (0f, 0f, 1f); w.Write(x); w.Write(z); w.Write(-y); }
            bool hasUv = ((info.Flags >> 6) & 1) == 1;
            for (int v = 0; v < n; v++) { var (u, t) = hasUv ? Read2(vd, v, 6) : (0f, 0f); w.Write(u); w.Write(t); }
            foreach (var i in idx) w.Write((uint)i);
        }
        w.Flush();
        var bytes = ms.ToArray();
        MeshCache[id] = bytes;
        return bytes;
    }

    private static int Offset(VertexData vd, int v, int sem) => v * vd.Info.Stride + vd.Info.GetComponentOffset(sem);

    private static (float, float, float) Read3(VertexData vd, int v, int sem)
    {
        var b = vd.VertexBytes;
        int o = Offset(vd, v, sem);
        switch (vd.Info.GetComponentType(sem))
        {
            case VertexComponentType.Float3:
            case VertexComponentType.Float4:
                return (BitConverter.ToSingle(b, o), BitConverter.ToSingle(b, o + 4), BitConverter.ToSingle(b, o + 8));
            case VertexComponentType.Half4:
                return ((float)BitConverter.ToHalf(b, o), (float)BitConverter.ToHalf(b, o + 2), (float)BitConverter.ToHalf(b, o + 4));
            case VertexComponentType.RGBA8SNorm:
                return ((sbyte)b[o] / 127f, (sbyte)b[o + 1] / 127f, (sbyte)b[o + 2] / 127f);
            case VertexComponentType.Colour:
            case VertexComponentType.UByte4:
                return (b[o] / 127.5f - 1f, b[o + 1] / 127.5f - 1f, b[o + 2] / 127.5f - 1f);
            default:
                return (0, 0, 0);
        }
    }

    private static (float, float) Read2(VertexData vd, int v, int sem)
    {
        var b = vd.VertexBytes;
        int o = Offset(vd, v, sem);
        switch (vd.Info.GetComponentType(sem))
        {
            case VertexComponentType.Float2:
            case VertexComponentType.Float3:
            case VertexComponentType.Float4:
                return (BitConverter.ToSingle(b, o), BitConverter.ToSingle(b, o + 4));
            case VertexComponentType.Half2:
            case VertexComponentType.Half4:
                return ((float)BitConverter.ToHalf(b, o), (float)BitConverter.ToHalf(b, o + 2));
            default:
                return (0, 0);
        }
    }

    /// <summary>Numele fișierului de textură pentru o haină și o variantă (a, b…), cu sufixul de rasă potrivit.</summary>
    private static object FindTexture(string id, string variant)
    {
        var (g, dlc, name) = SplitId(id);
        var m = YddRx.Match(name + ".ydd");
        if (!m.Success) return null;
        var basen = $"{m.Groups[1].Value}_diff_{m.Groups[2].Value}_{variant}";
        string[] races = m.Groups[3].Value == "u" ? new[] { "uni", "whi" } : new[] { "whi", "uni", "bla", "lat", "chi", "pak" };
        foreach (var r in races)
            if (Ytds.TryGetValue($"{g}|{dlc}|{basen}_{r}.ytd", out var e)) return e;
        if (Ytds.TryGetValue($"{g}|{dlc}|{basen}.ytd", out var e2)) return e2;
        // orice rasă există
        var prefix = $"{g}|{dlc}|{basen}_";
        return Ytds.FirstOrDefault(kv => kv.Key.StartsWith(prefix)).Value;
    }

    /// <summary>Toate fișierele de textură ale variantei (câte unul pe rasă: _uni, _whi, _bla, _lat, _chi, _pak).</summary>
    private static List<object> FindTextures(string id, string variant)
    {
        var list = new List<object>();
        var (g, dlc, name) = SplitId(id);
        var m = YddRx.Match(name + ".ydd");
        if (!m.Success) return list;
        var basen = $"{m.Groups[1].Value}_diff_{m.Groups[2].Value}_{variant}";
        foreach (var r in new[] { "uni", "whi", "bla", "lat", "chi", "pak" })
            if (Ytds.TryGetValue($"{g}|{dlc}|{basen}_{r}.ytd", out var e)) list.Add(e);
        if (Ytds.TryGetValue($"{g}|{dlc}|{basen}.ytd", out var e2)) list.Add(e2);
        if (list.Count == 0 && FindTexture(id, variant) is object one) list.Add(one);
        return list;
    }

    /// <summary>
    /// Construiește un .ytd nou pentru haina dată: pornește de la .ytd-ul original al variantei (același nume intern
    /// de textură, ca jocul să-l recunoască) și pune textura desenată (DDS cu mipmap-uri) în locul celei vechi.
    /// Întoarce numele de fișier FiveM (cu prefixul pachetului) și conținutul.
    /// </summary>
    public static (string file, byte[] data) BuildYtd(string id, string variant, byte[] dds)
    {
        var entry = FindTexture(id, variant) ?? throw new FileNotFoundException("Nu găsesc textura originală a variantei " + variant.ToUpperInvariant());
        var ytd = LoadYtd(entry) ?? throw new InvalidDataException("Textura originală nu se poate citi");
        var list = ytd.TextureDict.Textures.data_items.ToList();
        var main = list.OrderBy(t => IsAuxTexture(t.Name) ? 1 : 0).ThenByDescending(t => t.Width * t.Height).First();
        var nt = DDSIO.GetTexture(dds);
        nt.Name = main.Name;
        nt.NameHash = main.NameHash;
        list[list.IndexOf(main)] = nt;
        ytd.TextureDict.BuildFromTextureList(list);
        var data = ytd.Save();

        var (g, dlc, _) = SplitId(id);
        string file;
        if (entry is string path) file = !Path.GetFileName(path).Contains('^') && IsReplacementMod(id) ? $"mp_{g}_freemode_01^" + Path.GetFileName(path).ToLowerInvariant() : Path.GetFileName(path);
        else
        {
            var folder = $"mp_{g}_freemode_01" + (dlc == "base" ? "" : "_" + dlc);
            file = folder + "^" + ((RpfFileEntry)entry).Name;
        }
        return (file, data);
    }

    /// <summary>
    /// Pentru proba live în joc: unde e textura hainei în GTA (dicționarul și numele texturii din .ytd-ul original)
    /// și cât e de mare. Dicționarul are forma „mp_m_freemode_01_mp_m_heist/jbib_diff_003_a_uni” (ca la streaming, cu „/” în loc de „^”).
    /// </summary>
    public static GameTexture TextureTarget(string id, string variant)
    {
        var entry = FindTexture(id, variant);
        if (entry == null) return null;
        var (g, dlc, name) = SplitId(id);
        var baseFolder = $"mp_{g}_freemode_01" + (dlc == "base" ? "" : "_" + dlc);
        var folder = baseFolder;
        // toate variantele de rasă ale texturii (_uni, _whi, _bla…): jocul o alege după fața pedului, deci le înlocuim pe toate
        var targets = new List<string[]>();
        Texture main = null;
        foreach (var e in FindTextures(id, variant))
        {
            var ytd = LoadYtd(e);
            var t = ytd?.TextureDict?.Textures?.data_items?.OrderBy(x => IsAuxTexture(x.Name) ? 1 : 0).ThenByDescending(x => x.Width * x.Height).FirstOrDefault();
            if (t == null) continue;
            main ??= t;
            // folderul real din arhiva jocului (nu cel reconstruit din id), ca numele dicționarului să fie exact cel din joc
            string file;
            if (e is string path)
            {
                file = Path.GetFileNameWithoutExtension(path);
                // mod de înlocuire: în joc textura stă în dicționarul pedului de bază
                if (!file.Contains('^') && IsReplacementMod(id)) file = $"mp_{g}_freemode_01^" + file;
            }
            else
            {
                var re = (RpfFileEntry)e;
                var dir = Path.GetFileName(Path.GetDirectoryName(re.Path ?? "") ?? "");
                file = (string.IsNullOrEmpty(dir) || !dir.StartsWith("mp_", StringComparison.OrdinalIgnoreCase) ? baseFolder : dir) + "^" + Path.GetFileNameWithoutExtension(re.Name);
                Log($"probă live: {id} {variant} → {re.Path} (textura „{t.Name}”, {t.Width}x{t.Height})");
            }
            var parts = file.Split('^');
            if (parts.Length == 2)
            {
                folder = parts[0];
                foreach (var d in new[] { parts[0] + "/" + parts[1], parts[0] + "\\" + parts[1], parts[1] }) targets.Add(new[] { d, t.Name });
            }
            else targets.Add(new[] { file, t.Name });
        }
        if (main == null) return null;
        var m = YddRx.Match(name + ".ydd");
        return new GameTexture
        {
            Targets = targets, Txn = main.Name, Width = main.Width, Height = main.Height,
            // textură „pe piele” (_whi, _bla…): jocul o amestecă cu pielea pedului, deci trebuie refăcut amestecul
            Blend = targets.Any(x => System.Text.RegularExpressions.Regex.IsMatch(x[1], "_(whi|bla|lat|chi|pak)$", System.Text.RegularExpressions.RegexOptions.IgnoreCase)),
            Gender = g, Dlc = IsReplacementMod(id) ? "base" : dlc, Folder = folder,
            Component = m.Success ? m.Groups[1].Value : "",
            Drawable = m.Success ? int.Parse(m.Groups[2].Value) : 0,
        };
    }

    /// <summary>Haina are fizică (.yld): miniatura ei se reface cu forma din fizică.</summary>
    public static bool HasPhysics(string id) => Ylds.Contains(id ?? "");

    /// <summary>Folderul original al unei haine importate (null pentru hainele din joc).</summary>
    public static string ImportRoot(string id)
    {
        var (_, dlc, _) = SplitId(id);
        return ImportRoots.TryGetValue(dlc, out var d) ? d : null;
    }

    /// <summary>
    /// Mod „de înlocuire” (pentru single player, de pe gta5-mods): fișiere fără fxmanifest și fără prefixul colecției
    /// (lowr_020_u.ydd, nu mp_m_freemode_01_x^lowr_000_u.ydd). Înlocuiește haina cu același număr din jocul de bază.
    /// </summary>
    public static bool IsReplacementMod(string id)
    {
        var root = ImportRoot(id);
        if (root == null || !Directory.Exists(root)) return false;
        var (g, dlc, name) = SplitId(id);
        if (!Ydds.TryGetValue($"{g}|{dlc}|{name}.ydd", out var o) || o is not string p || Path.GetFileName(p).Contains('^')) return false;
        return IsReplacementFolder(root);
    }

    public static bool IsReplacementFolder(string root) =>
        !Directory.EnumerateFiles(root, "fxmanifest.lua", SearchOption.AllDirectories).Any()
        && !Directory.EnumerateFiles(root, "__resource.lua", SearchOption.AllDirectories).Any()
        && Directory.EnumerateFiles(root, "*.ydd", SearchOption.AllDirectories).Any(f => !Path.GetFileName(f).Contains('^'));

    /// <summary>Numele cu care fișierul unui mod de înlocuire trebuie pus în stream/ ca să înlocuiască haina pedului freemode.</summary>
    public static string ReplacementStreamName(string file)
    {
        var lower = file.ToLowerInvariant();
        var g = lower.Contains("mp_f_freemode") || lower.Contains("female") || lower.Contains("femei") ? "f" : "m";
        return $"mp_{g}_freemode_01^" + Path.GetFileName(file).ToLowerInvariant();
    }

    /// <summary>Calea fișierului .ytd al variantei, pentru o haină importată (ca să-l înlocuim în copie).</summary>
    public static string ImportTexturePath(string id, string variant) => FindTexture(id, variant) as string;

    /// <summary>Textura diffuse ca RGBA (rând 0 = sus), cea mai mare treaptă care nu depășește maxSize.</summary>
    public static (int w, int h, byte[] rgba) Texture(string id, string variant, int maxSize)
    {
        var entry = FindTexture(id, variant) ?? throw new FileNotFoundException("Textura lipsește");
        var ytd = LoadYtd(entry);
        // unele .ytd au mai multe texturi: luăm diffuse-ul (cea mai mare)
        var tex = ytd?.TextureDict?.Textures?.data_items?.OrderBy(t => IsAuxTexture(t.Name) ? 1 : 0).ThenByDescending(t => t.Width * t.Height).FirstOrDefault() ?? throw new InvalidDataException("Textura e goală");
        int mip = 0, w = tex.Width, h = tex.Height;
        while ((w > maxSize || h > maxSize) && mip < tex.Levels - 1) { mip++; w = Math.Max(1, w >> 1); h = Math.Max(1, h >> 1); }
        var px = DDSIO.GetPixels(tex, mip);
        if (maxSize >= 1024)
        {
            int clear = 0; for (int i = 3; i < px.Length; i += 4) if (px[i] < 10) clear++;
            Log($"textura {id} {variant}: {tex.Width}x{tex.Height} {tex.Format}, {ytd.TextureDict.Textures.data_items.Length} texturi în ytd, transparent {100 * clear / Math.Max(1, px.Length / 4)}%");
        }
        return (w, h, px);
    }
    private static bool IsAuxTexture(string n)
    {
        n = (n ?? "").ToLowerInvariant();
        return n.Contains("normal") || n.Contains("spec") || n.EndsWith("_n") || n.EndsWith("_s");
    }

    /// <summary>
    /// Normal map-ul original al hainei (cutele, cusăturile), din .ydd (dicționarul încorporat) sau dintr-un .ytd cu același nume.
    /// Întoarce RGBA cu normala în RGB (convenția DirectX: verde în jos), sau null dacă haina n-are.
    /// </summary>
    public static (int w, int h, byte[] rgba)? NormalMap(string id, int maxSize)
    {
        var (g, dlc, name) = SplitId(id);
        if (!Ydds.TryGetValue($"{g}|{dlc}|{name}.ydd", out var o)) return null;
        var drawable = LoadYdd(o)?.Drawables?.FirstOrDefault();
        var sg = drawable?.ShaderGroup;
        if (sg == null) return null;
        string want = null;
        foreach (var sh in sg.Shaders?.data_items ?? Array.Empty<ShaderFX>())
        {
            var pl = sh?.ParametersList;
            if (pl?.Parameters == null || pl.Hashes == null) continue;
            for (int i = 0; i < pl.Parameters.Length && i < pl.Hashes.Length; i++)
                if ((uint)pl.Hashes[i] == 1186448975u && pl.Parameters[i]?.Data is TextureBase tb && !string.IsNullOrEmpty(tb.Name)) { want = tb.Name; break; }
            if (want != null) break;
        }
        Texture tex = null;
        var embedded = sg.TextureDictionary?.Textures?.data_items;
        if (embedded != null)
            tex = embedded.FirstOrDefault(t => want != null && string.Equals(t.Name, want, StringComparison.OrdinalIgnoreCase))
               ?? embedded.FirstOrDefault(t => (t.Name ?? "").Contains("normal", StringComparison.OrdinalIgnoreCase) || (t.Name ?? "").EndsWith("_n", StringComparison.OrdinalIgnoreCase));
        if (tex == null && want != null && Ytds.TryGetValue($"{g}|{dlc}|{want}.ytd", out var ye))
        {
            var ytd = LoadYtd(ye);
            tex = ytd?.TextureDict?.Textures?.data_items?.FirstOrDefault();
        }
        if (tex == null) return null;

        int mip = 0, w = tex.Width, h = tex.Height;
        while ((w > maxSize || h > maxSize) && mip < tex.Levels - 1) { mip++; w = Math.Max(1, w >> 1); h = Math.Max(1, h >> 1); }
        var px = DDSIO.GetPixels(tex, mip);
        if (px == null || px.Length < w * h * 4) return null;

        // BC5 / DXT5nm: doar X și Y sunt salvate; refacem Z (albastrul)
        var fmt = tex.Format.ToString();
        long sumR = 0, sumB = 0;
        int n = w * h;
        for (int i = 0; i < n; i++) { sumR += px[i * 4]; sumB += px[i * 4 + 2]; }
        bool xInAlpha = fmt.Contains("DXT5") && sumR / n > 240;
        bool rebuildZ = fmt.Contains("ATI2") || xInAlpha || sumB / n < 60;
        if (rebuildZ)
        {
            for (int i = 0; i < n; i++)
            {
                int k = i * 4;
                double x = (xInAlpha ? px[k + 3] : px[k]) / 127.5 - 1, y = px[k + 1] / 127.5 - 1;
                double z = Math.Sqrt(Math.Max(0, 1 - x * x - y * y));
                px[k] = (byte)Math.Round((x + 1) * 127.5);
                px[k + 2] = (byte)Math.Round((z + 1) * 127.5);
                px[k + 3] = 255;
            }
        }
        else for (int i = 0; i < n; i++) px[i * 4 + 3] = 255;
        Log($"normal map {id}: {tex.Name} {tex.Width}x{tex.Height} {fmt}{(rebuildZ ? " (Z refăcut)" : "")}");
        return (w, h, px);
    }
#else
    private static void UnloadGame() { }
    public static void StartCheck() { }
    private static string Stamp(string id) => throw new NotSupportedException();
    public static GameTexture TextureTarget(string id, string variant) => null;
    public static (int w, int h, byte[] rgba)? NormalMap(string id, int maxSize) => null;
    private static void Load()
    {
        State = "missing";
        Message = "Build-ul acesta nu conține cititorul de fișiere GTA.";
    }
    public static byte[] Mesh(string id) => throw new NotSupportedException();
    public static int ImportFolder(string dir, bool remember = true) => throw new NotSupportedException();
    public static (string file, byte[] data) BuildYtd(string id, string variant, byte[] dds) => throw new NotSupportedException();
    public static string ImportRoot(string id) => null;
    public static bool IsReplacementMod(string id) => false;
    public static bool IsReplacementFolder(string root) => false;
    public static string ReplacementStreamName(string file) => Path.GetFileName(file);
    public static bool IsProtected(string id) => false;
    public static List<string> ImportFolders() => new();
    public static string ResourceDir(string id) => null;
    public static bool HasPhysics(string id) => false;
    public static string ImportTexturePath(string id, string variant) => null;
    public static (int w, int h, byte[] rgba) Texture(string id, string variant, int maxSize) => throw new NotSupportedException();
#endif

    /// <summary>PNG din RGBA.</summary>
    public static byte[] Png(int w, int h, byte[] rgba)
    {
        var bgra = new byte[w * h * 4];
        for (int i = 0; i < w * h; i++)
        {
            bgra[i * 4] = rgba[i * 4 + 2]; bgra[i * 4 + 1] = rgba[i * 4 + 1]; bgra[i * 4 + 2] = rgba[i * 4]; bgra[i * 4 + 3] = rgba[i * 4 + 3];
        }
        var src = BitmapSource.Create(w, h, 96, 96, PixelFormats.Bgra32, null, bgra, w * 4);
        src.Freeze();
        var enc = new PngBitmapEncoder();
        enc.Frames.Add(BitmapFrame.Create(src));
        using var ms = new MemoryStream();
        enc.Save(ms);
        return ms.ToArray();
    }

    private static string Thumb3dPath(string id) =>
        Path.Combine(CacheDir, "thumbs3d", Convert.ToHexString(System.Security.Cryptography.SHA1.HashData(System.Text.Encoding.UTF8.GetBytes(HasPhysics(id) ? id + "|cloth" : id))) + ".webp");

    /// <summary>Miniatura 3D randată de editor (null dacă nu e făcută încă).</summary>
    public static byte[] Thumb3d(string id) { var f = Thumb3dPath(id); return File.Exists(f) ? File.ReadAllBytes(f) : null; }

    public static void SaveThumb3d(string id, byte[] data)
    {
        var f = Thumb3dPath(id);
        Directory.CreateDirectory(Path.GetDirectoryName(f));
        File.WriteAllBytes(f, data);
    }

    /// <summary>Miniatura unei haine (textura variantei „a”), păstrată pe disc.</summary>
    public static byte[] Thumb(string id)
    {
        var file = Path.Combine(CacheDir, "thumbs", Convert.ToHexString(System.Security.Cryptography.SHA1.HashData(System.Text.Encoding.UTF8.GetBytes(id))) + ".png");
        if (File.Exists(file)) return File.ReadAllBytes(file);
        var g = Garments.FirstOrDefault(x => x.Id == id);
        var (w, h, px) = Texture(id, g?.Variants?.FirstOrDefault() ?? "a", 128);
        var png = Png(w, h, px);
        Directory.CreateDirectory(Path.GetDirectoryName(file));
        File.WriteAllBytes(file, png);
        return png;
    }
}

/// <summary>Textura unei haine din joc, așa cum o vede FiveM (pentru proba live).</summary>
public sealed class GameTexture
{
    /// <summary>Perechi [dicționar, nume textură] de înlocuit în joc (toate rasele, toate formele numelui).</summary>
    public List<string[]> Targets { get; set; }
    public bool Blend { get; set; }
    public string Txn { get; set; }
    public int Width { get; set; }
    public int Height { get; set; }
    public string Gender { get; set; }
    public string Dlc { get; set; }
    public string Folder { get; set; }
    public string Component { get; set; }
    public int Drawable { get; set; }
}
