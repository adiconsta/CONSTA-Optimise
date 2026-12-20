using System.IO;
using System.IO.Compression;
using System.Text;

namespace ConstaOptimise.FiveMServer;

/// <summary>
/// Cititor minimal pentru arhivele GTA V (RPF7), ca să scoatem fișierele dintr-un dlc.rpf de pe gta5-mods.
/// Merge pentru arhivele OPEN (necriptate), adică cele făcute cu OpenIV, cum sunt aproape toate mod-urile.
/// Fișierele resursă (.yft, .ytd, .ydr, .ymap...) se scriu exact cum le exportă OpenIV (cu antetul RSC7),
/// iar arhivele .rpf din interior (x64/vehicles.rpf) se desfac și ele.
/// </summary>
public static class RpfReader
{
    private const uint Magic = 0x52504637;      // "RPF7"
    private const uint EncOpen = 0x4E45504F;    // "OPEN"

    public sealed class NotOpenException : Exception
    {
        public NotOpenException() : base("arhiva .rpf e criptată pentru jocul original (NG/AES)") { }
    }

    /// <summary>Desface un .rpf în folderul dat. Întoarce câte fișiere a scris.</summary>
    public static int ExtractAll(string rpfPath, string outDir)
    {
        using var fs = File.OpenRead(rpfPath);
        return Extract(fs, 0, outDir, 0);
    }

    private static int Extract(Stream s, long start, string outDir, int depth)
    {
        if (depth > 4) return 0;
        s.Position = start;
        var br = new BinaryReader(s, Encoding.ASCII, true);
        if (br.ReadUInt32() != Magic) throw new InvalidDataException("nu e o arhivă RPF7");
        uint count = br.ReadUInt32(), namesLen = br.ReadUInt32(), enc = br.ReadUInt32();
        if (enc != 0 && enc != EncOpen) throw new NotOpenException();
        if (count == 0 || count > 200000 || namesLen > 50_000_000) throw new InvalidDataException("antet RPF invalid");
        var entries = br.ReadBytes((int)count * 16);
        var names = br.ReadBytes((int)namesLen);

        string NameAt(uint off)
        {
            if (off >= names.Length) return "";
            int end = Array.IndexOf(names, (byte)0, (int)off);
            if (end < 0) end = names.Length;
            return Encoding.ASCII.GetString(names, (int)off, end - (int)off);
        }

        int written = 0;
        void Walk(int dirIndex, string path, int guard)
        {
            if (guard > 64) return;
            int b = dirIndex * 16;
            uint first = BitConverter.ToUInt32(entries, b + 8), cnt = BitConverter.ToUInt32(entries, b + 12);
            for (uint i = first; i < first + cnt && i < count; i++)
            {
                int o = (int)i * 16;
                uint x = BitConverter.ToUInt32(entries, o + 4);
                if (x == 0x7FFFFF00)
                {
                    string dn = Safe(NameAt(BitConverter.ToUInt32(entries, o)));
                    Walk((int)i, Path.Combine(path, dn), guard + 1);
                }
                else if ((x & 0x80000000) == 0)
                {
                    // fișier binar (meta, xml, .rpf în .rpf...)
                    ulong buf = BitConverter.ToUInt64(entries, o);
                    string fn = Safe(NameAt((uint)(buf & 0xFFFF)));
                    long size = (long)((buf >> 16) & 0xFFFFFF);
                    long off = (long)((buf >> 40) & 0xFFFFFF) * 512;
                    uint usize = BitConverter.ToUInt32(entries, o + 8);
                    uint encT = BitConverter.ToUInt32(entries, o + 12);
                    if (encT == 1) continue; // criptat individual: nu se poate citi
                    byte[] data = ReadBinary(s, start + off, size, usize);
                    if (data == null) continue;
                    if (fn.EndsWith(".rpf", StringComparison.OrdinalIgnoreCase))
                    {
                        using var ms = new MemoryStream(data);
                        written += Extract(ms, 0, Path.Combine(path, Path.GetFileNameWithoutExtension(fn)), depth + 1);
                        s.Position = start;
                        continue;
                    }
                    Directory.CreateDirectory(path);
                    File.WriteAllBytes(Path.Combine(path, fn), data);
                    written++;
                }
                else
                {
                    // fișier resursă (.yft, .ytd, .ydr, .ybn, .ymap...): îl copiem cu tot cu antetul RSC7
                    string fn = Safe(NameAt(BitConverter.ToUInt16(entries, o)));
                    long size = entries[o + 2] | (entries[o + 3] << 8) | (entries[o + 4] << 16);
                    long off = (long)((entries[o + 5] | (entries[o + 6] << 8) | (entries[o + 7] << 16)) & 0x7FFFFF) * 512;
                    s.Position = start + off;
                    if (size == 0xFFFFFF)
                    {
                        var h = new byte[16];
                        if (s.Read(h, 0, 16) < 16) continue;
                        size = (long)h[7] | ((long)h[14] << 8) | ((long)h[5] << 16) | ((long)h[2] << 24);
                        s.Position = start + off;
                    }
                    if (size <= 16 || size > 512L * 1024 * 1024) continue;
                    var data = new byte[size];
                    int got = 0;
                    while (got < size) { int r = s.Read(data, got, (int)(size - got)); if (r <= 0) break; got += r; }
                    if (got < size) continue;
                    Directory.CreateDirectory(path);
                    File.WriteAllBytes(Path.Combine(path, fn), data);
                    written++;
                }
            }
        }

        Walk(0, outDir, 0);
        return written;
    }

    private static byte[] ReadBinary(Stream s, long pos, long size, uint usize)
    {
        if (usize > 512u * 1024 * 1024) return null;
        s.Position = pos;
        if (size == 0)
        {
            var raw = new byte[usize];
            int got = 0;
            while (got < usize) { int r = s.Read(raw, got, (int)(usize - got)); if (r <= 0) break; got += r; }
            return got == usize ? raw : null;
        }
        var comp = new byte[size];
        int g = 0;
        while (g < size) { int r = s.Read(comp, g, (int)(size - g)); if (r <= 0) break; g += r; }
        try
        {
            using var ds = new DeflateStream(new MemoryStream(comp), CompressionMode.Decompress);
            using var outMs = new MemoryStream((int)Math.Max(usize, 16));
            ds.CopyTo(outMs);
            return outMs.ToArray();
        }
        catch { return null; }
    }

    private static string Safe(string name)
    {
        if (string.IsNullOrWhiteSpace(name)) return "_";
        foreach (var c in Path.GetInvalidFileNameChars()) name = name.Replace(c, '_');
        if (name == "." || name == "..") return "_";
        return name;
    }
}
