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
            Log($"Gata: {Garments.Count} haine, {rpf.AllRpfs?.Count ?? 0} arhive");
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
        Ydds.Clear(); Ytds.Clear(); MeshCache.Clear();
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
                var target = fe.NameLower.EndsWith(".ydd") ? Ydds : fe.NameLower.EndsWith(".ytd") ? Ytds : null;
                if (target == null) continue;
                // update.rpf conține versiunile reparate: au prioritate
                if (!target.ContainsKey(key) || fe.Path.Contains("update", StringComparison.OrdinalIgnoreCase)) target[key] = fe;
            }
        }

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
            });
        }
        Garments = list.OrderBy(x => x.Gender).ThenBy(x => x.Component).ThenBy(x => x.Dlc == "base" ? "" : x.Dlc).ThenBy(x => x.Index).ToList();
    }

    private static (string g, string dlc, string name) SplitId(string id)
    {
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
        if (!Ydds.TryGetValue($"{g}|{dlc}|{name}.ydd", out var o) || o is not RpfFileEntry entry) throw new FileNotFoundException(name);
        YddFile ydd;
        lock (Gate) ydd = _rpf.GetFile<YddFile>(entry);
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
            for (int v = 0; v < n; v++) { var (x, y, z) = Read3(vd, v, 0); w.Write(x); w.Write(z); w.Write(-y); }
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

    /// <summary>Textura diffuse ca RGBA (rând 0 = sus), cea mai mare treaptă care nu depășește maxSize.</summary>
    public static (int w, int h, byte[] rgba) Texture(string id, string variant, int maxSize)
    {
        if (FindTexture(id, variant) is not RpfFileEntry entry) throw new FileNotFoundException("Textura lipsește");
        YtdFile ytd;
        lock (Gate) ytd = _rpf.GetFile<YtdFile>(entry);
        var tex = ytd?.TextureDict?.Textures?.data_items?.FirstOrDefault() ?? throw new InvalidDataException("Textura e goală");
        int mip = 0, w = tex.Width, h = tex.Height;
        while ((w > maxSize || h > maxSize) && mip < tex.Levels - 1) { mip++; w = Math.Max(1, w >> 1); h = Math.Max(1, h >> 1); }
        var px = DDSIO.GetPixels(tex, mip);
        return (w, h, px);
    }
#else
    private static void Load()
    {
        State = "missing";
        Message = "Build-ul acesta nu conține cititorul de fișiere GTA.";
    }
    public static byte[] Mesh(string id) => throw new NotSupportedException();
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
        Path.Combine(CacheDir, "thumbs3d", Convert.ToHexString(System.Security.Cryptography.SHA1.HashData(System.Text.Encoding.UTF8.GetBytes(id))) + ".webp");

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
