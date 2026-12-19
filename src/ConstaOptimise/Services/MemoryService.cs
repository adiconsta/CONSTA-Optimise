using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

/// <summary>Cum e împărțită toată memoria RAM în acest moment (în bytes).</summary>
public sealed class MemBreakdown
{
    public long Installed, Total, InUse, Available;
    public long Apps, Services, Compressed, Kernel, Modified, Other, Standby, Free, Reserved;
    public long CommitUsed, CommitLimit;
}

/// <summary>O aplicație (toate procesele cu același nume, ex. cele 30 de chrome.exe).</summary>
public sealed class MemApp
{
    public string Key;          // numele procesului, fără .exe, cu litere mici
    public string Exe;          // numele afișabil al procesului (chrome)
    public string Title;        // „Google Chrome” (din descrierea fișierului)
    public string Path;
    public int Count;
    public long Private;        // memoria privată în RAM (ca în Task Manager)
    public long Vram;           // memoria video dedicată
    public bool System;         // proces Windows / serviciu: nu-l închidem
    public List<int> Pids = new();
}

/// <summary>
/// Citește memoria RAM și memoria video direct din Windows, fără să deschidă procesele:
/// lista proceselor dintr-un singur apel NtQuerySystemInformation (memoria privată a fiecăruia),
/// listele de memorie (cache / liberă / modificată), pool-urile kernel-ului și contoarele PDH „GPU Process Memory”.
/// </summary>
public static class MemoryService
{
    // ---------------- Win32 ----------------
    [StructLayout(LayoutKind.Sequential)]
    private struct PERFORMANCE_INFORMATION
    {
        public int cb;
        public IntPtr CommitTotal, CommitLimit, CommitPeak, PhysicalTotal, PhysicalAvailable, SystemCache, KernelTotal, KernelPaged, KernelNonpaged, PageSize;
        public int HandleCount, ProcessCount, ThreadCount;
    }
    [DllImport("psapi.dll", SetLastError = true)] private static extern bool GetPerformanceInfo(out PERFORMANCE_INFORMATION pi, int size);
    [DllImport("kernel32.dll")] private static extern bool GetPhysicallyInstalledSystemMemory(out long kb);

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct SHFILEINFO { public IntPtr hIcon; public int iIcon; public uint dwAttributes; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string szDisplayName; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 80)] public string szTypeName; }
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr SHGetFileInfo(string path, uint attr, ref SHFILEINFO fi, uint size, uint flags);
    [DllImport("user32.dll")] private static extern bool DestroyIcon(IntPtr h);

    [DllImport("pdh.dll", CharSet = CharSet.Unicode)] private static extern uint PdhOpenQuery(string src, IntPtr user, out IntPtr query);
    [DllImport("pdh.dll", CharSet = CharSet.Unicode)] private static extern uint PdhAddEnglishCounter(IntPtr query, string path, IntPtr user, out IntPtr counter);
    [DllImport("pdh.dll")] private static extern uint PdhCollectQueryData(IntPtr query);
    [DllImport("pdh.dll", CharSet = CharSet.Unicode)] private static extern uint PdhGetFormattedCounterArray(IntPtr counter, uint format, ref int size, out int count, IntPtr buffer);

    // ---------------- defalcarea memoriei ----------------
    public static MemBreakdown Breakdown(IReadOnlyCollection<RawProc> procs)
    {
        var b = new MemBreakdown();
        var ms = new Native.MEMORYSTATUSEX();
        if (Native.GlobalMemoryStatusEx(ms)) { b.Total = (long)ms.ullTotalPhys; b.Available = (long)ms.ullAvailPhys; }
        b.InUse = Math.Max(0, b.Total - b.Available);
        b.Installed = GetPhysicallyInstalledSystemMemory(out long kb) ? kb * 1024 : b.Total;
        // memoria „rezervată de hardware” (placa video integrată, BIOS): instalată, dar invizibilă pentru Windows
        b.Reserved = Math.Max(0, b.Installed - b.Total);

        long page = Environment.SystemPageSize;
        if (GetPerformanceInfo(out var pi, Marshal.SizeOf<PERFORMANCE_INFORMATION>()))
        {
            long ps = (long)pi.PageSize; if (ps <= 0) ps = page;
            b.Kernel = (long)pi.KernelNonpaged * ps;
            b.CommitUsed = (long)pi.CommitTotal * ps;
            b.CommitLimit = (long)pi.CommitLimit * ps;
        }

        IntPtr buf = Marshal.AllocHGlobal(256);
        try
        {
            if (Native.NtQuerySystemInformation(Native.SystemMemoryListInformation, buf, 176, out _) == 0)
            {
                long R(int i) => Marshal.ReadInt64(buf, i * 8);
                b.Free = (R(0) + R(1)) * page;
                b.Modified = (R(2) + R(3)) * page;
                long sb = 0; for (int i = 5; i < 13; i++) sb += R(i);
                b.Standby = sb * page;
            }
            else { b.Free = b.Available; }
        }
        finally { Marshal.FreeHGlobal(buf); }

        foreach (var p in procs)
        {
            if (p.Name.Equals("Memory Compression", StringComparison.OrdinalIgnoreCase)) { b.Compressed += p.WorkingSet; continue; }
            if (p.Pid <= 4 || p.Name is "Idle" or "System" or "Registry" or "Secure System") continue;
            if (p.Session == 0) b.Services += p.Private; else b.Apps += p.Private;
        }
        // restul memoriei „în uz”: memorie partajată (DLL-uri), fișiere mapate, pool-ul paginat, driverele
        b.Other = Math.Max(0, b.InUse - b.Apps - b.Services - b.Compressed - b.Kernel - b.Modified);
        return b;
    }

    // ---------------- procesele (un singur apel, fără să deschidem procesele) ----------------
    public readonly record struct RawProc(int Pid, string Name, int Session, long Private, long WorkingSet);

    private static IntPtr _buf; private static int _bufLen;
    private static readonly object _lock = new();

    public static List<RawProc> Processes()
    {
        var list = new List<RawProc>(400);
        lock (_lock)
        {
            if (_buf == IntPtr.Zero) { _bufLen = 1 << 20; _buf = Marshal.AllocHGlobal(_bufLen); }
            for (int tries = 0; tries < 4; tries++)
            {
                int st = Native.NtQuerySystemInformation(5, _buf, _bufLen, out int need);
                if (st == unchecked((int)0xC0000004))
                {
                    Marshal.FreeHGlobal(_buf);
                    _bufLen = Math.Max(_bufLen * 2, need + (1 << 16));
                    _buf = Marshal.AllocHGlobal(_bufLen);
                    continue;
                }
                if (st != 0) return list;
                long off = 0;
                while (true)
                {
                    IntPtr e = _buf + (int)off;
                    uint next = (uint)Marshal.ReadInt32(e, 0);
                    // SYSTEM_PROCESS_INFORMATION (x64): WorkingSetPrivateSize @8, ImageName @56/64, UniqueProcessId @80, SessionId @100, WorkingSetSize @144
                    long priv = Marshal.ReadInt64(e, 8);
                    int len = (ushort)Marshal.ReadInt16(e, 56);
                    IntPtr nameBuf = Marshal.ReadIntPtr(e, 64);
                    int pid = (int)Marshal.ReadIntPtr(e, 80).ToInt64();
                    int session = Marshal.ReadInt32(e, 100);
                    long ws = Marshal.ReadIntPtr(e, 144).ToInt64();
                    string name = len > 0 && nameBuf != IntPtr.Zero ? Marshal.PtrToStringUni(nameBuf, len / 2) : (pid == 0 ? "Idle" : "");
                    if (name.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) name = name[..^4];
                    list.Add(new RawProc(pid, name, session, priv, ws));
                    if (next == 0) break;
                    off += next;
                }
                break;
            }
        }
        return list;
    }

    /// <summary>Procesele grupate pe aplicație, cu memoria video adăugată. Sortate după memorie.</summary>
    public static List<MemApp> Apps(IReadOnlyCollection<RawProc> procs, Dictionary<int, long> vram)
    {
        var map = new Dictionary<string, MemApp>(StringComparer.OrdinalIgnoreCase);
        int self = Environment.ProcessId;
        foreach (var p in procs)
        {
            if (p.Pid <= 4 || string.IsNullOrEmpty(p.Name) || p.Name is "Memory Compression" or "Registry" or "Secure System" or "Idle" or "System") continue;
            if (!map.TryGetValue(p.Name, out var a))
                map[p.Name] = a = new MemApp { Key = p.Name.ToLowerInvariant(), Exe = p.Name };
            a.Count++;
            a.Private += p.Private;
            a.Pids.Add(p.Pid);
            if (vram != null && vram.TryGetValue(p.Pid, out var v)) a.Vram += v;
            // proces al sistemului: rulează în sesiunea 0 (servicii) sau e pe lista proceselor Windows de neatins
            if (p.Session == 0 || BoostService.Protected.Contains(p.Name) || p.Pid == self) a.System = true;
        }
        return map.Values.OrderByDescending(a => a.Private).ToList();
    }

    // ---------------- nume și iconițe (din fișierul .exe, ținute minte) ----------------
    private static readonly Dictionary<string, (string path, string title, ImageSource icon)> _meta = new(StringComparer.OrdinalIgnoreCase);

    private static readonly Dictionary<string, (string ro, string en)> Known = new(StringComparer.OrdinalIgnoreCase)
    {
        ["svchost"] = ("Servicii Windows (svchost)", "Windows services (svchost)"),
        ["dwm"] = ("Desktop Window Manager (afișarea ferestrelor)", "Desktop Window Manager"),
        ["explorer"] = ("Explorer (desktop și foldere)", "Explorer (desktop and folders)"),
        ["MsMpEng"] = ("Microsoft Defender (antivirus)", "Microsoft Defender (antivirus)"),
        ["SearchHost"] = ("Căutarea Windows", "Windows Search"),
        ["SearchIndexer"] = ("Indexarea căutării Windows", "Windows Search indexer"),
        ["msedgewebview2"] = ("WebView2 (ferestre web din aplicații)", "WebView2 (web views inside apps)"),
        ["FiveM_GTAProcess"] = ("FiveM (jocul)", "FiveM (game)"),
        ["FiveM_b2944_GTAProcess"] = ("FiveM (jocul)", "FiveM (game)"),
        ["GTA5"] = ("GTA V", "GTA V"),
        ["GTA5_Enhanced"] = ("GTA V Enhanced", "GTA V Enhanced"),
    };

    /// <summary>Completează titlul, calea și iconița (o singură dată pe aplicație). Se apelează pe firul UI pentru iconițe.</summary>
    public static void Describe(MemApp a)
    {
        if (_meta.TryGetValue(a.Key, out var m)) { a.Path = m.path; a.Title = m.title; return; }
        string path = null;
        foreach (var pid in a.Pids.Take(3)) { try { path = GameLibraryService.PathOf(pid); } catch { } if (path != null) break; }
        string title = null;
        if (Known.TryGetValue(a.Exe, out var k)) title = Loc.I.IsEnglish ? k.en : k.ro;
        else if (a.Exe.StartsWith("FiveM", StringComparison.OrdinalIgnoreCase) && a.Exe.Contains("GTAProcess", StringComparison.OrdinalIgnoreCase)) title = Loc.I.IsEnglish ? "FiveM (game)" : "FiveM (jocul)";
        else if (path != null)
        {
            try
            {
                var fv = FileVersionInfo.GetVersionInfo(path);
                title = !string.IsNullOrWhiteSpace(fv.FileDescription) && fv.FileDescription.Length <= 60 ? fv.FileDescription.Trim()
                      : !string.IsNullOrWhiteSpace(fv.ProductName) ? fv.ProductName.Trim() : null;
            }
            catch { }
        }
        title ??= a.Exe;
        _meta[a.Key] = (path, title, null);
        a.Path = path; a.Title = title;
    }

    public static ImageSource IconOf(MemApp a)
    {
        if (_meta.TryGetValue(a.Key, out var m) && m.icon != null) return m.icon;
        if (string.IsNullOrEmpty(a.Path)) return null;
        ImageSource img = null;
        try
        {
            var fi = new SHFILEINFO();
            // SHGFI_ICON | SHGFI_LARGEICON
            if (SHGetFileInfo(a.Path, 0, ref fi, (uint)Marshal.SizeOf<SHFILEINFO>(), 0x100) != IntPtr.Zero && fi.hIcon != IntPtr.Zero)
            {
                try
                {
                    var bs = Imaging.CreateBitmapSourceFromHIcon(fi.hIcon, System.Windows.Int32Rect.Empty, BitmapSizeOptions.FromEmptyOptions());
                    bs.Freeze(); img = bs;
                }
                finally { DestroyIcon(fi.hIcon); }
            }
        }
        catch { }
        if (_meta.TryGetValue(a.Key, out m)) _meta[a.Key] = (m.path, m.title, img);
        return img;
    }

    // ---------------- memoria video pe proces (contoarele „GPU Process Memory” din Windows) ----------------
    private static IntPtr _q, _cProc, _cAdapter;
    private static bool _pdhFailed;

    /// <summary>Memoria video dedicată folosită de fiecare proces (pid → bytes) și totalul folosit pe plăci.</summary>
    public static (Dictionary<int, long> perPid, long used) Vram()
    {
        var d = new Dictionary<int, long>();
        long used = 0;
        if (_pdhFailed) return (d, 0);
        try
        {
            if (_q == IntPtr.Zero)
            {
                if (PdhOpenQuery(null, IntPtr.Zero, out _q) != 0
                    || PdhAddEnglishCounter(_q, @"\GPU Process Memory(*)\Dedicated Usage", IntPtr.Zero, out _cProc) != 0)
                { _pdhFailed = true; return (d, 0); }
                PdhAddEnglishCounter(_q, @"\GPU Adapter Memory(*)\Dedicated Usage", IntPtr.Zero, out _cAdapter);
            }
            if (PdhCollectQueryData(_q) != 0) return (d, 0);
            foreach (var (name, v) in Read(_cProc))
            {
                // instanțe de forma „pid_1234_luid_0x00000000_0x0000D1B6_phys_0”
                var parts = name.Split('_');
                if (parts.Length > 1 && parts[0] == "pid" && int.TryParse(parts[1], out int pid) && v > 0)
                    d[pid] = d.GetValueOrDefault(pid) + v;
            }
            if (_cAdapter != IntPtr.Zero) used = Read(_cAdapter).Max(x => (long?)x.v) ?? 0; // placa cea mai folosită (de obicei cea dedicată)
        }
        catch { _pdhFailed = true; }
        return (d, used);
    }

    private static List<(string name, long v)> Read(IntPtr counter)
    {
        var res = new List<(string, long)>();
        int size = 0;
        uint st = PdhGetFormattedCounterArray(counter, 0x400 /* PDH_FMT_LARGE */, ref size, out int count, IntPtr.Zero);
        if (st != 0x800007D2 /* PDH_MORE_DATA */ || size <= 0) return res;
        IntPtr buf = Marshal.AllocHGlobal(size);
        try
        {
            if (PdhGetFormattedCounterArray(counter, 0x400, ref size, out count, buf) != 0) return res;
            // PDH_FMT_COUNTERVALUE_ITEM (x64): szName @0, CStatus @8, valoarea (long) @16; 24 bytes
            for (int i = 0; i < count; i++)
            {
                IntPtr it = buf + i * 24;
                string n = Marshal.PtrToStringUni(Marshal.ReadIntPtr(it, 0)) ?? "";
                uint cs = (uint)Marshal.ReadInt32(it, 8);
                if (cs > 1) continue; // PDH_CSTATUS_VALID_DATA (0) / NEW_DATA (1)
                res.Add((n, Marshal.ReadInt64(it, 16)));
            }
        }
        finally { Marshal.FreeHGlobal(buf); }
        return res;
    }

    // ---------------- închiderea unei aplicații ----------------
    /// <summary>Închide toate procesele aplicației (nu și pe cele ale sistemului). Întoarce câte s-au închis.</summary>
    public static int Close(MemApp a)
    {
        if (a.System) return 0;
        int n = 0;
        foreach (var pid in a.Pids)
        {
            try { using var p = Process.GetProcessById(pid); if (p.SessionId == 0) continue; p.Kill(true); n++; } catch { }
        }
        return n;
    }
}
