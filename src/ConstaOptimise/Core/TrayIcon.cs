using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;

namespace ConstaOptimise.Core;

/// <summary>
/// Iconița din bara de sistem (lângă ceas). Implementată direct cu Shell_NotifyIcon, fără Windows Forms.
/// Click stânga: deschide aplicația. Click dreapta: meniu Deschide / Închide.
/// </summary>
public sealed class TrayIcon : IDisposable
{
    private const int WM_APP_TRAY = 0x8000 + 77;
    private const int WM_LBUTTONUP = 0x0202, WM_LBUTTONDBLCLK = 0x0203, WM_RBUTTONUP = 0x0205;
    private const int NIM_ADD = 0, NIM_MODIFY = 1, NIM_DELETE = 2, NIM_SETVERSION = 4;
    private const int NIF_MESSAGE = 1, NIF_ICON = 2, NIF_TIP = 4, NIF_INFO = 0x10;
    private const int NIIF_INFO = 1, NIIF_LARGE_ICON = 0x20;

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct NOTIFYICONDATA
    {
        public int cbSize;
        public IntPtr hWnd;
        public int uID;
        public int uFlags;
        public int uCallbackMessage;
        public IntPtr hIcon;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string szTip;
        public int dwState;
        public int dwStateMask;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string szInfo;
        public int uVersion;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)] public string szInfoTitle;
        public int dwInfoFlags;
        public Guid guidItem;
        public IntPtr hBalloonIcon;
    }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] private static extern bool Shell_NotifyIcon(int msg, ref NOTIFYICONDATA data);
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] private static extern int ExtractIconEx(string file, int index, IntPtr[] large, IntPtr[] small, int count);
    [DllImport("user32.dll")] private static extern bool DestroyIcon(IntPtr h);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] private static extern uint RegisterWindowMessage(string name);

    private readonly HwndSource _source;
    private readonly IntPtr _icon;
    private readonly uint _taskbarCreated;
    private NOTIFYICONDATA _data;
    private ContextMenu _menu;

    public event Action Open;
    public event Action Exit;

    public TrayIcon(string tooltip)
    {
        _source = new HwndSource(new HwndSourceParameters("CONSTA-Optimise-Tray") { Width = 0, Height = 0, WindowStyle = 0 });
        _source.AddHook(WndProc);
        _taskbarCreated = RegisterWindowMessage("TaskbarCreated");

        var small = new IntPtr[1];
        ExtractIconEx(Environment.ProcessPath, 0, null, small, 1);
        _icon = small[0];

        _data = new NOTIFYICONDATA
        {
            cbSize = Marshal.SizeOf<NOTIFYICONDATA>(),
            hWnd = _source.Handle,
            uID = 1,
            uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP,
            uCallbackMessage = WM_APP_TRAY,
            hIcon = _icon,
            szTip = tooltip,
        };
        Add();
    }

    private void Add()
    {
        Shell_NotifyIcon(NIM_ADD, ref _data);
        _data.uVersion = 4;
        Shell_NotifyIcon(NIM_SETVERSION, ref _data);
    }

    /// <summary>Notificare Windows (balon) lângă ceas.</summary>
    public void ShowBalloon(string title, string text)
    {
        var d = _data;
        d.uFlags = NIF_INFO;
        d.szInfoTitle = title;
        d.szInfo = text;
        d.dwInfoFlags = NIIF_INFO | NIIF_LARGE_ICON;
        Shell_NotifyIcon(NIM_MODIFY, ref d);
    }

    private IntPtr WndProc(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled)
    {
        if (msg == WM_APP_TRAY)
        {
            int ev = (int)(lParam.ToInt64() & 0xFFFF);
            if (ev == WM_LBUTTONUP || ev == WM_LBUTTONDBLCLK) Open?.Invoke();
            else if (ev == WM_RBUTTONUP) ShowMenu();
            handled = true;
        }
        else if (_taskbarCreated != 0 && msg == (int)_taskbarCreated)
        {
            Add(); // Explorer a fost repornit: iconița trebuie adăugată din nou
        }
        return IntPtr.Zero;
    }

    private void ShowMenu()
    {
        _menu ??= BuildMenu();
        foreach (var o in _menu.Items) if (o is MenuItem mi && mi.Tag is string key) mi.Header = Loc.T(key);
        SetForegroundWindow(_source.Handle); // altfel meniul nu se închide la click în afara lui
        _menu.Placement = System.Windows.Controls.Primitives.PlacementMode.MousePoint;
        _menu.IsOpen = true;
    }

    private ContextMenu BuildMenu()
    {
        var m = new ContextMenu();
        if (Application.Current.TryFindResource("TrayMenu") is Style st) m.Style = st;
        var open = new MenuItem { Tag = "tray.open", FontWeight = FontWeights.SemiBold };
        open.Click += (_, _) => Open?.Invoke();
        var exit = new MenuItem { Tag = "tray.exit" };
        exit.Click += (_, _) => Exit?.Invoke();
        m.Items.Add(open);
        m.Items.Add(exit);
        return m;
    }

    public void Dispose()
    {
        Shell_NotifyIcon(NIM_DELETE, ref _data);
        if (_icon != IntPtr.Zero) DestroyIcon(_icon);
        _source.Dispose();
    }
}
