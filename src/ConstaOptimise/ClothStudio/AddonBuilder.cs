#if CLOTH_GTA || CW_LAB
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml;
using CodeWalker.GameFiles;

namespace ConstaOptimise.ClothStudio;

/// <summary>
/// Transformă un mod „de înlocuire” (single player: lowr_020_u.ydd, lowr_diff_020_a_uni.ytd, fără fxmanifest)
/// într-un pachet „add-on” FiveM cu colecția lui: fișierele cu prefixul colecției, .ymt-ul colecției, shop meta și fxmanifest.
/// Așa haina nu mai înlocuiește nimic din joc și nu se încurcă cu hainele de bază (numărul de texturi, numele lor).
/// </summary>
public static class AddonBuilder
{
    private static readonly Regex Ydd = new(@"^(?<c>[a-z]+)_(?<n>\d{3})_(?<s>[ur])\.ydd$", RegexOptions.IgnoreCase);
    private static readonly Regex Ytd = new(@"^(?<c>[a-z]+)_diff_(?<n>\d{3})_(?<v>[a-z])_(?<r>[a-z]+)\.ytd$", RegexOptions.IgnoreCase);
    private static readonly Regex Yld = new(@"^(?<c>[a-z]+)_(?<n>\d{3})_(?<s>[ur])\.yld$", RegexOptions.IgnoreCase);

    private static readonly Dictionary<string, int> CompIds = new()
    {
        ["head"] = 0, ["berd"] = 1, ["hair"] = 2, ["uppr"] = 3, ["lowr"] = 4, ["hand"] = 5,
        ["feet"] = 6, ["teef"] = 7, ["accs"] = 8, ["task"] = 9, ["decl"] = 10, ["jbib"] = 11,
    };
    private static readonly string[] CompEnum =
    {
        "PV_COMP_HEAD", "PV_COMP_BERD", "PV_COMP_HAIR", "PV_COMP_UPPR", "PV_COMP_LOWR", "PV_COMP_HAND",
        "PV_COMP_FEET", "PV_COMP_TEEF", "PV_COMP_ACCS", "PV_COMP_TASK", "PV_COMP_DECL", "PV_COMP_JBIB",
    };
    // texId pentru texturile „pe piele” (_r): uni=0, whi=1, bla=2, chi=3, lat=4, ara=5, bal=6, jap=7, kor=8, ita=9, pak=10
    private static readonly string[] Races = { "uni", "whi", "bla", "chi", "lat", "ara", "bal", "jap", "kor", "ita", "pak" };

    /// <summary>Scheletul pedului freemode din joc: tag-ul osului → indexul lui („m” / „f”). Îl dă GtaWardrobe din arhivele GTA.</summary>
    public static Func<string, IReadOnlyDictionary<ushort, int>> PedSkeleton;
    /// <summary>Poziția de repaus a fiecărui os al pedului (tag → transformarea absolută), pentru potrivirea vârfurilor.</summary>
    public static Func<string, IReadOnlyDictionary<ushort, SharpDX.Matrix>> PedBindPose;

    /// <summary>
    /// Unele mod-uri au în .ydd un schelet propriu, mic (14 oase: pelvis, coapse, gambe…), iar vârfurile arată spre oasele lui.
    /// Ca haină add-on, jocul le leagă de oasele pedului cu același număr, deci haina se întinde aiurea (până la umăr).
    /// Le legăm de oasele pedului după numele (tag-ul) lor și scoatem scheletul propriu, ca la hainele făcute corect.
    /// Întoarce null dacă nu e nevoie (sau nu se poate).
    /// </summary>
    public static byte[] FixEmbeddedSkeleton(byte[] ydd, IReadOnlyDictionary<ushort, int> ped, List<string> notes, string label, IReadOnlyDictionary<ushort, SharpDX.Matrix> pedPose = null)
    {
        var y = new YddFile();
        y.Load(ydd);
        bool changed = PlainPedShaders(y, notes, label);
        var mapLog = new SortedDictionary<string, int>();
        if (ped == null || ped.Count == 0) return changed ? y.Save() : null;
        // numerele oaselor pe care le folosesc hainele din joc (verificate pe pantaloni care merg); dacă scheletul citit
        // din joc dă alt număr pentru ele, ne luăm după astea (ordinea folosită de haine poate diferi de cea din .yft)
        var known = new Dictionary<ushort, int> { [11816] = 1, [58271] = 2, [63931] = 3, [14201] = 4, [51826] = 14, [36864] = 15, [52301] = 16, [23639] = 26, [6442] = 27 };
        var fixedPed = new Dictionary<ushort, int>(ped);
        var differs = known.Where(k => ped.TryGetValue(k.Key, out var pi) && pi != k.Value).ToList();
        if (differs.Count > 0)
        {
            notes.Add($"{label}: scheletul din joc are altă ordine ({string.Join(", ", differs.Select(k => $"{k.Key}: {ped[k.Key]}→{k.Value}"))}); folosesc ordinea hainelor");
            foreach (var k in known) fixedPed[k.Key] = k.Value;
        }
        ped = fixedPed;
        int boneCount = Math.Max(ped.Values.Max() + 1, 107);
        if (boneCount > 255) { notes.Add($"{label}: scheletul pedului are {boneCount} oase, nu pot lega"); return changed ? y.Save() : null; }
        foreach (var d in y.Drawables ?? Array.Empty<Drawable>())
        {
            var bones = d.Skeleton?.Bones?.Items;
            if (bones == null || bones.Length == 0) continue;
            var lods = new[] { d.DrawableModels?.High, d.DrawableModels?.Med, d.DrawableModels?.Low, d.DrawableModels?.VLow };
            foreach (var models in lods)
                foreach (var m in models ?? Array.Empty<DrawableModel>())
                {
                    if (m?.Geometries == null) continue;
                    foreach (var g in m.Geometries)
                    {
                        var ids = g?.BoneIds;
                        var vd = g?.VertexData;
                        if (ids == null || vd?.VertexBytes == null) continue;
                        var remap = new int[ids.Length];
                        for (int s = 0; s < ids.Length; s++)
                        {
                            var bi = ids[s];
                            if (bi >= bones.Length || !ped.TryGetValue(bones[bi].Tag, out var p))
                            {
                                notes.Add($"{label}: osul {(bi < bones.Length ? bones[bi].Name : bi.ToString())} nu există la ped");
                                return changed ? y.Save() : null;
                            }
                            remap[s] = p;
                            if (!mapLog.ContainsKey(bones[bi].Name ?? bi.ToString())) mapLog[bones[bi].Name ?? bi.ToString()] = p;
                        }
                        var info = vd.Info;
                        if (((info.Flags >> 2) & 1) == 0) continue; // fără BlendIndices
                        int off = info.GetComponentOffset(2), stride = vd.VertexStride;
                        var bytes = vd.VertexBytes;
                        // scheletul mod-ului poate sta altfel decât al pedului (coapse mai sus/jos, rotite): mutăm vârfurile
                        // ca, legate de oasele pedului, să stea exact unde stăteau pe scheletul lor (altfel apar cusături și fațete)
                        if (pedPose != null && ((info.Flags >> 1) & 1) != 0)
                        {
                            var fix = new SharpDX.Matrix[ids.Length];
                            for (int s2 = 0; s2 < ids.Length; s2++)
                            {
                                var b = bones[ids[s2]];
                                fix[s2] = pedPose.TryGetValue(b.Tag, out var pa) ? SharpDX.Matrix.Invert(b.AbsTransform) * pa : SharpDX.Matrix.Identity;
                            }
                            int ow = info.GetComponentOffset(1), op = info.GetComponentOffset(0);
                            bool hasN = ((info.Flags >> 3) & 1) != 0, hasT = ((info.Flags >> 14) & 1) != 0;
                            int on = hasN ? info.GetComponentOffset(3) : -1, ot = hasT ? info.GetComponentOffset(14) : -1;
                            float maxMove = 0;
                            for (int v = 0; v < vd.VertexCount; v++)
                            {
                                int vb = v * stride;
                                var bm = new SharpDX.Matrix();
                                float wsum = 0;
                                for (int k = 0; k < 4; k++)
                                {
                                    float w = bytes[vb + ow + k] / 255f;
                                    int slot = bytes[vb + off + k];
                                    if (w <= 0 || slot >= fix.Length) continue;
                                    bm += fix[slot] * w; wsum += w;
                                }
                                if (wsum <= 0) continue;
                                bm /= wsum;
                                var pos = new SharpDX.Vector3(BitConverter.ToSingle(bytes, vb + op), BitConverter.ToSingle(bytes, vb + op + 4), BitConverter.ToSingle(bytes, vb + op + 8));
                                var np = SharpDX.Vector3.TransformCoordinate(pos, bm);
                                maxMove = Math.Max(maxMove, (np - pos).Length());
                                BitConverter.GetBytes(np.X).CopyTo(bytes, vb + op); BitConverter.GetBytes(np.Y).CopyTo(bytes, vb + op + 4); BitConverter.GetBytes(np.Z).CopyTo(bytes, vb + op + 8);
                                if (hasN && info.GetComponentType(3) == VertexComponentType.Float3)
                                {
                                    var n = SharpDX.Vector3.Normalize(SharpDX.Vector3.TransformNormal(new SharpDX.Vector3(BitConverter.ToSingle(bytes, vb + on), BitConverter.ToSingle(bytes, vb + on + 4), BitConverter.ToSingle(bytes, vb + on + 8)), bm));
                                    BitConverter.GetBytes(n.X).CopyTo(bytes, vb + on); BitConverter.GetBytes(n.Y).CopyTo(bytes, vb + on + 4); BitConverter.GetBytes(n.Z).CopyTo(bytes, vb + on + 8);
                                }
                                if (hasT && info.GetComponentType(14) == VertexComponentType.Float4)
                                {
                                    var t = SharpDX.Vector3.Normalize(SharpDX.Vector3.TransformNormal(new SharpDX.Vector3(BitConverter.ToSingle(bytes, vb + ot), BitConverter.ToSingle(bytes, vb + ot + 4), BitConverter.ToSingle(bytes, vb + ot + 8)), bm));
                                    BitConverter.GetBytes(t.X).CopyTo(bytes, vb + ot); BitConverter.GetBytes(t.Y).CopyTo(bytes, vb + ot + 4); BitConverter.GetBytes(t.Z).CopyTo(bytes, vb + ot + 8);
                                }
                            }
                            if (maxMove > 0.001f) notes.Add($"{label}: vârfuri potrivite pe scheletul pedului (mutare maximă {maxMove * 100:0.0} cm)");
                        }
                        for (int v = 0; v < vd.VertexCount; v++)
                            for (int k = 0; k < 4; k++)
                            {
                                int at = v * stride + off + k;
                                int slot = bytes[at];
                                bytes[at] = (byte)(slot < remap.Length ? remap[slot] : 0);
                            }
                        g.BoneIds = Enumerable.Range(0, boneCount).Select(i => (ushort)i).ToArray();
                        changed = true;
                    }
                    m.SkeletonBindUnk1 = (byte)boneCount;
                }
            d.Skeleton = null;
        }
        if (!changed) return null;
        if (mapLog.Count > 0) notes.Add($"{label}: oase → {string.Join(", ", mapLog.Select(k => $"{k.Key}={k.Value}"))}");
        notes.Add($"{label}: gata de purtat ca add-on");
        return y.Save();
    }

    private const uint PedEnveff = 3678503582;      // „ped_enveff”: peste textură pune un strat de murdărie/zăpadă (ENVEFF_Gray)
    private const uint PedShader = 886638433;       // „ped”, shader-ul obișnuit al hainelor
    private const uint PedSps = 540746503;          // „ped.sps”

    /// <summary>
    /// Haine făcute cu shader-ul „ped_enveff”: jocul le pune deasupra un strat gri, pătat (efectul de mediu), deci în joc arată
    /// altfel decât în studio. Le trecem pe „ped” (ca hainele din joc): aceiași parametri, fără stratul de efect.
    /// </summary>
    private static bool PlainPedShaders(YddFile y, List<string> notes, string label)
    {
        bool any = false, converted = false;
        var snow = (MetaName)(uint)ShaderParamNames.SnowSampler;
        var pal = (MetaName)(uint)ShaderParamNames.TextureSamplerDiffPal;
        var diff = (MetaName)(uint)ShaderParamNames.DiffuseSampler;
        var detail = (MetaName)(uint)ShaderParamNames.detailSettings;
        var volume = (MetaName)(uint)ShaderParamNames.VolumeSampler;
        var specMult = (MetaName)(uint)ShaderParamNames.specularIntensityMult;
        foreach (var d in y.Drawables ?? Array.Empty<Drawable>())
            foreach (var sh in d.ShaderGroup?.Shaders?.data_items ?? Array.Empty<ShaderFX>())
            {
                var pl0 = sh?.ParametersList;
                if (pl0?.Parameters == null || pl0.Hashes == null) continue;
                // textura de detaliu e „givemechecker” (carouri de umplutură), repetată de zeci de ori: în joc dă dungi și purici
                int vi = Array.IndexOf(pl0.Hashes, volume), di = Array.IndexOf(pl0.Hashes, detail);
                if (vi >= 0 && di >= 0 && pl0.Parameters[vi].Data is TextureBase vt && string.Equals(vt.Name, "givemechecker", StringComparison.OrdinalIgnoreCase)
                    && pl0.Parameters[di].Data is SharpDX.Vector4 dv && (dv.X != 0 || dv.Y != 0))
                {
                    pl0.Parameters[di].Data = new SharpDX.Vector4(0, 0, dv.Z, dv.W);
                    notes.Add($"{label}: detaliul în carouri oprit (dungi/purici în joc)");
                    any = true;
                }
                // luciu prea mare pentru material (blugii străluceau în pete albe)
                int si0 = Array.IndexOf(pl0.Hashes, specMult);
                if (si0 >= 0 && pl0.Parameters[si0].Data is SharpDX.Vector4 sv && sv.X > 0.125f)
                {
                    pl0.Parameters[si0].Data = new SharpDX.Vector4(0.125f, sv.Y, sv.Z, sv.W);
                    notes.Add($"{label}: luciul redus de la {sv.X:0.##} la 0.125");
                    any = true;
                }
            }
        foreach (var d in y.Drawables ?? Array.Empty<Drawable>())
            foreach (var sh in d.ShaderGroup?.Shaders?.data_items ?? Array.Empty<ShaderFX>())
            {
                var pl = sh?.ParametersList;
                if (sh == null || (uint)sh.Name != PedEnveff || pl?.Parameters == null || pl.Hashes == null) continue;
                var ps = pl.Parameters.ToList();
                var hs = pl.Hashes.ToList();
                int si = hs.IndexOf(snow);
                if (si < 0 || hs.Contains(pal)) continue;
                ps.RemoveAt(si); hs.RemoveAt(si);
                int at = Math.Max(0, hs.IndexOf(diff)) + 1;
                ps.Insert(at, new ShaderParameter { DataType = 0, Data = null });
                hs.Insert(at, pal);
                pl.Parameters = ps.ToArray();
                pl.Hashes = hs.ToArray();
                pl.Count = ps.Count;
                sh.Name = new MetaHash(PedShader);
                sh.FileName = new MetaHash(PedSps);
                sh.ParameterCount = (byte)pl.Count;
                sh.ParameterSize = pl.ParametersSize;
                sh.ParameterDataSize = pl.ParametersDataSize;
                sh.TextureParametersCount = pl.TextureParamsCount;
                any = true; converted = true;
            }
        if (converted) notes.Add($"{label}: shader ped_enveff → ped (fără stratul gri de efect)");
        return any;
    }

    public sealed class Result
    {
        public string Folder;
        public List<string> Notes = new();
        /// <summary>id vechi (fără gen) → id nou: „lowr_020_u” → „lowr_000_u”, pe gen</summary>
        public Dictionary<string, string> Renames = new();
    }

    /// <summary>E un folder cu un mod de înlocuire (fișiere fără prefix de colecție și fără fxmanifest)?</summary>
    public static bool IsReplacement(string dir) =>
        Directory.Exists(dir)
        && !Directory.EnumerateFiles(dir, "fxmanifest.lua", SearchOption.AllDirectories).Any()
        && !Directory.EnumerateFiles(dir, "__resource.lua", SearchOption.AllDirectories).Any()
        && Directory.EnumerateFiles(dir, "*.ydd", SearchOption.AllDirectories).Any(f => !Path.GetFileName(f).Contains('^') && Ydd.IsMatch(Path.GetFileName(f)));

    /// <summary>Pachet doar cu texturi (ex. „Moncler Sagged Jeans”: lowr_diff_020_a_uni.ytd…), fără model: culori noi pentru un model din alt mod.</summary>
    public static bool IsTextureOnly(string dir) =>
        Directory.Exists(dir)
        && !Directory.EnumerateFiles(dir, "fxmanifest.lua", SearchOption.AllDirectories).Any()
        && !Directory.EnumerateFiles(dir, "*.ydd", SearchOption.AllDirectories).Any()
        && Directory.EnumerateFiles(dir, "*.ytd", SearchOption.AllDirectories).Any(f => !Path.GetFileName(f).Contains('^') && Ytd.IsMatch(Path.GetFileName(f)));

    /// <summary>Texturile dintr-un pachet doar cu texturi care se potrivesc cu un model (componentă + număr) din <paramref name="modelDir"/>.</summary>
    public static List<string> MatchingTextures(string modelDir, string texDir)
    {
        var keys = Directory.EnumerateFiles(modelDir, "*.ydd", SearchOption.AllDirectories)
            .Select(f => Ydd.Match(Path.GetFileName(f))).Where(m => m.Success)
            .Select(m => (m.Groups["c"].Value + "_" + m.Groups["n"].Value).ToLowerInvariant()).ToHashSet();
        return Directory.EnumerateFiles(texDir, "*.ytd", SearchOption.AllDirectories)
            .Where(f => { var m = Ytd.Match(Path.GetFileName(f)); return m.Success && !Path.GetFileName(f).Contains('^') && keys.Contains((m.Groups["c"].Value + "_" + m.Groups["n"].Value).ToLowerInvariant()); })
            .OrderBy(f => f, StringComparer.OrdinalIgnoreCase).ToList();
    }

    private static string GenderOf(string path)
    {
        var l = path.ToLowerInvariant();
        return l.Contains("mp_f_freemode") || l.Contains("female") || l.Contains("femei") || l.Contains("femeie") ? "f" : "m";
    }

    /// <summary>
    /// Construiește pachetul add-on în <paramref name="outDir"/> (resursa FiveM întreagă). <paramref name="name"/> = numele scurt
    /// (litere mici, cifre, _), din el vin colecția mp_m_&lt;name&gt; și fișierele mp_m_freemode_01_mp_m_&lt;name&gt;^….
    /// </summary>
    public static Result Build(string srcDir, string outDir, string name, IReadOnlyList<string> extraTextures = null)
    {
        var res = new Result { Folder = outDir };
        if (Directory.Exists(outDir)) Directory.Delete(outDir, true);
        var stream = Path.Combine(outDir, "stream");
        Directory.CreateDirectory(stream);

        var files = Directory.EnumerateFiles(srcDir, "*.*", SearchOption.AllDirectories)
            .Where(f => !Path.GetFileName(f).Contains('^')).ToList();
        var manifest = new StringBuilder();
        manifest.AppendLine("fx_version 'cerulean'");
        manifest.AppendLine("game 'gta5'");
        manifest.AppendLine();
        manifest.AppendLine("author 'CONSTA Cloth Studio'");
        manifest.AppendLine($"description 'Haine add-on făcute din modul „{Path.GetFileName(srcDir.TrimEnd('\\', '/'))}” (nu înlocuiesc nimic din joc)'");
        manifest.AppendLine();
        var dataFiles = new List<string>();

        foreach (var g in new[] { "m", "f" })
        {
            var mine = files.Where(f => GenderOf(f) == g).ToList();
            var ydds = mine.Select(f => (f, m: Ydd.Match(Path.GetFileName(f)))).Where(x => x.m.Success && CompIds.ContainsKey(x.m.Groups["c"].Value.ToLowerInvariant()))
                .OrderBy(x => CompIds[x.m.Groups["c"].Value.ToLowerInvariant()]).ThenBy(x => int.Parse(x.m.Groups["n"].Value)).ToList();
            if (ydds.Count == 0) continue;

            var dlc = $"mp_{g}_{name}";
            var full = $"mp_{g}_freemode_01_{dlc}";
            // pe componentă: numerele originale în ordine → 0, 1, 2…
            var perComp = new SortedDictionary<int, List<(string ydd, string num, bool race, List<(string file, string letter, string race)> tex, string yld)>>();
            foreach (var (f, m) in ydds)
            {
                var comp = CompIds[m.Groups["c"].Value.ToLowerInvariant()];
                var c = m.Groups["c"].Value.ToLowerInvariant();
                var num = m.Groups["n"].Value;
                var race = m.Groups["s"].Value.Equals("r", StringComparison.OrdinalIgnoreCase);
                var tex = mine.Select(t => (t, x: Ytd.Match(Path.GetFileName(t))))
                    .Where(t => t.x.Success && t.x.Groups["c"].Value.Equals(c, StringComparison.OrdinalIgnoreCase) && t.x.Groups["n"].Value == num)
                    .Select(t => (t.t, t.x.Groups["v"].Value.ToLowerInvariant(), t.x.Groups["r"].Value.ToLowerInvariant()))
                    .OrderBy(t => t.Item2).ToList();
                // culori din pachetele doar cu texturi (aceeași componentă și număr): vin după cele originale, ca litere noi
                if (tex.Count > 0 && extraTextures != null)
                {
                    var nextLetter = tex.Select(t => t.Item2).Distinct().Count();
                    foreach (var grp in extraTextures.Where(t => GenderOf(t) == g)
                        .Select(t => (t, x: Ytd.Match(Path.GetFileName(t))))
                        .Where(t => t.x.Success && t.x.Groups["c"].Value.Equals(c, StringComparison.OrdinalIgnoreCase) && t.x.Groups["n"].Value == num)
                        .GroupBy(t => Path.GetDirectoryName(t.t) + "|" + t.x.Groups["v"].Value.ToLowerInvariant()))
                    {
                        if (nextLetter >= 26) break;
                        var letter = ((char)('a' + nextLetter++)).ToString();
                        foreach (var t in grp) tex.Add((t.t, letter, t.x.Groups["r"].Value.ToLowerInvariant()));
                        res.Notes.Add($"{c}_{num}: culoare nouă „{letter}” din {Path.GetFileName(grp.First().t)}");
                    }
                }
                var yld = mine.FirstOrDefault(t => { var y = Yld.Match(Path.GetFileName(t)); return y.Success && y.Groups["c"].Value.Equals(c, StringComparison.OrdinalIgnoreCase) && y.Groups["n"].Value == num; });
                if (tex.Count == 0) { res.Notes.Add($"{Path.GetFileName(f)}: n-are texturi, o sar"); continue; }
                if (!perComp.TryGetValue(comp, out var l)) perComp[comp] = l = new();
                l.Add((f, num, race, tex, yld));
            }
            if (perComp.Count == 0) continue;

            // fișierele în stream/, cu prefixul colecției și numerotate de la 0
            foreach (var (comp, list) in perComp)
            {
                var c = CompIds.First(kv => kv.Value == comp).Key;
                for (int i = 0; i < list.Count; i++)
                {
                    var d = list[i];
                    var local = i.ToString("000");
                    var suffix = d.race ? "r" : "u";
                    var target = Path.Combine(stream, $"{full}^{c}_{local}_{suffix}.ydd");
                    byte[] fixedYdd = null;
                    try { fixedYdd = FixEmbeddedSkeleton(File.ReadAllBytes(d.ydd), PedSkeleton?.Invoke(g), res.Notes, Path.GetFileName(d.ydd), PedBindPose?.Invoke(g)); }
                    catch (Exception ex) { res.Notes.Add($"{Path.GetFileName(d.ydd)}: scheletul nu s-a putut lega ({ex.Message})"); }
                    if (fixedYdd != null) File.WriteAllBytes(target, fixedYdd); else File.Copy(d.ydd, target, true);
                    if (d.yld != null) File.Copy(d.yld, Path.Combine(stream, $"{full}^{c}_{local}_{suffix}.yld"), true);
                    var letters = d.tex.Select(t => t.letter).Distinct().OrderBy(x => x).ToList();
                    foreach (var t in d.tex)
                    {
                        var li = letters.IndexOf(t.letter);
                        File.Copy(t.file, Path.Combine(stream, $"{full}^{c}_diff_{local}_{(char)('a' + li)}_{t.race}.ytd"), true);
                    }
                    res.Renames[$"{g}|{c}_{d.num}_{suffix}"] = $"{c}_{local}_{suffix}";
                }
            }

            File.WriteAllBytes(Path.Combine(stream, full + ".ymt"), BuildYmt(dlc, perComp.ToDictionary(kv => kv.Key, kv => kv.Value.Select(d =>
            {
                var letters = d.tex.Select(t => t.letter).Distinct().Count();
                var raceName = d.race ? d.tex.Select(t => t.race).FirstOrDefault(r => r != "uni") ?? "uni" : "uni";
                return (letters, d.race, Math.Max(0, Array.IndexOf(Races, raceName)), d.yld != null);
            }).ToList())));

            var shop = $"{full}_shop.meta";
            File.WriteAllText(Path.Combine(outDir, shop), ShopMeta(g, dlc, full, perComp.ToDictionary(kv => kv.Key, kv => kv.Value.Select(d => d.tex.Select(t => t.letter).Distinct().Count()).ToList())), new UTF8Encoding(false));
            dataFiles.Add(shop);
        }

        if (dataFiles.Count == 0) throw new InvalidDataException("Modul nu are haine recunoscute (fișiere ca lowr_020_u.ydd + lowr_diff_020_a_uni.ytd).");
        manifest.AppendLine("files {");
        manifest.AppendLine(string.Join(",\n", dataFiles.Select(f => $"  '{f}'")));
        manifest.AppendLine("}");
        manifest.AppendLine();
        foreach (var f in dataFiles) manifest.AppendLine($"data_file 'SHOP_PED_APPAREL_META_FILE' '{f}'");
        File.WriteAllText(Path.Combine(outDir, "fxmanifest.lua"), manifest.ToString(), new UTF8Encoding(false));
        File.WriteAllText(Path.Combine(outDir, "CITESTE.txt"),
            "Pachet făcut automat de CONSTA Cloth Studio dintr-un mod de single player (care înlocuia haine din joc).\r\n" +
            "Acum hainele au colecția lor (" + string.Join(", ", dataFiles.Select(f => f.Replace("_shop.meta", ""))) + ") și nu mai înlocuiesc nimic.\r\n",
            new UTF8Encoding(false));
        return res;
    }

    /// <summary>.ymt-ul colecției (CPedVariationInfo), scris ca XML CodeWalker și transformat în fișierul binar al jocului.</summary>
    public static byte[] BuildYmt(string dlc, Dictionary<int, List<(int numTex, bool race, int texId, bool cloth)>> comps)
    {
        var x = new StringBuilder();
        x.AppendLine("<?xml version=\"1.0\" encoding=\"UTF-8\"?>");
        x.AppendLine($"<CPedVariationInfo name=\"{dlc}\">");
        x.AppendLine(" <bHasTexVariations value=\"true\" />");
        x.AppendLine(" <bHasDrawblVariations value=\"true\" />");
        x.AppendLine(" <bHasLowLODs value=\"false\" />");
        x.AppendLine(" <bIsSuperLOD value=\"false\" />");
        var avail = Enumerable.Repeat(255, 12).ToArray();
        int idx = 0;
        foreach (var c in comps.Keys.OrderBy(k => k)) avail[c] = idx++;
        x.AppendLine($" <availComp>{string.Join(" ", avail)}</availComp>");
        x.AppendLine(" <aComponentData3 itemType=\"CPVComponentData\">");
        foreach (var c in comps.Keys.OrderBy(k => k))
        {
            var list = comps[c];
            x.AppendLine("  <Item>");
            x.AppendLine($"   <numAvailTex value=\"{list.Sum(d => d.numTex)}\" />");
            x.AppendLine("   <aDrawblData3 itemType=\"CPVDrawblData\">");
            foreach (var d in list)
            {
                x.AppendLine("    <Item>");
                x.AppendLine($"     <propMask value=\"{(d.race ? 17 : 1)}\" />");
                x.AppendLine("     <numAlternatives value=\"0\" />");
                x.AppendLine("     <aTexData itemType=\"CPVTextureData\">");
                for (int t = 0; t < d.numTex; t++)
                    x.AppendLine($"      <Item>\n       <texId value=\"{(d.race ? d.texId : 0)}\" />\n       <distribution value=\"255\" />\n      </Item>");
                x.AppendLine("     </aTexData>");
                x.AppendLine("     <clothData>");
                x.AppendLine($"      <ownsCloth value=\"{(d.cloth ? "true" : "false")}\" />");
                x.AppendLine("     </clothData>");
                x.AppendLine("    </Item>");
            }
            x.AppendLine("   </aDrawblData3>");
            x.AppendLine("  </Item>");
        }
        x.AppendLine(" </aComponentData3>");
        x.AppendLine(" <aSelectionSets itemType=\"CPedSelectionSet\" />");
        x.AppendLine(" <compInfos itemType=\"CComponentInfo\">");
        foreach (var c in comps.Keys.OrderBy(k => k))
            for (int i = 0; i < comps[c].Count; i++)
            {
                x.AppendLine("  <Item>");
                x.AppendLine("   <pedXml_audioID>none</pedXml_audioID>");
                x.AppendLine("   <pedXml_audioID2 />");
                x.AppendLine("   <pedXml_expressionMods>0 0 0 0 0</pedXml_expressionMods>");
                x.AppendLine("   <flags value=\"0\" />");
                x.AppendLine("   <inclusions>0</inclusions>");
                x.AppendLine("   <exclusions>0</exclusions>");
                x.AppendLine("   <pedXml_vfxComps>PV_COMP_HEAD</pedXml_vfxComps>");
                x.AppendLine("   <pedXml_flags value=\"0\" />");
                x.AppendLine($"   <pedXml_compIdx value=\"{c}\" />");
                x.AppendLine($"   <pedXml_drawblIdx value=\"{i}\" />");
                x.AppendLine("  </Item>");
            }
        x.AppendLine(" </compInfos>");
        x.AppendLine(" <propInfo>");
        x.AppendLine("  <numAvailProps value=\"0\" />");
        x.AppendLine("  <aPropMetaData itemType=\"CPedPropMetaData\" />");
        x.AppendLine("  <aAnchors itemType=\"CAnchorProps\" />");
        x.AppendLine(" </propInfo>");
        x.AppendLine($" <dlcName>{dlc}</dlcName>");
        x.AppendLine("</CPedVariationInfo>");
        var doc = new XmlDocument();
        doc.LoadXml(x.ToString());
        return XmlMeta.GetData(doc, MetaFormat.RSC, "") ?? throw new InvalidDataException("Nu am putut face .ymt-ul colecției");
    }

    private static string ShopMeta(string g, string dlc, string full, Dictionary<int, List<int>> comps)
    {
        var x = new StringBuilder();
        x.AppendLine("<?xml version=\"1.0\" encoding=\"UTF-8\"?>");
        x.AppendLine("<ShopPedApparel>");
        x.AppendLine($"\t<pedName>mp_{g}_freemode_01</pedName>");
        x.AppendLine($"\t<dlcName>{dlc}</dlcName>");
        x.AppendLine($"\t<fullDlcName>{full}</fullDlcName>");
        x.AppendLine("\t<eCharacter>SCR_CHAR_MULTIPLAYER</eCharacter>");
        x.AppendLine("\t<pedOutfits>");
        x.AppendLine("\t</pedOutfits>");
        x.AppendLine("\t<pedComponents>");
        foreach (var (c, list) in comps.OrderBy(kv => kv.Key))
            for (int d = 0; d < list.Count; d++)
                for (int t = 0; t < list[d]; t++)
                {
                    x.AppendLine("\t\t<Item>");
                    x.AppendLine("\t\t\t<lockHash />");
                    x.AppendLine("\t\t\t<cost value=\"0\"/>");
                    x.AppendLine("\t\t\t<textLabel />");
                    x.AppendLine($"\t\t\t<uniqueNameHash>CLO_CS_{dlc.ToUpperInvariant()}_{c}_{d}_{t}</uniqueNameHash>");
                    x.AppendLine("\t\t\t<eShopEnum>CLO_SHOP_NONE</eShopEnum>");
                    x.AppendLine("\t\t\t<locate value=\"-99\" />");
                    x.AppendLine("\t\t\t<scriptSaveData value=\"0\" />");
                    x.AppendLine("\t\t\t<restrictionTags>");
                    x.AppendLine("\t\t\t</restrictionTags>");
                    x.AppendLine("\t\t\t<forcedComponents />");
                    x.AppendLine("\t\t\t<variantComponents />");
                    x.AppendLine($"\t\t\t<drawableIndex value=\"{d}\" />");
                    x.AppendLine($"\t\t\t<localDrawableIndex value=\"{d}\" />");
                    x.AppendLine($"\t\t\t<eCompType>{CompEnum[c]}</eCompType>");
                    x.AppendLine($"\t\t\t<textureIndex value=\"{t}\" />");
                    x.AppendLine("\t\t\t<isInOutfit value=\"false\" />");
                    x.AppendLine("\t\t</Item>");
                }
        x.AppendLine("\t</pedComponents>");
        x.AppendLine("\t<pedProps>");
        x.AppendLine("\t</pedProps>");
        x.AppendLine("</ShopPedApparel>");
        return x.ToString();
    }
}
#endif
