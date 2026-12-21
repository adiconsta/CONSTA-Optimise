using System.IO;
using System.IO.Compression;
using System.Text.Json;
using ConstaOptimise.Services;
#if CLOTH_GTA
using CodeWalker.GameFiles;
#endif

namespace ConstaOptimise.ClothStudio;

/// <summary>
/// Doar pentru administratori: citește din GTA V (Legacy) toate shaderele (.fxc) cu numele tehnicilor, ale valorilor din bufferele de constante
/// și semnătura fiecărui shader DXBC, ca CONSTA Shaders să poată opri / regla efecte (ceață, raze, bălți...) după nume, fără căutare manuală în joc.
/// Rezultatul: %USERPROFILE%\CONSTA-Analiza\gta-shaders.json.gz
/// </summary>
public static class GtaShaderDump
{
    public static string OutDir => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "CONSTA-Analiza");
    public static bool Available =>
#if CLOTH_GTA
        true;
#else
        false;
#endif

    // pentru aceste shadere salvăm și codul, ca să vedem ce face fiecare valoare (culoarea luminilor, formula ceții)
    private static readonly string[] CodeFor = { "point.fxc", "spot.fxc", "postfx.fxc", "deferred_lighting.fxc", "sky_system.fxc", "im.fxc" };

    public static Task<string> RunAsync(IProgress<string> progress) => Task.Run(() => Run(progress));

    private static string Run(IProgress<string> progress)
    {
#if CLOTH_GTA
        string dir = FiveMService.GtaDir;
        if (string.IsNullOrEmpty(dir) || !File.Exists(Path.Combine(dir, "GTA5.exe"))) return "Nu găsesc GTA V Legacy (GTA5.exe).";
        progress?.Report("Citesc cheile jocului…");
        GTA5Keys.LoadFromPath(dir, false, null);
        var rpf = new RpfManager(); int scanned = 0;
        rpf.Init(dir, false, s => { if (s != null && s.EndsWith(".rpf", StringComparison.OrdinalIgnoreCase)) progress?.Report($"Citesc arhivele… ({++scanned})"); }, _ => { }, rootOnly: false, buildIndex: false);
        var files = new List<object>(); int n = 0, errors = 0;
        foreach (var arch in rpf.AllRpfs)
        {
            if (arch.AllEntries == null) continue;
            foreach (var e in arch.AllEntries)
            {
                if (e is not RpfFileEntry fe || !e.NameLower.EndsWith(".fxc") || !e.Path.Contains("shaders", StringComparison.OrdinalIgnoreCase)) continue;
                try
                {
                    var data = fe.File.ExtractFile(fe); if (data == null) continue;
                    var fx = new FxcFile(); fx.Load(data, fe);
                    bool withCode = CodeFor.Any(c => e.NameLower == c) && e.Path.Contains("win32_40_final", StringComparison.OrdinalIgnoreCase);
                    object Sh(FxcShader s, int i) => s == null ? null : new { i, name = s.Name, sig = Sig(s.ByteCode), rdef = HasRdef(s.ByteCode), bytes = s.ByteCode?.Length ?? 0, buffers = s.Buffers?.Select(b => b == null ? null : b.Name + "@" + b.Slot).ToArray(), vars = s.Variables, code = withCode && s.ByteCode != null ? Convert.ToBase64String(s.ByteCode) : null };
                    files.Add(new
                    {
                        path = e.Path,
                        techniques = fx.Techniques?.Select(t => new { name = t.Name, passes = t.Passes?.Select(p => new { vs = p.VSName, ps = p.PSName, vsi = p.VS, psi = p.PS }).ToArray() }).ToArray(),
                        ps = fx.PixelShaders?.Select((s, i) => Sh(s, i)).ToArray(),
                        vs = fx.VertexShaders?.Select((s, i) => Sh(s, i)).ToArray(),
                        cbuffers = fx.CBufferDict?.Values.Select(c => new { name = c.Name, size = c.Size, slotPS = c.SlotPS, slotVS = c.SlotVS, vars = c.Variables?.Select(v => new { name = v.Name1, name2 = v.Name2, offset = v.Offset, count = v.Count, type = v.Type.ToString() }).ToArray() }).ToArray(),
                    });
                    if (++n % 20 == 0) progress?.Report($"Shadere citite: {n}");
                }
                catch { errors++; }
            }
        }
        Directory.CreateDirectory(OutDir);
        // fișierele de vreme ale jocului (ceață, raze, bălți, aer tremurat, halouri): originalele, ca să le putem modifica exact
        string dataDir = Path.Combine(OutDir, "data"); int copied = 0;
        foreach (var arch in rpf.AllRpfs)
        {
            if (arch.AllEntries == null) continue;
            foreach (var e in arch.AllEntries)
            {
                if (e is not RpfFileEntry fe) continue;
                string p = e.Path.Replace('/', '\\'), low = p.ToLowerInvariant();
                bool want = (low.Contains("\\data\\timecycle\\") && low.EndsWith(".xml")) || low.EndsWith("\\weather.xml") || low.EndsWith("visualsettings.dat") || low.EndsWith("\\clouds.xml") || low.EndsWith("cloudkeyframes.xml") || low.EndsWith("\\time.xml");
                if (!want) continue;
                try
                {
                    var data = fe.File.ExtractFile(fe); if (data == null) continue;
                    string target = Path.Combine(dataDir, string.Join("_", p.Split(Path.GetInvalidFileNameChars())).Replace('\\', Path.DirectorySeparatorChar));
                    Directory.CreateDirectory(Path.GetDirectoryName(target)); File.WriteAllBytes(target, data); copied++;
                }
                catch { errors++; }
            }
        }
        progress?.Report($"Fișiere de vreme copiate: {copied}");
        string outFile = Path.Combine(OutDir, "gta-shaders.json.gz");
        using (var fs = File.Create(outFile)) using (var gz = new GZipStream(fs, CompressionLevel.Optimal))
            JsonSerializer.Serialize(gz, new { game = dir, exe = new FileInfo(Path.Combine(dir, "GTA5.exe")).Length, date = DateTime.UtcNow, files, errors });
        return null;
#else
        progress?.Report(""); return "Build-ul ăsta nu are cititorul GTA.";
#endif
    }

    /// <summary>Aceeași semnătură ca în add-on: suma de control DXBC (octeții 4..12), ca număr hex.</summary>
    private static string Sig(byte[] b) => b == null || b.Length < 12 || b[0] != 'D' || b[1] != 'X' ? null : BitConverter.ToUInt64(b, 4).ToString("x16");
    private static bool HasRdef(byte[] b)
    {
        if (b == null || b.Length < 32) return false;
        int chunks = BitConverter.ToInt32(b, 28);
        for (int i = 0; i < chunks && 32 + i * 4 + 4 <= b.Length; i++) { int off = BitConverter.ToInt32(b, 32 + i * 4); if (off + 4 <= b.Length && b[off] == 'R' && b[off + 1] == 'D' && b[off + 2] == 'E' && b[off + 3] == 'F') return true; }
        return false;
    }
}
