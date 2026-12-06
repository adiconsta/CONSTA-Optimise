using System.Management;
using ConstaOptimise.Core;
using Microsoft.Win32;

namespace ConstaOptimise.Services;

public sealed class InfoItem
{
    private string _key;
    /// <summary>Eticheta se traduce la afișare (cheia e textul în română).</summary>
    public string Key { get => Loc.T(_key); init => _key = value; }
    public string Value { get; init; }
}

public sealed class InfoSection
{
    private string _title;
    public string Title { get => Loc.T(_title); init => _title = value; }
    public string Icon { get; init; }
    public List<InfoItem> Items { get; } = new();
    public void Add(string key, object value)
    {
        string v = value?.ToString()?.Trim();
        if (!string.IsNullOrEmpty(v)) Items.Add(new InfoItem { Key = key, Value = v });
    }
}

public sealed class DiskHealth
{
    public string Name { get; init; }
    public string Type { get; init; }
    public string Bus { get; init; }
    public double Size { get; init; }
    public string Health { get; init; }
    public bool IsHealthy { get; init; }
}

public sealed class SystemSummary
{
    public string OsName { get; set; }
    public string CpuName { get; set; }
    public string GpuName { get; set; }
    public string RamText { get; set; }
    public string BoardName { get; set; }
    public string ComputerName { get; set; }
    public DateTime BootTime { get; set; }
    public List<InfoSection> Sections { get; } = new();
    public List<DiskHealth> Disks { get; } = new();
}

/// <summary>Specificatiile PC-ului (WMI + registry). Se citesc o singura data.</summary>
public static class SystemInfoService
{
    private static Task<SystemSummary> _cached;
    public static Task<SystemSummary> GetAsync() => _cached ??= Task.Run(Load);

    private static List<ManagementBaseObject> Query(string wql, string scope = @"root\cimv2")
    {
        try
        {
            using var s = new ManagementObjectSearcher(scope, wql);
            return s.Get().Cast<ManagementBaseObject>().ToList();
        }
        catch { return new List<ManagementBaseObject>(); }
    }

    private static object P(ManagementBaseObject o, string name)
    {
        try { return o[name]; } catch { return null; }
    }

    private static SystemSummary Load()
    {
        var sum = new SystemSummary { ComputerName = Environment.MachineName };

        // ---------- Sistem de operare ----------
        var os = new InfoSection { Title = "Sistem de operare", Icon = "" };
        var osObj = Query("SELECT Caption, Version, BuildNumber, OSArchitecture, LastBootUpTime, InstallDate FROM Win32_OperatingSystem").FirstOrDefault();
        string displayVersion = null;
        try
        {
            using var k = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion");
            displayVersion = k?.GetValue("DisplayVersion") as string;
        }
        catch { }
        if (osObj != null)
        {
            sum.OsName = $"{P(osObj, "Caption")} {displayVersion}".Replace("Microsoft ", "").Trim();
            os.Add("Sistem", sum.OsName);
            os.Add("Build", P(osObj, "BuildNumber"));
            os.Add("Arhitectură", P(osObj, "OSArchitecture"));
            if (P(osObj, "LastBootUpTime") is string boot)
            {
                sum.BootTime = ManagementDateTimeConverter.ToDateTime(boot);
                os.Add("Pornit la", sum.BootTime.ToString("dd.MM.yyyy HH:mm"));
            }
            if (P(osObj, "InstallDate") is string inst)
                os.Add("Instalat la", ManagementDateTimeConverter.ToDateTime(inst).ToString("dd.MM.yyyy"));
        }
        os.Add("Nume PC", Environment.MachineName);
        os.Add("Utilizator", Environment.UserName);
        sum.Sections.Add(os);

        // ---------- Procesor ----------
        var cpu = new InfoSection { Title = "Procesor", Icon = "" };
        foreach (var c in Query("SELECT Name, NumberOfCores, NumberOfLogicalProcessors, MaxClockSpeed, L2CacheSize, L3CacheSize, SocketDesignation, Manufacturer FROM Win32_Processor"))
        {
            sum.CpuName ??= P(c, "Name")?.ToString()?.Trim();
            cpu.Add("Model", sum.CpuName);
            cpu.Add("Producător", P(c, "Manufacturer"));
            cpu.Add("Nuclee / Fire", $"{P(c, "NumberOfCores")} / {P(c, "NumberOfLogicalProcessors")}");
            if (P(c, "MaxClockSpeed") is uint mhz) cpu.Add("Frecvență de bază", $"{mhz / 1000.0:0.00} GHz");
            if (P(c, "L2CacheSize") is uint l2 && l2 > 0) cpu.Add("Cache L2", Fmt.Bytes(l2 * 1024.0));
            if (P(c, "L3CacheSize") is uint l3 && l3 > 0) cpu.Add("Cache L3", Fmt.Bytes(l3 * 1024.0));
            cpu.Add("Socket", P(c, "SocketDesignation"));
        }
        sum.Sections.Add(cpu);

        // ---------- Placa video ----------
        var gpu = new InfoSection { Title = "Placă video", Icon = "" };
        foreach (var g in Query("SELECT Name, DriverVersion, DriverDate, CurrentHorizontalResolution, CurrentVerticalResolution, CurrentRefreshRate, VideoProcessor FROM Win32_VideoController"))
        {
            string name = P(g, "Name")?.ToString();
            if (string.IsNullOrEmpty(name) || name.Contains("Remote", StringComparison.OrdinalIgnoreCase) || name.Contains("Virtual", StringComparison.OrdinalIgnoreCase)) continue;
            bool discrete = name.Contains("NVIDIA", StringComparison.OrdinalIgnoreCase) || name.Contains("Radeon RX", StringComparison.OrdinalIgnoreCase) || name.Contains("Arc", StringComparison.OrdinalIgnoreCase);
            if (sum.GpuName == null || discrete) sum.GpuName = name;
            gpu.Add("Model", name);
            ulong vram = GetVram(name);
            if (vram > 0) gpu.Add("Memorie video (VRAM)", Fmt.Bytes(vram));
            gpu.Add("Versiune driver", P(g, "DriverVersion"));
            if (P(g, "DriverDate") is string dd && dd.Length >= 8)
            {
                try { gpu.Add("Data driver", ManagementDateTimeConverter.ToDateTime(dd).ToString("dd.MM.yyyy")); } catch { }
            }
            if (P(g, "CurrentHorizontalResolution") is uint w && w > 0)
                gpu.Add("Rezoluție / Refresh", $"{w} × {P(g, "CurrentVerticalResolution")} @ {P(g, "CurrentRefreshRate")} Hz");
        }
        sum.Sections.Add(gpu);

        // ---------- Memorie RAM ----------
        var ram = new InfoSection { Title = "Memorie RAM", Icon = "" };
        ulong totalRam = 0; int sticks = 0; uint speed = 0; string ddr = null;
        var moduleLines = new List<string>();
        foreach (var m in Query("SELECT Capacity, Speed, ConfiguredClockSpeed, Manufacturer, PartNumber, DeviceLocator, SMBIOSMemoryType FROM Win32_PhysicalMemory"))
        {
            ulong cap = P(m, "Capacity") is ulong c ? c : 0;
            totalRam += cap; sticks++;
            uint s = P(m, "ConfiguredClockSpeed") is uint cs && cs > 0 ? cs : (P(m, "Speed") is uint sp ? sp : 0);
            speed = Math.Max(speed, s);
            ddr ??= P(m, "SMBIOSMemoryType") is uint t ? t switch { 20 => "DDR", 21 => "DDR2", 24 => "DDR3", 26 => "DDR4", 34 => "DDR5", _ => null } : null;
            moduleLines.Add($"{P(m, "DeviceLocator")}: {Fmt.Bytes(cap)} {P(m, "Manufacturer")?.ToString()?.Trim()} {P(m, "PartNumber")?.ToString()?.Trim()}".Trim());
        }
        sum.RamText = $"{Fmt.Bytes(totalRam)} {ddr} {(speed > 0 ? speed + " MT/s" : "")}".Replace("  ", " ").Trim();
        ram.Add("Total", Fmt.Bytes(totalRam));
        ram.Add("Tip", ddr);
        if (speed > 0) ram.Add("Viteză", $"{speed} MT/s");
        ram.Add("Module", sticks > 0 ? Loc.F(sticks == 1 ? "si.module1" : "si.modules", sticks) : null);
        for (int i = 0; i < moduleLines.Count; i++) ram.Add(Loc.F("si.slot", i + 1), moduleLines[i]);
        sum.Sections.Add(ram);

        // ---------- Placa de baza ----------
        var mb = new InfoSection { Title = "Placă de bază & BIOS", Icon = "" };
        var board = Query("SELECT Manufacturer, Product FROM Win32_BaseBoard").FirstOrDefault();
        if (board != null)
        {
            sum.BoardName = $"{P(board, "Manufacturer")} {P(board, "Product")}".Trim();
            mb.Add("Producător", P(board, "Manufacturer"));
            mb.Add("Model", P(board, "Product"));
        }
        var bios = Query("SELECT SMBIOSBIOSVersion, ReleaseDate, Manufacturer FROM Win32_BIOS").FirstOrDefault();
        if (bios != null)
        {
            mb.Add("BIOS", $"{P(bios, "Manufacturer")} {P(bios, "SMBIOSBIOSVersion")}");
            if (P(bios, "ReleaseDate") is string rd) { try { mb.Add("Data BIOS", ManagementDateTimeConverter.ToDateTime(rd).ToString("dd.MM.yyyy")); } catch { } }
        }
        var cs2 = Query("SELECT Manufacturer, Model FROM Win32_ComputerSystem").FirstOrDefault();
        if (cs2 != null)
        {
            // „Chillblast Chillblast The Vantage…”: nu repetăm producătorul dacă modelul începe deja cu el
            string man = $"{P(cs2, "Manufacturer")}".Trim(), mod = $"{P(cs2, "Model")}".Trim();
            string sys = mod.StartsWith(man, StringComparison.OrdinalIgnoreCase) || man.Length == 0 ? mod : $"{man} {mod}";
            if (!string.IsNullOrWhiteSpace(sys) && !sys.Contains("To Be Filled", StringComparison.OrdinalIgnoreCase) && !sys.Contains("System Product Name", StringComparison.OrdinalIgnoreCase))
                mb.Add("Sistem", sys);
        }
        sum.Sections.Add(mb);

        // ---------- Stocare ----------
        var st = new InfoSection { Title = "Stocare", Icon = "" };
        foreach (var d in Query("SELECT FriendlyName, MediaType, BusType, HealthStatus, Size FROM MSFT_PhysicalDisk", @"root\Microsoft\Windows\Storage"))
        {
            string type = (P(d, "MediaType") is ushort mt ? mt : 0) switch { 3 => "HDD", 4 => "SSD", 5 => "SCM", _ => Loc.T("si.disk") };
            string bus = (P(d, "BusType") is ushort bt ? bt : 0) switch { 17 => "NVMe", 11 => "SATA", 7 => "USB", 8 => "RAID", 10 => "SAS", _ => "" };
            if (bus == "NVMe") type = "SSD NVMe";
            ushort hs = P(d, "HealthStatus") is ushort h ? h : (ushort)5;
            string health = Loc.T(hs switch { 0 => "si.h.good", 1 => "si.h.warn", 2 => "si.h.bad", _ => "si.h.unknown" });
            double size = P(d, "Size") is ulong sz ? sz : 0;
            var disk = new DiskHealth { Name = P(d, "FriendlyName")?.ToString(), Type = type, Bus = bus, Size = size, Health = health, IsHealthy = hs == 0 };
            sum.Disks.Add(disk);
            st.Add(disk.Name, Loc.F("si.diskline", type, Fmt.Bytes(size), health));
        }
        foreach (var drive in DriveInfo.GetDrives().Where(x => x.IsReady && x.DriveType == DriveType.Fixed))
            st.Add(Loc.F("si.partition", drive.Name.TrimEnd('\\')), Loc.F("si.partline", Fmt.Bytes(drive.TotalFreeSpace), Fmt.Bytes(drive.TotalSize), drive.DriveFormat));
        sum.Sections.Add(st);

        // ---------- Retea ----------
        var net = new InfoSection { Title = "Rețea", Icon = "" };
        foreach (var n in Query("SELECT Name, Speed, MACAddress FROM Win32_NetworkAdapter WHERE NetEnabled = TRUE AND PhysicalAdapter = TRUE"))
        {
            string speedText = P(n, "Speed") is ulong bps && bps > 0 && bps < ulong.MaxValue
                ? (bps >= 1_000_000_000 ? $"{bps / 1_000_000_000.0:0.#} Gbps" : $"{bps / 1_000_000} Mbps") : "";
            net.Add(P(n, "Name")?.ToString(), speedText);
        }
        sum.Sections.Add(net);

        // ---------- Audio & monitoare ----------
        var other = new InfoSection { Title = "Periferice", Icon = "" };
        // fiecare dispozitiv o singură dată (cu „×2” dacă se repetă), iar eticheta doar pe primul rând din grup
        void AddGroup(string label, IEnumerable<string> names)
        {
            bool first = true;
            foreach (var g in names.Where(n => !string.IsNullOrWhiteSpace(n)).GroupBy(n => n.Trim()))
            {
                other.Add(first ? label : "", g.Count() > 1 ? $"{g.Key}  ×{g.Count()}" : g.Key);
                first = false;
            }
        }
        AddGroup("Audio", Query("SELECT Name FROM Win32_SoundDevice").Select(a => $"{P(a, "Name")}"));
        AddGroup("Monitor", Query("SELECT Name FROM Win32_DesktopMonitor").Select(m => $"{P(m, "Name")}"));
        if (other.Items.Count > 0) sum.Sections.Add(other);

        return sum;
    }

    /// <summary>Win32_VideoController.AdapterRAM e limitat la 4 GB, asa ca citim VRAM-ul real din registry.</summary>
    private static ulong GetVram(string gpuName)
    {
        try
        {
            using var cls = Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}");
            if (cls == null) return 0;
            foreach (var sub in cls.GetSubKeyNames())
            {
                if (!sub.All(char.IsDigit)) continue;
                using var k = cls.OpenSubKey(sub);
                if (k?.GetValue("DriverDesc") as string != gpuName) continue;
                object v = k.GetValue("HardwareInformation.qwMemorySize");
                if (v is long l) return (ulong)l;
                if (v is byte[] b && b.Length >= 8) return BitConverter.ToUInt64(b, 0);
                object v2 = k.GetValue("HardwareInformation.MemorySize");
                if (v2 is int i) return (uint)i;
                if (v2 is byte[] b2 && b2.Length >= 4) return BitConverter.ToUInt32(b2, 0);
            }
        }
        catch { }
        return 0;
    }
}
