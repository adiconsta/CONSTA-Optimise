using System.Diagnostics;
using System.Management;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using ConstaOptimise.Core;
using Microsoft.Win32;

namespace ConstaOptimise.Services;

public sealed class FileEntry
{
    public string Path { get; init; }
    public string Name => System.IO.Path.GetFileName(Path);
    public string Folder => System.IO.Path.GetDirectoryName(Path);
    public long Size { get; init; }
    public DateTime Modified { get; init; }
    public string SizeText => Fmt.Bytes(Size);
    public string ModifiedText => Modified.ToString("dd.MM.yyyy");
}

public static class ToolsService
{
    // ---------------- sistem de operare ----------------
    public static Task<List<InfoItem>> OsInfoAsync() => Task.Run(() =>
    {
        var list = new List<InfoItem>();
        void Add(string k, object v) { string s = v?.ToString()?.Trim(); if (!string.IsNullOrEmpty(s)) list.Add(new InfoItem { Key = Loc.T(k), Value = s }); }
        try
        {
            using var s = new ManagementObjectSearcher("SELECT Caption, Version, BuildNumber, OSArchitecture, InstallDate, RegisteredUser FROM Win32_OperatingSystem");
            foreach (var o in s.Get())
            {
                Add("os.edition", o["Caption"]?.ToString()?.Replace("Microsoft ", ""));
                using var k = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion");
                Add("os.version", k?.GetValue("DisplayVersion"));
                Add("os.build", $"{o["BuildNumber"]}.{k?.GetValue("UBR")}");
                Add("os.arch", o["OSArchitecture"]);
                if (o["InstallDate"] is string d) Add("os.installed", ManagementDateTimeConverter.ToDateTime(d).ToString("dd.MM.yyyy"));
                Add("os.user", o["RegisteredUser"]);
            }
        }
        catch { }
        Add("os.activation", ActivationStatus());
        Add("os.lastupdate", LastUpdateDate()?.ToString("dd.MM.yyyy"));
        return list;
    });

    public static string ActivationStatus()
    {
        try
        {
            using var s = new ManagementObjectSearcher("SELECT LicenseStatus FROM SoftwareLicensingProduct WHERE ApplicationID='55c92734-d682-4d71-983e-d6ec3f16059f' AND PartialProductKey IS NOT NULL");
            foreach (var o in s.Get())
                return Convert.ToInt32(o["LicenseStatus"]) == 1 ? Loc.T("os.activated") : Loc.T("os.notactivated");
        }
        catch { }
        return null;
    }

    public static DateTime? LastUpdateDate()
    {
        try
        {
            using var s = new ManagementObjectSearcher("SELECT InstalledOn FROM Win32_QuickFixEngineering");
            DateTime? max = null;
            foreach (var o in s.Get())
            {
                string v = o["InstalledOn"]?.ToString();
                if (DateTime.TryParse(v, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out var d) && (max == null || d > max)) max = d;
            }
            return max;
        }
        catch { return null; }
    }

    /// <summary>Cheia de produs: întâi cea din BIOS (OEM), apoi cea decodată din registry.</summary>
    public static string ProductKey()
    {
        try
        {
            using var s = new ManagementObjectSearcher("SELECT OA3xOriginalProductKey FROM SoftwareLicensingService");
            foreach (var o in s.Get()) { string k = o["OA3xOriginalProductKey"]?.ToString(); if (!string.IsNullOrWhiteSpace(k)) return k; }
        }
        catch { }
        try
        {
            using var hk = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64);
            using var k = hk.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion");
            if (k?.GetValue("DigitalProductId") is byte[] id && id.Length >= 67) return DecodeKey((byte[])id.Clone());
        }
        catch { }
        return null;
    }

    private static string DecodeKey(byte[] id)
    {
        const string digits = "BCDFGHJKMPQRTVWXY2346789";
        const int start = 52;
        int isWin8 = (id[66] / 6) & 1;
        id[66] = (byte)((id[66] & 0xF7) | ((isWin8 & 2) * 4));
        var chars = new char[25];
        int last = 0;
        for (int i = 24; i >= 0; i--)
        {
            int cur = 0;
            for (int j = 14; j >= 0; j--)
            {
                cur = cur * 256 + id[j + start];
                id[j + start] = (byte)(cur / 24);
                cur %= 24;
                last = cur;
            }
            chars[i] = digits[cur];
        }
        string key = new(chars);
        key = key.Substring(1, last) + "N" + key.Substring(last + 1);
        for (int i = 5; i < key.Length; i += 6) key = key.Insert(i, "-");
        return key;
    }

    // ---------------- fișiere mari ----------------
    public static Task<List<FileEntry>> LargeFilesAsync(string root, long minBytes, IProgress<string> progress, CancellationToken ct) => Task.Run(() =>
    {
        var found = new List<FileEntry>();
        var opts = new System.IO.EnumerationOptions { IgnoreInaccessible = true, RecurseSubdirectories = false, AttributesToSkip = FileAttributes.ReparsePoint | FileAttributes.System };
        var stack = new Stack<string>(); stack.Push(root);
        int dirs = 0;
        while (stack.Count > 0 && !ct.IsCancellationRequested)
        {
            string d = stack.Pop();
            if (++dirs % 200 == 0) progress?.Report(d);
            try
            {
                foreach (var sub in Directory.EnumerateDirectories(d, "*", opts))
                {
                    string n = Path.GetFileName(sub);
                    if (n.Equals("Windows", StringComparison.OrdinalIgnoreCase) && d.Length <= 3) continue;
                    stack.Push(sub);
                }
                foreach (var f in new DirectoryInfo(d).EnumerateFiles("*", opts))
                    if (f.Length >= minBytes) found.Add(new FileEntry { Path = f.FullName, Size = f.Length, Modified = f.LastWriteTime });
            }
            catch { }
        }
        return found.OrderByDescending(f => f.Size).Take(80).ToList();
    }, ct);

    // ștergere în Coșul de gunoi
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct SHFILEOPSTRUCT
    {
        public IntPtr hwnd; public uint wFunc; public string pFrom; public string pTo; public ushort fFlags;
        public bool fAnyOperationsAborted; public IntPtr hNameMappings; public string lpszProgressTitle;
    }
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] private static extern int SHFileOperation(ref SHFILEOPSTRUCT op);

    public static bool Recycle(string path)
    {
        var op = new SHFILEOPSTRUCT { wFunc = 3, pFrom = path + "\0\0", fFlags = 0x0040 | 0x0010 | 0x0004 | 0x0400 }; // ALLOWUNDO|NOCONFIRMATION|SILENT|NOERRORUI
        return SHFileOperation(ref op) == 0 && !File.Exists(path);
    }

    public static void ShowInExplorer(string path)
    {
        try { Process.Start(new ProcessStartInfo("explorer.exe", $"/select,\"{path}\"") { UseShellExecute = true }); } catch { }
    }

    // ---------------- ștergere definitivă ----------------
    public static Task<int> ShredAsync(IEnumerable<string> paths) => Task.Run(() =>
    {
        int n = 0;
        foreach (var p in paths)
        {
            try
            {
                var fi = new FileInfo(p);
                if (!fi.Exists) continue;
                fi.Attributes = FileAttributes.Normal;
                using (var fs = new FileStream(p, FileMode.Open, FileAccess.Write, FileShare.None))
                {
                    var buf = new byte[1 << 20]; long left = fs.Length;
                    while (left > 0) { RandomNumberGenerator.Fill(buf); int c = (int)Math.Min(buf.Length, left); fs.Write(buf, 0, c); left -= c; }
                    fs.Flush(true);
                }
                string renamed = Path.Combine(fi.DirectoryName!, Guid.NewGuid().ToString("N"));
                File.Move(p, renamed);
                File.Delete(renamed);
                n++;
            }
            catch { }
        }
        return n;
    });

    // ---------------- urme de activitate ----------------
    public static Task<int> ClearTracesAsync() => Task.Run(() =>
    {
        int n = 0;
        string recent = Environment.GetFolderPath(Environment.SpecialFolder.Recent);
        foreach (var dir in new[] { recent, Path.Combine(recent, "AutomaticDestinations"), Path.Combine(recent, "CustomDestinations") })
        {
            try { foreach (var f in Directory.GetFiles(dir)) { try { File.Delete(f); n++; } catch { } } } catch { }
        }
        foreach (var key in new[] { @"Software\Microsoft\Windows\CurrentVersion\Explorer\RunMRU", @"Software\Microsoft\Windows\CurrentVersion\Explorer\TypedPaths", @"Software\Microsoft\Windows\CurrentVersion\Explorer\WordWheelQuery" })
        {
            try
            {
                using var k = Registry.CurrentUser.OpenSubKey(key, true);
                if (k == null) continue;
                foreach (var v in k.GetValueNames()) { k.DeleteValue(v, false); n++; }
            }
            catch { }
        }
        try { System.Windows.Application.Current.Dispatcher.Invoke(() => System.Windows.Clipboard.Clear()); } catch { }
        return n;
    });
}
