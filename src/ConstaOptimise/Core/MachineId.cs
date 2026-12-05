using System.Security.Cryptography;
using System.Text;
using Microsoft.Win32;

namespace ConstaOptimise.Core;

/// <summary>ID-ul PC-ului (XXXX-XXXX), derivat din MachineGuid. Se schimbă doar la reinstalarea Windows.</summary>
public static class MachineId
{
    private static string _cached;

    public static string Current => _cached ??= Compute();

    private static string Compute()
    {
        string guid = null;
        try
        {
            using var hklm = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64);
            using var key = hklm.OpenSubKey(@"SOFTWARE\Microsoft\Cryptography");
            guid = key?.GetValue("MachineGuid") as string;
        }
        catch { }
        guid ??= Environment.MachineName;
        byte[] h = SHA256.HashData(Encoding.UTF8.GetBytes("CONSTA-Optimise|" + guid.Trim().ToLowerInvariant()));
        return $"{h[0]:X2}{h[1]:X2}-{h[2]:X2}{h[3]:X2}";
    }
}
