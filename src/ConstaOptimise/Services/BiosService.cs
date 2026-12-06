using System.Diagnostics;
using System.Management;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using ConstaOptimise.Core;
using Microsoft.Win32;

namespace ConstaOptimise.Services;

public sealed class BiosCheck
{
    public string Id { get; init; }
    public string Icon { get; init; }
    public string Title { get; init; }
    /// <summary>"ok" | "warn" | "bad" | "info"</summary>
    public string Level { get; init; }
    public string Status { get; init; }
    public string Detail { get; init; }
    /// <summary>Pașii din BIOS, pentru producătorul plăcii de bază detectat.</summary>
    public string Steps { get; init; }
    public bool HasSteps => !string.IsNullOrEmpty(Steps);
}

public sealed class BiosReport
{
    public string Vendor { get; init; }
    public string Board { get; init; }
    public string BiosVersion { get; init; }
    public string BiosDate { get; init; }
    public string BiosKey { get; init; }
    public List<BiosCheck> Checks { get; init; } = new();
}

/// <summary>
/// Asistent BIOS: verifică setările care contează pentru gaming (XMP/EXPO, Resizable BAR, UEFI, microcod, vechimea BIOS-ului)
/// și dă pașii exacți pentru producătorul plăcii de bază (ASUS, MSI, Gigabyte, ASRock).
/// </summary>
public static class BiosService
{
    [DllImport("kernel32.dll")] private static extern bool GetFirmwareType(out int type); // 1 = BIOS (legacy), 2 = UEFI

    private static List<ManagementBaseObject> Q(string wql)
    {
        try { using var s = new ManagementObjectSearcher(wql); return s.Get().Cast<ManagementBaseObject>().ToList(); }
        catch { return new(); }
    }
    private static string S(ManagementBaseObject o, string n) { try { return o[n]?.ToString()?.Trim(); } catch { return null; } }

    private enum Brand { Asus, Msi, Gigabyte, Asrock, Other }

    private static Brand BrandOf(string vendor)
    {
        vendor = (vendor ?? "").ToUpperInvariant();
        if (vendor.Contains("ASUS")) return Brand.Asus;
        if (vendor.Contains("MICRO-STAR") || vendor.Contains("MSI")) return Brand.Msi;
        if (vendor.Contains("GIGABYTE")) return Brand.Gigabyte;
        if (vendor.Contains("ASROCK")) return Brand.Asrock;
        return Brand.Other;
    }

    // pașii, pe producător (RO / EN)
    private static string Steps(Brand b, string what, bool amd)
    {
        bool en = Loc.I.IsEnglish;
        string profile = amd ? "EXPO" : "XMP";
        return (b, what) switch
        {
            (Brand.Asus, "xmp") => en ? $"1. Restart and press DEL (or F2) to enter the BIOS.\n2. In EZ Mode, set “{profile}” to Profile 1 — or press F7 → Ai Tweaker → Ai Overclock Tuner → {profile} I.\n3. Press F10 to save and restart."
                                     : $"1. Repornește și apasă DEL (sau F2) ca să intri în BIOS.\n2. În EZ Mode, setează „{profile}” pe Profile 1 — sau F7 → Ai Tweaker → Ai Overclock Tuner → {profile} I.\n3. Apasă F10 ca să salvezi și repornești.",
            (Brand.Msi, "xmp") => en ? $"1. Restart and press DEL to enter the BIOS.\n2. At the top of EZ Mode, turn on the “{(amd ? "EXPO" : "XMP")}” button and pick Profile 1 (on older boards it's called A-XMP).\n3. Press F10 to save and restart."
                                     : $"1. Repornește și apasă DEL ca să intri în BIOS.\n2. Sus în EZ Mode, activează butonul „{(amd ? "EXPO" : "XMP")}” și alege Profile 1 (pe plăcile mai vechi se numește A-XMP).\n3. Apasă F10 ca să salvezi și repornești.",
            (Brand.Gigabyte, "xmp") => en ? $"1. Restart and press DEL to enter the BIOS (F2 switches to Advanced Mode).\n2. Tweaker → Extreme Memory Profile (X.M.P.) / {profile} → Profile 1.\n3. Press F10 to save and restart."
                                          : $"1. Repornește și apasă DEL ca să intri în BIOS (F2 trece în Advanced Mode).\n2. Tweaker → Extreme Memory Profile (X.M.P.) / {profile} → Profile 1.\n3. Apasă F10 ca să salvezi și repornești.",
            (Brand.Asrock, "xmp") => en ? $"1. Restart and press F2 or DEL (F6 switches to Advanced Mode).\n2. OC Tweaker → DRAM Configuration → Load {profile} Setting → Profile 1.\n3. Press F10 to save and restart."
                                        : $"1. Repornește și apasă F2 sau DEL (F6 trece în Advanced Mode).\n2. OC Tweaker → DRAM Configuration → Load {profile} Setting → Profile 1.\n3. Apasă F10 ca să salvezi și repornești.",
            (_, "xmp") => en ? $"1. Restart and press DEL / F2 to enter the BIOS.\n2. Look for “{profile}”, “DOCP” or “Memory Profile” in the overclocking / memory section and select Profile 1.\n3. Save and restart (usually F10)."
                             : $"1. Repornește și apasă DEL / F2 ca să intri în BIOS.\n2. Caută „{profile}”, „DOCP” sau „Memory Profile” în secțiunea de overclocking / memorie și alege Profile 1.\n3. Salvează și repornește (de obicei F10).",

            (Brand.Asus, "rebar") => en ? "1. Enter the BIOS (DEL), press F7 for Advanced Mode.\n2. Advanced → PCI Subsystem Settings → Above 4G Decoding: Enabled, Re-Size BAR Support: Enabled.\n3. Boot → CSM (Compatibility Support Module): Disabled.\n4. F10 to save."
                                        : "1. Intră în BIOS (DEL), apasă F7 pentru Advanced Mode.\n2. Advanced → PCI Subsystem Settings → Above 4G Decoding: Enabled, Re-Size BAR Support: Enabled.\n3. Boot → CSM (Compatibility Support Module): Disabled.\n4. F10 ca să salvezi.",
            (Brand.Msi, "rebar") => en ? "1. Enter the BIOS (DEL), press F7 for Advanced Mode.\n2. Settings → Advanced → PCI Subsystem Settings → Above 4G Memory / Crypto Currency Mining: Enabled, Re-Size BAR Support: Enabled.\n3. Settings → Advanced → Windows OS Configuration → BIOS CSM/UEFI Mode: UEFI.\n4. F10 to save."
                                       : "1. Intră în BIOS (DEL), apasă F7 pentru Advanced Mode.\n2. Settings → Advanced → PCI Subsystem Settings → Above 4G Memory / Crypto Currency Mining: Enabled, Re-Size BAR Support: Enabled.\n3. Settings → Advanced → Windows OS Configuration → BIOS CSM/UEFI Mode: UEFI.\n4. F10 ca să salvezi.",
            (Brand.Gigabyte, "rebar") => en ? "1. Enter the BIOS (DEL), F2 for Advanced Mode.\n2. Settings → IO Ports → Above 4G Decoding: Enabled, Re-Size BAR Support: Auto / Enabled.\n3. Boot → CSM Support: Disabled.\n4. F10 to save."
                                            : "1. Intră în BIOS (DEL), F2 pentru Advanced Mode.\n2. Settings → IO Ports → Above 4G Decoding: Enabled, Re-Size BAR Support: Auto / Enabled.\n3. Boot → CSM Support: Disabled.\n4. F10 ca să salvezi.",
            (Brand.Asrock, "rebar") => en ? "1. Enter the BIOS (F2 / DEL), F6 for Advanced Mode.\n2. Advanced → Chipset Configuration → Above 4G Decoding: Enabled, C.A.M. (Clever Access Memory): Enabled.\n3. Boot → CSM: Disabled.\n4. F10 to save."
                                          : "1. Intră în BIOS (F2 / DEL), F6 pentru Advanced Mode.\n2. Advanced → Chipset Configuration → Above 4G Decoding: Enabled, C.A.M. (Clever Access Memory): Enabled.\n3. Boot → CSM: Disabled.\n4. F10 ca să salvezi.",
            (_, "rebar") => en ? "1. Enter the BIOS.\n2. Enable “Above 4G Decoding” and “Re-Size BAR” / “Smart Access Memory” (usually under Advanced → PCI settings).\n3. Disable CSM (Boot section).\n4. Save and restart."
                               : "1. Intră în BIOS.\n2. Activează „Above 4G Decoding” și „Re-Size BAR” / „Smart Access Memory” (de obicei în Advanced → PCI).\n3. Dezactivează CSM (secțiunea Boot).\n4. Salvează și repornește.",

            (_, "update") => b switch
            {
                Brand.Asus => en ? "Download the latest BIOS from the ASUS support page of your board, copy it to a FAT32 USB stick and use EZ Flash (BIOS → Tool → ASUS EZ Flash). Don't turn off the PC during the update." : "Descarcă ultimul BIOS de pe pagina de suport ASUS a plăcii, copiază-l pe un stick USB FAT32 și folosește EZ Flash (BIOS → Tool → ASUS EZ Flash). Nu opri PC-ul în timpul update-ului.",
                Brand.Msi => en ? "Download the latest BIOS from MSI's support page for your board, copy it to a FAT32 USB stick and use M-Flash (button in the BIOS). Don't turn off the PC during the update." : "Descarcă ultimul BIOS de pe pagina de suport MSI a plăcii, copiază-l pe un stick USB FAT32 și folosește M-Flash (butonul din BIOS). Nu opri PC-ul în timpul update-ului.",
                Brand.Gigabyte => en ? "Download the latest BIOS from Gigabyte's support page for your board, copy it to a FAT32 USB stick and use Q-Flash (F8 in the BIOS). Don't turn off the PC during the update." : "Descarcă ultimul BIOS de pe pagina de suport Gigabyte a plăcii, copiază-l pe un stick USB FAT32 și folosește Q-Flash (F8 în BIOS). Nu opri PC-ul în timpul update-ului.",
                Brand.Asrock => en ? "Download the latest BIOS from ASRock's support page for your board, copy it to a FAT32 USB stick and use Instant Flash (BIOS → Tool). Don't turn off the PC during the update." : "Descarcă ultimul BIOS de pe pagina de suport ASRock a plăcii, copiază-l pe un stick USB FAT32 și folosește Instant Flash (BIOS → Tool). Nu opri PC-ul în timpul update-ului.",
                _ => en ? "Download the latest BIOS from your motherboard maker's support page and follow their flashing guide. Don't turn off the PC during the update." : "Descarcă ultimul BIOS de pe pagina de suport a producătorului plăcii și urmează ghidul lor de update. Nu opri PC-ul în timpul update-ului.",
            },
            _ => null,
        };
    }

    public static BiosReport Run()
    {
        var bb = Q("SELECT Manufacturer, Product FROM Win32_BaseBoard").FirstOrDefault();
        var bios = Q("SELECT SMBIOSBIOSVersion, ReleaseDate FROM Win32_BIOS").FirstOrDefault();
        var cpu = Q("SELECT Name, Manufacturer FROM Win32_Processor").FirstOrDefault();
        string vendor = bb != null ? S(bb, "Manufacturer") : null, product = bb != null ? S(bb, "Product") : null;
        var brand = BrandOf(vendor);
        string cpuName = cpu != null ? S(cpu, "Name") : "";
        bool amd = (cpu != null ? S(cpu, "Manufacturer") : "")?.Contains("AMD", StringComparison.OrdinalIgnoreCase) == true;

        DateTime? biosDate = null;
        string rd = bios != null ? S(bios, "ReleaseDate") : null;
        if (rd != null && rd.Length >= 8 && DateTime.TryParseExact(rd[..8], "yyyyMMdd", null, System.Globalization.DateTimeStyles.None, out var bd)) biosDate = bd;

        var checks = new List<BiosCheck>();

        // 1. XMP / EXPO
        var ram = Q("SELECT ConfiguredClockSpeed, Speed, SMBIOSMemoryType, PartNumber FROM Win32_PhysicalMemory");
        if (ram.Count > 0)
        {
            uint conf = ram.Select(r => r["ConfiguredClockSpeed"] is uint c ? c : 0u).Max();
            uint rated = ram.Select(r => r["Speed"] is uint c ? c : 0u).Max();
            uint type = ram[0]["SMBIOSMemoryType"] is uint t ? t : 0;
            string ddr = type == 34 ? "DDR5" : type == 26 ? "DDR4" : "RAM";
            // vitezele standard (JEDEC) – peste ele înseamnă că profilul e activ
            bool atJedec = (type == 26 && conf <= 2666) || (type == 34 && conf <= 4800);
            bool below = rated > 0 && conf > 0 && conf + 50 < rated;
            string lvl = atJedec || below ? "warn" : "ok";
            checks.Add(new BiosCheck
            {
                Id = "xmp", Icon = "", Title = amd ? "EXPO / DOCP" : "XMP",
                Level = lvl,
                Status = lvl == "ok" ? Loc.F("bios.xmp.ok", conf, ddr) : Loc.F("bios.xmp.bad", conf, ddr),
                Detail = Loc.T(lvl == "ok" ? "bios.xmp.okd" : "bios.xmp.detail"),
                Steps = lvl == "ok" ? null : Steps(brand, "xmp", amd),
            });
        }

        // 2. Resizable BAR (detectat sigur pe NVIDIA prin nvidia-smi: BAR1 ≈ toată memoria video)
        var rebar = ReBarState();
        checks.Add(new BiosCheck
        {
            Id = "rebar", Icon = "", Title = amd ? "Resizable BAR / Smart Access Memory" : "Resizable BAR",
            Level = rebar == true ? "ok" : rebar == false ? "warn" : "info",
            Status = Loc.T(rebar == true ? "bios.rebar.ok" : rebar == false ? "bios.rebar.bad" : "bios.rebar.unknown"),
            Detail = Loc.T(rebar == true ? "bios.rebar.okd" : "bios.rebar.detail"),
            Steps = rebar == true ? null : Steps(brand, "rebar", amd),
        });

        // 3. UEFI (necesar pentru Resizable BAR și Secure Boot)
        bool uefi = GetFirmwareType(out int ft) && ft == 2;
        bool secure = false;
        try { using var k = Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Control\SecureBoot\State"); secure = (k?.GetValue("UEFISecureBootEnabled") as int?) == 1; } catch { }
        checks.Add(new BiosCheck
        {
            Id = "uefi", Icon = "", Title = Loc.T("bios.uefi"),
            Level = uefi ? "ok" : "warn",
            Status = uefi ? Loc.T(secure ? "bios.uefi.ok.sb" : "bios.uefi.ok") : Loc.T("bios.uefi.bad"),
            Detail = Loc.T(uefi ? "bios.uefi.okd" : "bios.uefi.detail"),
        });

        // 4. microcodul Intel 13/14 (problema de instabilitate Vmin Shift: rezolvată cu microcodul 0x12B+)
        bool raptor = !amd && Regex.IsMatch(cpuName ?? "", @"\b(13|14)\d{2,3}[A-Z]*\b") && Regex.IsMatch(cpuName ?? "", @"i[579]-");
        if (raptor)
        {
            uint mc = MicrocodeRevision();
            bool okMc = mc >= 0x12B;
            checks.Add(new BiosCheck
            {
                Id = "microcode", Icon = "", Title = Loc.T("bios.mc"),
                Level = mc == 0 ? "info" : okMc ? "ok" : "bad",
                Status = mc == 0 ? Loc.T("bios.mc.unknown") : okMc ? Loc.F("bios.mc.ok", $"0x{mc:X}") : Loc.F("bios.mc.bad", $"0x{mc:X}"),
                Detail = Loc.T("bios.mc.detail"),
                Steps = okMc ? null : Steps(brand, "update", amd),
            });
        }

        // 5. vechimea BIOS-ului
        if (biosDate.HasValue)
        {
            double years = (DateTime.Now - biosDate.Value).TotalDays / 365.25;
            checks.Add(new BiosCheck
            {
                Id = "age", Icon = "", Title = Loc.T("bios.age"),
                Level = years > 2 ? "warn" : "ok",
                Status = Loc.F(years > 2 ? "bios.age.bad" : "bios.age.ok", biosDate.Value.ToString("dd.MM.yyyy")),
                Detail = Loc.T("bios.age.detail"),
                Steps = years > 2 ? Steps(brand, "update", amd) : null,
            });
        }

        return new BiosReport
        {
            Vendor = vendor ?? "—", Board = product ?? "—",
            BiosVersion = bios != null ? S(bios, "SMBIOSBIOSVersion") : "—",
            BiosDate = biosDate?.ToString("dd.MM.yyyy") ?? "—",
            BiosKey = brand == Brand.Asrock ? "F2 / DEL" : "DEL",
            Checks = checks,
        };
    }

    /// <summary>true/false pe NVIDIA (din nvidia-smi), null dacă nu se poate determina.</summary>
    private static bool? ReBarState()
    {
        try
        {
            string smi = Path.Combine(Environment.SystemDirectory, "nvidia-smi.exe");
            if (!File.Exists(smi)) return null;
            var psi = new ProcessStartInfo(smi, "-q -d MEMORY") { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true };
            using var p = Process.Start(psi);
            string o = p.StandardOutput.ReadToEnd();
            p.WaitForExit(5000);
            var bar1 = Regex.Match(o, @"BAR1 Memory Usage[\s\S]*?Total\s*:\s*(\d+)\s*MiB");
            if (!bar1.Success) return null;
            return int.Parse(bar1.Groups[1].Value) > 1024; // fără ReBAR: 256 MiB
        }
        catch { return null; }
    }

    private static uint MicrocodeRevision()
    {
        try
        {
            using var k = Registry.LocalMachine.OpenSubKey(@"HARDWARE\DESCRIPTION\System\CentralProcessor\0");
            if (k?.GetValue("Update Revision") is byte[] b && b.Length >= 8) return BitConverter.ToUInt32(b, 4);
        }
        catch { }
        return 0;
    }

    /// <summary>Repornește direct în BIOS (doar pe sisteme UEFI).</summary>
    public static void RestartToBios()
        => Process.Start(new ProcessStartInfo("shutdown", "/r /fw /t 5") { UseShellExecute = false, CreateNoWindow = true });
}
