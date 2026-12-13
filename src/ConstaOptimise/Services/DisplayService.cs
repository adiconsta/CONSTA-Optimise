using System.Runtime.InteropServices;
using ConstaOptimise.Core;
using Microsoft.Win32;

namespace ConstaOptimise.Services;

/// <summary>Un monitor conectat: numele lui real, conexiunea, frecvența curentă / maximă și ce declară monitorul în EDID.</summary>
public sealed class MonitorInfo
{
    public string Name { get; init; }          // ex. „VG27AQ” (din monitor), altfel „Monitor 2”
    public string GdiName { get; init; }       // \\.\DISPLAY1
    public string Adapter { get; init; }       // placa video la care e conectat
    public string Connection { get; init; }    // HDMI, DisplayPort, DVI, VGA, intern
    public bool Primary { get; init; }
    public bool Internal { get; init; }
    public int Width { get; init; }
    public int Height { get; init; }
    public int CurrentHz { get; init; }
    /// <summary>Cea mai mare frecvență pe care Windows o oferă la rezoluția curentă (pe conexiunea de acum).</summary>
    public int MaxHz { get; init; }
    /// <summary>Cea mai mare frecvență oferită la orice rezoluție.</summary>
    public int MaxHzAny { get; init; }
    public int MaxHzAnyWidth { get; init; }
    public int MaxHzAnyHeight { get; init; }
    /// <summary>Frecvența maximă declarată de monitor în EDID (0 = necunoscută). Nu depinde de cablu.</summary>
    public int EdidMaxHz { get; init; }
    public string Label => $"{Name}{(string.IsNullOrEmpty(Connection) ? "" : " · " + Connection)}";
}

/// <summary>
/// Citește TOATE monitoarele, nu doar pe cel principal. Frecvențele vin din modurile pe care Windows le oferă pentru fiecare ecran
/// (nu din WMI Win32_VideoController.MaxRefreshRate, care e per placă video și de multe ori greșit, ex. „75 Hz” la un monitor de 240 Hz).
/// </summary>
public static class DisplayService
{
    public static List<MonitorInfo> Monitors()
    {
        var names = Targets(); // GDI name → (nume, conexiune, intern, EDID max)
        var list = new List<MonitorInfo>();
        var dd = new Native.DISPLAY_DEVICE { cb = Marshal.SizeOf<Native.DISPLAY_DEVICE>() };
        int n = 0;
        for (uint i = 0; Native.EnumDisplayDevices(null, i, ref dd, 0); i++, dd.cb = Marshal.SizeOf<Native.DISPLAY_DEVICE>())
        {
            if ((dd.StateFlags & Native.DISPLAY_DEVICE_ATTACHED_TO_DESKTOP) == 0) continue;
            n++;
            string gdi = dd.DeviceName;
            var cur = new Native.DEVMODE { dmSize = (short)Marshal.SizeOf<Native.DEVMODE>() };
            if (!Native.EnumDisplaySettings(gdi, Native.ENUM_CURRENT_SETTINGS, ref cur)) continue;
            int max = cur.dmDisplayFrequency, maxAny = cur.dmDisplayFrequency, aw = cur.dmPelsWidth, ah = cur.dmPelsHeight;
            var m = new Native.DEVMODE { dmSize = cur.dmSize };
            for (int k = 0; Native.EnumDisplaySettings(gdi, k, ref m); k++)
            {
                if (m.dmDisplayFrequency > 600) continue;
                if (m.dmPelsWidth == cur.dmPelsWidth && m.dmPelsHeight == cur.dmPelsHeight && m.dmDisplayFrequency > max) max = m.dmDisplayFrequency;
                if (m.dmDisplayFrequency > maxAny) { maxAny = m.dmDisplayFrequency; aw = m.dmPelsWidth; ah = m.dmPelsHeight; }
            }
            names.TryGetValue(gdi, out var t);
            list.Add(new MonitorInfo
            {
                Name = string.IsNullOrWhiteSpace(t.name) ? Loc.F("mon.n", n) : t.name,
                GdiName = gdi, Adapter = dd.DeviceString, Connection = t.conn, Internal = t.intern,
                Primary = (dd.StateFlags & Native.DISPLAY_DEVICE_PRIMARY_DEVICE) != 0,
                Width = cur.dmPelsWidth, Height = cur.dmPelsHeight, CurrentHz = cur.dmDisplayFrequency, MaxHz = max,
                MaxHzAny = maxAny, MaxHzAnyWidth = aw, MaxHzAnyHeight = ah, EdidMaxHz = t.edid,
            });
        }
        return list.OrderByDescending(x => x.Primary).ToList();
    }

    // ---------------- numele monitoarelor, conexiunea și EDID (Display Configuration API) ----------------
    private static Dictionary<string, (string name, string conn, bool intern, int edid)> Targets()
    {
        var res = new Dictionary<string, (string, string, bool, int)>(StringComparer.OrdinalIgnoreCase);
        IntPtr paths = IntPtr.Zero, modes = IntPtr.Zero;
        try
        {
            if (Native.GetDisplayConfigBufferSizes(Native.QDC_ONLY_ACTIVE_PATHS, out uint np, out uint nm) != 0 || np == 0) return res;
            paths = Marshal.AllocHGlobal((int)np * 72);
            modes = Marshal.AllocHGlobal((int)Math.Max(1, nm) * 64);
            if (Native.QueryDisplayConfig(Native.QDC_ONLY_ACTIVE_PATHS, ref np, paths, ref nm, modes, IntPtr.Zero) != 0) return res;
            for (int i = 0; i < np; i++)
            {
                IntPtr p = paths + i * 72;
                uint srcLow = (uint)Marshal.ReadInt32(p, 0), srcId = (uint)Marshal.ReadInt32(p, 8);
                int srcHigh = Marshal.ReadInt32(p, 4);
                uint tgtLow = (uint)Marshal.ReadInt32(p, 20), tgtId = (uint)Marshal.ReadInt32(p, 28), tech = (uint)Marshal.ReadInt32(p, 36);
                int tgtHigh = Marshal.ReadInt32(p, 24);

                string gdi = SourceName(srcLow, srcHigh, srcId);
                if (string.IsNullOrEmpty(gdi)) continue;
                var (friendly, devPath) = TargetName(tgtLow, tgtHigh, tgtId);
                bool intern = tech == 0x80000000 || tech == 11 || tech == 13 || tech == 9; // intern, DP / UDI integrat, LVDS
                res[gdi] = (friendly, Tech(tech), intern, EdidMaxHz(devPath));
            }
        }
        catch { }
        finally { if (paths != IntPtr.Zero) Marshal.FreeHGlobal(paths); if (modes != IntPtr.Zero) Marshal.FreeHGlobal(modes); }
        return res;
    }

    private static string Tech(uint t) => t switch
    {
        0 => "VGA", 4 => "DVI", 5 => "HDMI", 10 => "DisplayPort", 15 => "USB-C",
        0x80000000 or 11 or 13 or 9 => Loc.T("mon.internal"),
        _ => "",
    };

    private static string SourceName(uint low, int high, uint id)
    {
        IntPtr b = Marshal.AllocHGlobal(84);
        try
        {
            for (int i = 0; i < 84; i += 4) Marshal.WriteInt32(b, i, 0);
            Marshal.WriteInt32(b, 0, 1); Marshal.WriteInt32(b, 4, 84);           // DISPLAYCONFIG_DEVICE_INFO_GET_SOURCE_NAME
            Marshal.WriteInt32(b, 8, (int)low); Marshal.WriteInt32(b, 12, high); Marshal.WriteInt32(b, 16, (int)id);
            return Native.DisplayConfigGetDeviceInfo(b) == 0 ? Marshal.PtrToStringUni(b + 20) : null;
        }
        finally { Marshal.FreeHGlobal(b); }
    }

    private static (string friendly, string path) TargetName(uint low, int high, uint id)
    {
        IntPtr b = Marshal.AllocHGlobal(420);
        try
        {
            for (int i = 0; i < 420; i += 4) Marshal.WriteInt32(b, i, 0);
            Marshal.WriteInt32(b, 0, 2); Marshal.WriteInt32(b, 4, 420);          // DISPLAYCONFIG_DEVICE_INFO_GET_TARGET_NAME
            Marshal.WriteInt32(b, 8, (int)low); Marshal.WriteInt32(b, 12, high); Marshal.WriteInt32(b, 16, (int)id);
            if (Native.DisplayConfigGetDeviceInfo(b) != 0) return (null, null);
            return (Marshal.PtrToStringUni(b + 36)?.Trim(), Marshal.PtrToStringUni(b + 164));
        }
        finally { Marshal.FreeHGlobal(b); }
    }

    /// <summary>
    /// Frecvența maximă declarată de monitor (descriptorul „Range Limits” din EDID), citită din registrul Windows.
    /// Calea vine din monitorDevicePath: \\?\DISPLAY#GSM5B7F#5&amp;…&amp;UID4352#{guid} → Enum\DISPLAY\GSM5B7F\5&amp;…\Device Parameters\EDID.
    /// </summary>
    private static int EdidMaxHz(string devPath)
    {
        try
        {
            if (string.IsNullOrEmpty(devPath)) return 0;
            var parts = devPath.Replace(@"\\?\", "").Split('#');
            if (parts.Length < 3) return 0;
            using var k = Registry.LocalMachine.OpenSubKey($@"SYSTEM\CurrentControlSet\Enum\{parts[0]}\{parts[1]}\{parts[2]}\Device Parameters");
            if (k?.GetValue("EDID") is not byte[] e || e.Length < 128) return 0;
            int best = 0;
            for (int d = 54; d <= 108; d += 18)
            {
                if (e[d] != 0 || e[d + 1] != 0 || e[d + 2] != 0 || e[d + 3] != 0xFD) continue;
                int maxV = e[d + 6] + ((e[d + 4] & 0x02) != 0 ? 255 : 0);
                best = Math.Max(best, maxV);
            }
            return best is > 23 and < 1000 ? best : 0;
        }
        catch { return 0; }
    }

    // ---------------- schimbarea frecvenței ----------------
    /// <summary>Pune monitorul pe frecvența cerută, la rezoluția curentă. Întoarce modul de dinainte (pentru revenire) sau null dacă nu se poate.</summary>
    internal static Native.DEVMODE? SetRefresh(string gdi, int hz)
    {
        var cur = new Native.DEVMODE { dmSize = (short)Marshal.SizeOf<Native.DEVMODE>() };
        if (!Native.EnumDisplaySettings(gdi, Native.ENUM_CURRENT_SETTINGS, ref cur)) return null;
        var m = new Native.DEVMODE { dmSize = cur.dmSize };
        for (int k = 0; Native.EnumDisplaySettings(gdi, k, ref m); k++)
        {
            if (m.dmPelsWidth != cur.dmPelsWidth || m.dmPelsHeight != cur.dmPelsHeight || m.dmDisplayFrequency != hz || m.dmBitsPerPel != cur.dmBitsPerPel) continue;
            var want = m;
            want.dmFields = 0x40000 | 0x80000 | 0x100000 | 0x400000; // BITSPERPEL | PELSWIDTH | PELSHEIGHT | DISPLAYFREQUENCY
            if (Native.ChangeDisplaySettingsEx(gdi, ref want, IntPtr.Zero, Native.CDS_TEST, IntPtr.Zero) != Native.DISP_CHANGE_SUCCESSFUL) return null;
            if (Native.ChangeDisplaySettingsEx(gdi, ref want, IntPtr.Zero, Native.CDS_UPDATEREGISTRY, IntPtr.Zero) != Native.DISP_CHANGE_SUCCESSFUL) return null;
            return cur;
        }
        return null;
    }

    internal static void Restore(string gdi, Native.DEVMODE previous)
    {
        previous.dmFields = 0x40000 | 0x80000 | 0x100000 | 0x400000;
        Native.ChangeDisplaySettingsEx(gdi, ref previous, IntPtr.Zero, Native.CDS_UPDATEREGISTRY, IntPtr.Zero);
    }

    // ---------------- verificările (folosite de Întreținere și de Verificare PC) ----------------
    public sealed record Finding(string Id, string Level, string Title, string Detail, string FixLabel, Func<Task<bool>> Fix);

    public static List<Finding> Findings()
    {
        var res = new List<Finding>();
        var mons = Monitors();
        if (mons.Count == 0) return res;
        bool many = mons.Count > 1;

        foreach (var m in mons)
        {
            string name = many ? m.Label + (m.Primary ? " · " + Loc.T("mon.primary") : "") : m.Label;
            if (m.MaxHz - m.CurrentHz >= 5)
            {
                var mm = m;
                res.Add(new Finding("hz:" + m.GdiName, "bad", Loc.F("mon.hz.t", name, m.CurrentHz, m.MaxHz), Loc.F("mon.hz.d", m.CurrentHz, m.MaxHz),
                    Loc.F("mon.hz.fix", m.MaxHz), () => Task.FromResult(ApplyHz(mm, mm.MaxHz))));
            }
            else if (m.EdidMaxHz >= m.MaxHzAny + 20 && !m.Internal)
                res.Add(new Finding("cable:" + m.GdiName, "warn", Loc.F("mon.cable.t", name, m.EdidMaxHz, m.MaxHzAny),
                    Loc.F("mon.cable.d", m.EdidMaxHz, m.MaxHzAny, string.IsNullOrEmpty(m.Connection) ? "?" : m.Connection), null, null));
            else if (m.MaxHzAny >= m.MaxHz + 10 && !m.Internal)
                res.Add(new Finding("res:" + m.GdiName, "info", Loc.F("mon.res.t", name, m.MaxHzAny, m.MaxHzAnyWidth, m.MaxHzAnyHeight),
                    Loc.F("mon.res.d", m.Width, m.Height, m.MaxHz, m.MaxHzAnyWidth, m.MaxHzAnyHeight, m.MaxHzAny), null, null));
            else
                res.Add(new Finding("hz:" + m.GdiName, "ok", Loc.F("mon.ok", name, m.CurrentHz), null, null, null));
        }

        // mai multe monitoare: cel rapid nu e principal → jocurile pornesc de obicei pe cel lent
        if (many)
        {
            var primary = mons.FirstOrDefault(x => x.Primary) ?? mons[0];
            var fast = mons.OrderByDescending(x => x.MaxHzAny).First();
            if (fast != primary && fast.MaxHzAny >= primary.MaxHzAny + 10)
                res.Add(new Finding("primary", "warn", Loc.F("mon.primary.t", fast.Label, fast.MaxHzAny, primary.Label, primary.MaxHzAny),
                    Loc.F("mon.primary.d", fast.Label), Loc.T("mon.primary.fix"),
                    () => { try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("ms-settings:display") { UseShellExecute = true }); } catch { } return Task.FromResult(false); }));
            res.Add(new Finding("count", "ok", Loc.F("mon.count", mons.Count, string.Join(" · ", mons.Select(x => $"{x.Name} {x.CurrentHz} Hz"))), null, null, null));
        }
        return res;
    }

    /// <summary>Schimbă frecvența și cere confirmare: fără răspuns în 15 s, revine la ce era (ca în Windows). Rulează pe firul interfeței.</summary>
    public static bool ApplyHz(MonitorInfo m, int hz)
    {
        var prev = SetRefresh(m.GdiName, hz);
        if (prev == null)
        {
            Views.ConfirmDialog.Show(Loc.T("mon.fail.t"), Loc.F("mon.fail.d", m.Label, hz), Loc.T("common.ok"), showCancel: false);
            return false;
        }
        if (Views.ConfirmDialog.Show(Loc.T("mon.keep.t"), Loc.F("mon.keep.d", m.Label, hz), Loc.T("mon.keep.yes"), cancelText: Loc.T("mon.keep.no"), timeoutSeconds: 15))
            return true;
        Restore(m.GdiName, prev.Value);
        return false;
    }
}
