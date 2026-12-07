using System.Globalization;
using System.Text.RegularExpressions;
using ConstaOptimise.Core;
using Microsoft.Win32;

namespace ConstaOptimise.Services;

/// <summary>O placă video din sistem (din registrul driverelor de afișare).</summary>
public sealed class GpuAdapter
{
    public string Name { get; init; }
    public DateTime? DriverDate { get; init; }
    public string DriverVersion { get; init; }
    public bool Discrete { get; init; }
    public bool Nvidia => Regex.IsMatch(Name ?? "", "NVIDIA|GeForce", RegexOptions.IgnoreCase);
    public bool Amd => Regex.IsMatch(Name ?? "", "AMD|Radeon", RegexOptions.IgnoreCase);
    public bool Intel => Regex.IsMatch(Name ?? "", "Intel", RegexOptions.IgnoreCase);
}

/// <summary>
/// Ce fel de PC este: procesorul (AMD cu două chipleturi, X3D, Intel hibrid), laptop sau desktop, plăcile video, Windows 10 sau 11.
/// FPS Boost alege setările după asta, pentru că ce ajută pe un PC poate strica pe altul
/// (ex. planul High Performance oprește „parcarea” nucleelor de care au nevoie Ryzen 9 7950X3D / 9950X3D).
/// </summary>
public static class SystemProfile
{
    public static bool IsWin11 => Environment.OSVersion.Version.Build >= 22000;

    private static string _cpu;
    public static string CpuName
    {
        get
        {
            if (_cpu != null) return _cpu;
            try
            {
                using var k = Registry.LocalMachine.OpenSubKey(@"HARDWARE\DESCRIPTION\System\CentralProcessor\0");
                _cpu = (k?.GetValue("ProcessorNameString") as string ?? "").Trim();
            }
            catch { _cpu = ""; }
            return _cpu;
        }
    }

    public static bool IsAmdCpu => Regex.IsMatch(CpuName, "AMD|Ryzen", RegexOptions.IgnoreCase);
    public static bool IsIntelCpu => Regex.IsMatch(CpuName, "Intel", RegexOptions.IgnoreCase);

    /// <summary>
    /// Ryzen cu două chipleturi la care AMD cere planul Echilibrat + Game Mode, ca jocul să stea pe chipletul bun
    /// (7900X3D, 7950X3D, 9900X3D, 9950X3D și 9900X / 9950X).
    /// </summary>
    public static bool NeedsCoreParking => Regex.IsMatch(CpuName, @"Ryzen 9 (7900X3D|7950X3D|9900X3D|9950X3D|9900X|9950X)\b", RegexOptions.IgnoreCase);
    public static bool IsX3D => Regex.IsMatch(CpuName, @"\d{4}X3D", RegexOptions.IgnoreCase);

    /// <summary>Generația Intel Core (12, 13, 14) sau 200 pentru Core Ultra 200S; 0 dacă nu e Intel.</summary>
    public static int IntelGen
    {
        get
        {
            var m = Regex.Match(CpuName, @"i[3579]-(1[0-4])\d{3}", RegexOptions.IgnoreCase);
            if (m.Success) return int.Parse(m.Groups[1].Value);
            if (Regex.IsMatch(CpuName, @"Ultra [579] 2\d\d", RegexOptions.IgnoreCase)) return 200;
            return 0;
        }
    }

    public static int PCoreCount
    {
        get
        {
            long m = CpuTopology.PCoreMask;
            int n = 0; while (m != 0) { n += (int)(m & 1); m >>= 1; }
            return n;
        }
    }

    /// <summary>Intel Application Optimization (APO) merge pe Intel 12–14 și Core Ultra 200S cu cel puțin 6 nuclee P.</summary>
    public static bool ApoEligible => IntelGen is 12 or 13 or 14 or 200 && CpuTopology.IsHybrid && PCoreCount >= 6;

    public static bool IsLaptop
    {
        get
        {
            try { return Native.GetSystemPowerStatus(out var s) && s.BatteryFlag != 128 && s.BatteryFlag != 255; }
            catch { return false; }
        }
    }

    public static bool OnBattery
    {
        get
        {
            try { return Native.GetSystemPowerStatus(out var s) && s.ACLineStatus == 0; }
            catch { return false; }
        }
    }

    // ---------------- plăcile video ----------------
    private const string DisplayClass = @"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}";
    private static List<GpuAdapter> _gpus;

    public static List<GpuAdapter> Gpus()
    {
        if (_gpus != null) return _gpus;
        var list = new List<GpuAdapter>();
        try
        {
            using var root = Registry.LocalMachine.OpenSubKey(DisplayClass);
            foreach (var sub in root?.GetSubKeyNames() ?? Array.Empty<string>())
            {
                if (!Regex.IsMatch(sub, @"^\d{4}$")) continue;
                try
                {
                    using var k = root.OpenSubKey(sub);
                    string name = k?.GetValue("DriverDesc") as string;
                    if (string.IsNullOrWhiteSpace(name) || Regex.IsMatch(name, "Basic Display|Basic Render|Remote|Virtual|Parsec|Meta|Hyper-V|Citrix|DisplayLink", RegexOptions.IgnoreCase)) continue;
                    DateTime? date = null;
                    if (k.GetValue("DriverDate") is string ds && DateTime.TryParseExact(ds, new[] { "M-d-yyyy", "MM-dd-yyyy" }, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d)) date = d;
                    list.Add(new GpuAdapter { Name = name.Trim(), DriverDate = date, DriverVersion = k.GetValue("DriverVersion") as string, Discrete = IsDiscrete(name) });
                }
                catch { }
            }
        }
        catch { }
        return _gpus = list.GroupBy(g => g.Name).Select(g => g.OrderByDescending(x => x.DriverDate).First()).ToList();
    }

    /// <summary>Placă dedicată: orice NVIDIA, Radeon RX / Pro, Intel Arc A / B (nu „Radeon Graphics” sau „Arc Graphics” integrate în procesor).</summary>
    public static bool IsDiscrete(string name)
    {
        name ??= "";
        if (Regex.IsMatch(name, "NVIDIA|GeForce|Quadro", RegexOptions.IgnoreCase)) return true;
        if (Regex.IsMatch(name, @"Radeon\s*(\(TM\)\s*)?(RX|Pro)\s", RegexOptions.IgnoreCase)) return true;
        if (Regex.IsMatch(name, @"Arc\s*(\(TM\)\s*)?[AB]\d{3}", RegexOptions.IgnoreCase)) return true;
        return false;
    }

    public static GpuAdapter MainGpu => Gpus().FirstOrDefault(g => g.Discrete) ?? Gpus().FirstOrDefault();
    public static bool HasHybridGraphics => Gpus().Any(g => g.Discrete) && Gpus().Any(g => !g.Discrete);

    /// <summary>RTX 40 / 50: DLSS Frame Generation cere „Hardware-accelerated GPU scheduling” pornit.</summary>
    public static bool HasFrameGenGpu => Gpus().Any(g => GpuCaps.From(g.Name).DlssFrameGen);
}
