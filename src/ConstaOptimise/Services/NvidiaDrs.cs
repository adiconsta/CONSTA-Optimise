using System.Runtime.InteropServices;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

/// <summary>
/// Setări din driverul NVIDIA (profilul global, cel din „Manage 3D settings”), prin NVAPI-ul public al NVIDIA.
/// ID-urile funcțiilor sunt cele din nvapi_interface.h (SDK-ul NVAPI publicat de NVIDIA), iar ID-ul setării din NvApiDriverSettings.h.
/// Folosit pentru „Max Frame Rate”: plafon de FPS puțin sub frecvența monitorului, recomandat cu G-Sync.
/// </summary>
public static class NvidiaDrs
{
    public const uint FRL_FPS_ID = 0x10835002;   // „Max Frame Rate” (0 = oprit, 1..1023 FPS)

    private const int SettingSize = 12320;        // sizeof(NVDRS_SETTING_V1)
    private const uint SettingVer = SettingSize | (1u << 16);
    private const int OffId = 4 + 4096, OffType = OffId + 4, OffCurrent = 4 + 4096 + 4 * 5 + 4100;
    private const int NVAPI_OK = 0, NVAPI_SETTING_NOT_FOUND = -160;

    [DllImport("nvapi64.dll", EntryPoint = "nvapi_QueryInterface", CallingConvention = CallingConvention.Cdecl)]
    private static extern IntPtr QueryInterface(uint id);

    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] private delegate int NoArg();
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] private delegate int SessionOut(out IntPtr session);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] private delegate int SessionFn(IntPtr session);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] private delegate int BaseProfileFn(IntPtr session, out IntPtr profile);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] private delegate int GetSettingFn(IntPtr session, IntPtr profile, uint id, IntPtr setting);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] private delegate int SetSettingFn(IntPtr session, IntPtr profile, IntPtr setting);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] private delegate int DeleteSettingFn(IntPtr session, IntPtr profile, uint id);

    private static T Fn<T>(uint id) where T : Delegate
    {
        var p = QueryInterface(id);
        if (p == IntPtr.Zero) throw new InvalidOperationException("NVAPI 0x" + id.ToString("X8"));
        return Marshal.GetDelegateForFunctionPointer<T>(p);
    }

    public static bool Available => SystemProfile.Gpus().Any(g => g.Nvidia) && NativeLibrary.TryLoad("nvapi64.dll", out _);

    /// <summary>Deschide o sesiune pe profilul global, rulează acțiunea și (opțional) salvează.</summary>
    private static T WithBase<T>(Func<IntPtr, IntPtr, T> work, bool save)
    {
        if (Fn<NoArg>(0x0150E828)() != NVAPI_OK) throw new InvalidOperationException("NvAPI_Initialize");
        if (Fn<SessionOut>(0x0694D52E)(out var session) != NVAPI_OK) throw new InvalidOperationException("NvAPI_DRS_CreateSession");
        try
        {
            if (Fn<SessionFn>(0x375DBD6B)(session) != NVAPI_OK) throw new InvalidOperationException("NvAPI_DRS_LoadSettings");
            if (Fn<BaseProfileFn>(0xDA8466A0)(session, out var profile) != NVAPI_OK) throw new InvalidOperationException("NvAPI_DRS_GetBaseProfile");
            var r = work(session, profile);
            if (save && Fn<SessionFn>(0xFCBC7E14)(session) != NVAPI_OK) throw new InvalidOperationException("NvAPI_DRS_SaveSettings");
            return r;
        }
        finally { try { Fn<SessionFn>(0xDAD9CFF8)(session); } catch { } }
    }

    /// <summary>Valoarea DWORD a unei setări din profilul global (null = nesetată, adică implicitul driverului).</summary>
    public static uint? GetGlobal(uint id) => WithBase((s, p) =>
    {
        IntPtr buf = Marshal.AllocHGlobal(SettingSize);
        try
        {
            for (int i = 0; i < SettingSize; i += 4) Marshal.WriteInt32(buf, i, 0);
            Marshal.WriteInt32(buf, 0, unchecked((int)SettingVer));
            int st = Fn<GetSettingFn>(0x73BF8338)(s, p, id, buf);
            if (st == NVAPI_SETTING_NOT_FOUND) return (uint?)null;
            if (st != NVAPI_OK) throw new InvalidOperationException("NvAPI_DRS_GetSetting " + st);
            return (uint)Marshal.ReadInt32(buf, OffCurrent);
        }
        finally { Marshal.FreeHGlobal(buf); }
    }, false);

    /// <summary>Scrie o setare DWORD în profilul global; null = șterge setarea (revine la implicitul driverului).</summary>
    public static void SetGlobal(uint id, uint? value) => WithBase((s, p) =>
    {
        if (value == null)
        {
            int d = Fn<DeleteSettingFn>(0xE4A26362)(s, p, id);
            if (d != NVAPI_OK && d != NVAPI_SETTING_NOT_FOUND) throw new InvalidOperationException("NvAPI_DRS_DeleteProfileSetting " + d);
            return 0;
        }
        IntPtr buf = Marshal.AllocHGlobal(SettingSize);
        try
        {
            for (int i = 0; i < SettingSize; i += 4) Marshal.WriteInt32(buf, i, 0);
            Marshal.WriteInt32(buf, 0, unchecked((int)SettingVer));
            Marshal.WriteInt32(buf, OffId, unchecked((int)id));
            Marshal.WriteInt32(buf, OffType, 0); // NVDRS_DWORD_TYPE
            Marshal.WriteInt32(buf, OffCurrent, unchecked((int)value.Value));
            int st = Fn<SetSettingFn>(0x577DD202)(s, p, buf);
            if (st != NVAPI_OK) throw new InvalidOperationException("NvAPI_DRS_SetSetting " + st);
            return 0;
        }
        finally { Marshal.FreeHGlobal(buf); }
    }, true);

    // ---------------- plafonul de FPS pentru G-Sync ----------------
    /// <summary>Frecvența ecranului principal (Hz).</summary>
    public static int RefreshRate()
    {
        var m = new Native.DEVMODE { dmSize = (short)Marshal.SizeOf<Native.DEVMODE>() };
        return Native.EnumDisplaySettings(null, Native.ENUM_CURRENT_SETTINGS, ref m) && m.dmDisplayFrequency > 1 ? m.dmDisplayFrequency : 60;
    }

    /// <summary>Plafonul recomandat: formula pe care o folosește și NVIDIA Reflex (Hz − Hz²/3600): 144 Hz → 138, 165 → 157, 240 → 224.</summary>
    public static int CapFor(int hz) => (int)Math.Floor(hz - hz * hz / 3600.0);
}
