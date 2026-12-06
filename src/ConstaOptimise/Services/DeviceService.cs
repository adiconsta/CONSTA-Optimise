using System.Management;
using Microsoft.Win32;

namespace ConstaOptimise.Services;

/// <summary>Un periferic ales de om: numele afișat și identificatorul pe care îl folosește OBS.</summary>
public sealed class DeviceItem
{
    public string Name { get; init; }
    public string ObsId { get; init; }
    public override string ToString() => Name;
}

/// <summary>
/// Microfoanele, ieșirile audio și camerele de pe PC, cu identificatorii exacți pe care îi folosește OBS,
/// ca omul să le aleagă din aplicație, iar scenele să pornească direct cu perifericul bun.
/// </summary>
public static class DeviceService
{
    // proprietățile din registry ale unui dispozitiv audio: numele lui și numele „adaptorului” (ex.: „Razer Seiren X”)
    private const string PropName = "{a45c254e-df1c-4efd-8020-67d146a850e0},2";
    private const string PropIface = "{b3f8fa53-0004-438e-9003-51a46e139bfc},6";

    /// <summary>Microfoanele active. Primul element e mereu „Implicit (din Windows)”.</summary>
    public static List<DeviceItem> Microphones() => Audio("Capture", "{0.0.1.00000000}.");

    /// <summary>Căștile / boxele active.</summary>
    public static List<DeviceItem> Outputs() => Audio("Render", "{0.0.0.00000000}.");

    private static List<DeviceItem> Audio(string kind, string prefix)
    {
        var list = new List<DeviceItem> { new() { Name = Core.Loc.T("live.dev.default"), ObsId = "default" } };
        try
        {
            using var root = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64)
                .OpenSubKey($@"SOFTWARE\Microsoft\Windows\CurrentVersion\MMDevices\Audio\{kind}");
            if (root == null) return list;
            foreach (var guid in root.GetSubKeyNames())
            {
                using var dev = root.OpenSubKey(guid);
                if (dev?.GetValue("DeviceState") is not int state || state != 1) continue; // 1 = activ
                using var props = dev.OpenSubKey("Properties");
                string name = props?.GetValue(PropName) as string, iface = props?.GetValue(PropIface) as string;
                if (string.IsNullOrWhiteSpace(name) && string.IsNullOrWhiteSpace(iface)) continue;
                list.Add(new DeviceItem
                {
                    Name = string.IsNullOrWhiteSpace(iface) ? name : string.IsNullOrWhiteSpace(name) ? iface : $"{name} ({iface})",
                    ObsId = prefix + guid.ToLowerInvariant(),
                });
            }
        }
        catch { }
        return list;
    }

    /// <summary>Camerele web. Primul element e „Fără cameră”.</summary>
    public static List<DeviceItem> Cameras()
    {
        var list = new List<DeviceItem> { new() { Name = Core.Loc.T("live.dev.nocam"), ObsId = "" } };
        try
        {
            using var q = new ManagementObjectSearcher("SELECT Name, PNPDeviceID FROM Win32_PnPEntity WHERE (PNPClass = 'Camera' OR PNPClass = 'Image') AND Status = 'OK'");
            foreach (ManagementObject o in q.Get())
            {
                string name = o["Name"] as string, id = o["PNPDeviceID"] as string;
                if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(id)) continue;
                // OBS identifică o cameră DirectShow prin „Nume:cale”; dacă nu găsește calea, o caută după nume
                string path = @"\\?\" + id.Replace('\\', '#').ToLowerInvariant() + "#{65e8773d-8f56-11d0-a3b9-00a0c9223196}\\global";
                list.Add(new DeviceItem { Name = name, ObsId = name + ":" + path });
            }
        }
        catch { }
        return list;
    }
}
