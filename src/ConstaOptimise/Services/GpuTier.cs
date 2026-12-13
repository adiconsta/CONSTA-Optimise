using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace ConstaOptimise.Services;

/// <summary>
/// Cât de puternică e placa video, pe o scară simplă: RTX 3060 = 100 (performanță aproximativă în rasterizare, din recenzii).
/// Folosit ca să recomandăm profilul de setări potrivit în fiecare joc. Nu e un benchmark: doar o ordine de mărime.
/// </summary>
public static class GpuTier
{
    private static readonly (string rx, int score)[] Table =
    {
        // NVIDIA (ordinea contează: „4070 Ti Super” înainte de „4070 Ti” înainte de „4070”)
        (@"RTX\s*5090", 400), (@"RTX\s*5080", 290), (@"RTX\s*5070\s*Ti", 255), (@"RTX\s*5070", 205), (@"RTX\s*5060\s*Ti", 165), (@"RTX\s*5060", 140), (@"RTX\s*5050", 110),
        (@"RTX\s*4090", 330), (@"RTX\s*4080\s*S", 265), (@"RTX\s*4080", 260), (@"RTX\s*4070\s*Ti\s*S", 230), (@"RTX\s*4070\s*Ti", 215), (@"RTX\s*4070\s*S", 200),
        (@"RTX\s*4070", 175), (@"RTX\s*4060\s*Ti", 140), (@"RTX\s*4060", 118), (@"RTX\s*4050", 95),
        (@"RTX\s*3090\s*Ti", 215), (@"RTX\s*3090", 200), (@"RTX\s*3080\s*Ti", 195), (@"RTX\s*3080", 180), (@"RTX\s*3070\s*Ti", 152), (@"RTX\s*3070", 145),
        (@"RTX\s*3060\s*Ti", 128), (@"RTX\s*3060", 100), (@"RTX\s*3050", 62),
        (@"RTX\s*2080\s*Ti", 145), (@"RTX\s*2080\s*S", 125), (@"RTX\s*2080", 120), (@"RTX\s*2070\s*S", 112), (@"RTX\s*2070", 100), (@"RTX\s*2060\s*S", 98), (@"RTX\s*2060", 85),
        (@"GTX\s*1660\s*(Ti|S)", 62), (@"GTX\s*1660", 55), (@"GTX\s*1650\s*S", 48), (@"GTX\s*1650", 38), (@"GTX\s*1630", 25),
        (@"GTX\s*1080\s*Ti", 105), (@"GTX\s*1080", 80), (@"GTX\s*1070\s*Ti", 75), (@"GTX\s*1070", 68), (@"GTX\s*1060", 50), (@"GTX\s*1050\s*Ti", 30), (@"GTX\s*1050", 25),
        (@"GTX\s*9[78]0", 45), (@"GTX\s*9[56]0", 28),
        // AMD
        (@"RX\s*9070\s*XT", 260), (@"RX\s*9070", 230), (@"RX\s*9060\s*XT", 150), (@"RX\s*9060", 125),
        (@"RX\s*7900\s*XTX", 285), (@"RX\s*7900\s*XT", 250), (@"RX\s*7900\s*GRE", 215), (@"RX\s*7800\s*XT", 195), (@"RX\s*7700\s*XT", 165), (@"RX\s*7700", 150),
        (@"RX\s*7600\s*XT", 118), (@"RX\s*7600", 115),
        (@"RX\s*6950\s*XT", 220), (@"RX\s*6900\s*XT", 210), (@"RX\s*6800\s*XT", 195), (@"RX\s*6800", 170), (@"RX\s*6750\s*XT", 145), (@"RX\s*6700\s*XT", 140),
        (@"RX\s*6700", 128), (@"RX\s*6650\s*XT", 118), (@"RX\s*6600\s*XT", 112), (@"RX\s*6600", 100), (@"RX\s*6500", 42), (@"RX\s*6400", 32),
        (@"RX\s*5700\s*XT", 98), (@"RX\s*5700", 88), (@"RX\s*5600", 75), (@"RX\s*5500", 50), (@"RX\s*590", 52), (@"RX\s*580", 50), (@"RX\s*570", 45), (@"RX\s*Vega\s*64", 65), (@"RX\s*Vega\s*56", 58),
        // Intel Arc
        (@"Arc.*B580", 118), (@"Arc.*B570", 105), (@"Arc.*A770", 105), (@"Arc.*A750", 95), (@"Arc.*A580", 85), (@"Arc.*A380", 35), (@"Arc.*A310", 25),
    };

    /// <summary>Plăci de referință (NVIDIA desktop) pentru texte de tipul „RTX 3060 sau mai bună”.</summary>
    private static readonly (string name, int score)[] Reference =
    {
        ("GTX 1650", 38), ("GTX 1660 Super", 62), ("RTX 2060", 85), ("RTX 3060", 100), ("RTX 4060", 118), ("RTX 3060 Ti", 128), ("RTX 4060 Ti", 140),
        ("RTX 3070", 145), ("RTX 4070", 175), ("RTX 5070", 205), ("RTX 4070 Ti Super", 230), ("RTX 5070 Ti", 255), ("RTX 5080", 290), ("RTX 4090", 330), ("RTX 5090", 400),
    };

    public static int Score(string name)
    {
        name ??= "";
        bool laptop = Regex.IsMatch(name, @"Laptop|Mobile|Max-Q|\bM\b", RegexOptions.IgnoreCase);
        foreach (var (rx, s) in Table)
            if (Regex.IsMatch(name, rx, RegexOptions.IgnoreCase)) return laptop ? (int)(s * 0.72) : s;
        if (Regex.IsMatch(name, @"Radeon.*(780M|890M|880M)", RegexOptions.IgnoreCase)) return 30;
        if (!SystemProfile.IsDiscrete(name)) return 15; // placă integrată
        return 80; // placă dedicată necunoscută (probabil nouă sau rară): mijlocul scalei
    }

    private static int? _mine;
    /// <summary>Scorul plăcii principale (cea dedicată, dacă există).</summary>
    public static int Mine => _mine ??= Score(SystemProfile.MainGpu?.Name);

    /// <summary>Cea mai slabă placă de referință care atinge scorul cerut.</summary>
    public static string ReferenceFor(int score)
    {
        foreach (var (n, s) in Reference) if (s >= score) return n;
        return null; // peste RTX 5090
    }

    private static long? _vram;
    /// <summary>Memoria video a plăcii principale, în MB (din registry: WMI se oprește la 4 GB).</summary>
    public static long VramMb
    {
        get
        {
            if (_vram != null) return _vram.Value;
            long best = 0;
            try
            {
                using var cls = Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}");
                string main = SystemProfile.MainGpu?.Name;
                foreach (var sub in cls?.GetSubKeyNames() ?? Array.Empty<string>())
                {
                    if (!sub.All(char.IsDigit)) continue;
                    try
                    {
                        using var k = cls.OpenSubKey(sub);
                        if (main != null && (k?.GetValue("DriverDesc") as string)?.Trim() != main) continue;
                        long v = k.GetValue("HardwareInformation.qwMemorySize") switch
                        {
                            long l => l,
                            byte[] b when b.Length >= 8 => (long)BitConverter.ToUInt64(b, 0),
                            _ => k.GetValue("HardwareInformation.MemorySize") switch { int i => (uint)i, byte[] b2 when b2.Length >= 4 => BitConverter.ToUInt32(b2, 0), _ => 0L },
                        };
                        best = Math.Max(best, v / 1048576);
                    }
                    catch { }
                }
            }
            catch { }
            return (_vram = best).Value;
        }
    }
}
