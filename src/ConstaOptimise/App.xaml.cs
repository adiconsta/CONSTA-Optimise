using System.Windows;
using System.Windows.Threading;
using ConstaOptimise.Core;
using ConstaOptimise.Services;
using ConstaOptimise.Views;

namespace ConstaOptimise;

public partial class App : Application
{
    private Mutex _single;
    private DispatcherTimer _timer;
    private bool _servicesStarted;

    protected override async void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        _single = new Mutex(true, @"Global\CONSTA-Optimise-SingleInstance", out bool first);
        if (!first)
        {
            // aplicația rulează deja (poate ascunsă lângă ceas): o aducem în față și ieșim
            try { using var ev = EventWaitHandle.OpenExisting(ShowSignalName); ev.Set(); } catch { }
            Shutdown(); return;
        }
        StartShowSignalListener();
        DispatcherUnhandledException += OnUnhandled;

        Loc.I.SetLanguage(Loc.DetectInitial(), save: false);
        ThemeService.Apply(Settings.Current.Accent, save: false);
        SeasonalTheme.Apply();

        if (AccountService.TryRestoreOffline())
        {
            ShowMain();
            _ = BackgroundRefreshAsync();
            return;
        }
        var (outcome, msg) = await AccountService.RefreshAsync();
        if (outcome == AuthOutcome.Ok) { ShowMain(); return; }
        if (!ShowLogin(outcome == AuthOutcome.Offline ? Loc.T("login.needonline") : msg)) { Shutdown(); return; }
        ShowMain();
    }

    private const string ShowSignalName = @"Local\CONSTA-Optimise-Show";
    private TrayIcon _tray;
    public static bool IsExiting { get; private set; }

    private void StartShowSignalListener()
    {
        var ev = new EventWaitHandle(false, EventResetMode.AutoReset, ShowSignalName);
        new Thread(() => { while (true) { ev.WaitOne(); Dispatcher.InvokeAsync(ShowFromTray); } }) { IsBackground = true }.Start();
    }

    /// <summary>Readuce fereastra principală din bara de sistem.</summary>
    public void ShowFromTray()
    {
        if (MainWindow is not MainWindow w || !w.IsLoaded) return;
        w.Show();
        if (w.WindowState == WindowState.Minimized) w.WindowState = WindowState.Normal;
        w.Activate();
        w.Topmost = true; w.Topmost = false;
        w.Focus();
    }

    /// <summary>Ascunde aplicația lângă ceas (la apăsarea pe X).</summary>
    public void HideToTray()
    {
        MainWindow?.Hide();
        if (!Settings.Current.TrayHintShown)
        {
            Settings.Current.TrayHintShown = true; Settings.Save();
            _tray?.ShowBalloon("CONSTA Optimise", Loc.T("tray.hint"));
        }
    }

    public void ExitApp()
    {
        IsExiting = true;
        Shutdown();
    }

    /// <summary>Versiunea nouă e descărcată. Dacă aplicația e ascunsă lângă ceas și nu rulează niciun joc, se instalează imediat, invizibil.</summary>
    public void OnUpdateReady(string version)
    {
        bool hidden = MainWindow?.IsVisible != true;
        if (Settings.Current.AutoUpdate && hidden && GameModeService.Instance.ActiveGame == null) { UpdateService.InstallAndRestart(); return; }
        Notify(Loc.F("upd.bg.ready", version), ToastKind.Success);
    }

    // ---------------- Game Mode, overlay, notificări ----------------
    private Views.OverlayWindow _overlay;
    private System.Windows.Interop.HwndSource _hotkeyWnd;

    /// <summary>Toast în aplicație dacă e deschisă, altfel notificare Windows lângă ceas.</summary>
    public void Notify(string msg, ToastKind kind)
    {
        if (MainWindow?.IsVisible == true && MainWindow.WindowState != WindowState.Minimized) Toast.Show(msg, kind);
        else _tray?.ShowBalloon("CONSTA Optimise", msg);
    }

    private void OnGameStarted(GameEntry g)
    {
        _tray?.ShowBalloon("CONSTA Optimise", Loc.F("gm.started", g.Name));
        if (Settings.Current.OverlayEnabled && GameLibraryService.ProfileFor(g.Id).Overlay) ShowOverlay(true);
    }

    private void OnGameEnded(GameEntry g, SessionReport r)
    {
        ShowOverlay(false);
        if (r == null || r.Minutes < 1) return;
        string text = r.HasFps ? Loc.F("gm.ended.fps", g?.Name, Fmt.Hours(r.Minutes), r.AvgFps.ToString("0"), r.Low1.ToString("0"), r.MaxCpuTemp.ToString("0"), r.MaxGpuTemp.ToString("0"))
                               : Loc.F("gm.ended", g?.Name, Fmt.Hours(r.Minutes), r.MaxCpuTemp.ToString("0"), r.MaxGpuTemp.ToString("0"));
        Notify(text, r.Insights.Any(i => i.StartsWith("bad|")) ? ToastKind.Warning : ToastKind.Success);
    }

    /// <summary>
    /// Aplică pe loc comutatoarele „Overlay în joc” / „Overlay pentru acest joc”: oprit → dispare imediat;
    /// pornit în timp ce rulează un joc cu overlay activ în profil → apare imediat.
    /// </summary>
    public void SyncOverlay()
    {
        var g = GameModeService.Instance.ActiveGame;
        bool want = Settings.Current.OverlayEnabled && g != null && GameLibraryService.ProfileFor(g.Id).Overlay;
        ShowOverlay(want);
    }

    public void ShowOverlay(bool show)
    {
        if (show && _overlay == null) { _overlay = new Views.OverlayWindow(); _overlay.Show(); }
        else if (!show && _overlay != null) { _overlay.Close(); _overlay = null; }
    }

    [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern bool RegisterHotKey(IntPtr hWnd, int id, uint mods, uint vk);

    /// <summary>Ctrl + Shift + O: pornește / oprește overlay-ul oricând (și în afara jocurilor detectate).</summary>
    private void RegisterOverlayHotkey()
    {
        try
        {
            _hotkeyWnd = new System.Windows.Interop.HwndSource(new System.Windows.Interop.HwndSourceParameters("CONSTA-Hotkeys") { Width = 0, Height = 0, WindowStyle = 0 });
            RegisterHotKey(_hotkeyWnd.Handle, 1, 0x0002 | 0x0004 | 0x4000, 0x4F); // CTRL | SHIFT | NOREPEAT, „O”
            _hotkeyWnd.AddHook((IntPtr h, int msg, IntPtr w, IntPtr l, ref bool handled) =>
            {
                if (msg == 0x0312 && w.ToInt32() == 1) { ShowOverlay(_overlay == null); handled = true; }
                return IntPtr.Zero;
            });
        }
        catch { }
    }

    private static bool ShowLogin(string message) => new LoginWindow(message).ShowDialog() == true;

    private void ShowMain()
    {
        if (!_servicesStarted)
        {
            _servicesStarted = true;
            HardwareMonitorService.Instance.Start();
            ShadersService.Start();
            if (ProfileService.CheckWindowsUpdate()) _ = OnWindowsUpdatedAsync();
            _timer = new DispatcherTimer { Interval = TimeSpan.FromHours(6) };
            _timer.Tick += async (_, _) => { await BackgroundRefreshAsync(); await UpdateService.CheckAsync(); };
            _timer.Start();
            GameModeService.Instance.Start();
            AlertService.Start();
            AlertService.Raised += (msg, kind) => Dispatcher.InvokeAsync(() => Notify(msg, kind));
            GameModeService.Instance.GameStarted += g => Dispatcher.InvokeAsync(() => OnGameStarted(g));
            GameModeService.Instance.GameEnded += (g, r) => Dispatcher.InvokeAsync(() => OnGameEnded(g, r));
            RegisterOverlayHotkey();
            _tray = new TrayIcon("CONSTA Optimise");
            _tray.Open += ShowFromTray;
            _tray.Exit += ExitApp;
            // actualizările se descarcă în fundal din MainViewModel; aici doar anunțăm când aplicația e ascunsă
            UpdateService.Found += u => Dispatcher.InvokeAsync(() =>
            {
                if (MainWindow?.IsVisible != true) _tray?.ShowBalloon("CONSTA Optimise", Loc.F("upd.available", u.Version));
            });
        }
        var main = new MainWindow();
        MainWindow = main;
        ShutdownMode = ShutdownMode.OnMainWindowClose;
        main.Show();
        if (Environment.GetCommandLineArgs().Contains("--updated"))
            _ = Task.Delay(1500).ContinueWith(_ => Dispatcher.InvokeAsync(() => Toast.Show(Loc.F("upd.done", AppConfig.VersionText), ToastKind.Success)));
    }

    private async Task OnWindowsUpdatedAsync()
    {
        await Task.Delay(3000);
        string auto = Settings.Current.AutoProfile;
        var p = string.IsNullOrEmpty(auto) ? null : ProfileService.List().FirstOrDefault(x => x.Name == auto);
        if (p != null)
        {
            int n = await Task.Run(() => { using (HistoryService.Source("profile")) return ProfileService.Apply(p); });
            Toast.Show(Loc.F("prof.autoapplied", p.Name, n), ToastKind.Success);
        }
        else Toast.Show(Loc.T("prof.winupdated"), ToastKind.Warning);
    }

    private async Task BackgroundRefreshAsync()
    {
        var (outcome, msg) = await AccountService.RefreshAsync();
        if (outcome == AuthOutcome.Rejected) ShowLoginAfterLogout(msg);
    }

    /// <summary>Închide fereastra principală și cere din nou autentificarea.</summary>
    public void ShowLoginAfterLogout(string message = null)
    {
        Dispatcher.Invoke(() =>
        {
            ShutdownMode = ShutdownMode.OnExplicitShutdown;
            MainWindow?.Close();
            MainWindow = null;
            if (ShowLogin(message)) ShowMain(); else Shutdown();
        });
    }

    private string _lastError; private DateTime _lastErrorAt;

    private void OnUnhandled(object sender, DispatcherUnhandledExceptionEventArgs e)
    {
        e.Handled = true;
        string msg = e.Exception.Message;
        // aceeași eroare repetată rapid (ex. la fiecare mișcare de mouse) se scrie și se afișează o singură dată
        bool repeat = msg == _lastError && (DateTime.Now - _lastErrorAt).TotalSeconds < 30;
        _lastError = msg; _lastErrorAt = DateTime.Now;
        if (repeat) return;
        try
        {
            string log = Path.Combine(AppConfig.DataDir, "errors.log");
            if (File.Exists(log) && new FileInfo(log).Length > 2 * 1024 * 1024) File.Delete(log);
            File.AppendAllText(log, $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] v{AppConfig.VersionText} {e.Exception}\n\n");
        }
        catch { }
        Toast.Show(Loc.T("err.generic") + msg, ToastKind.Error);
    }

    protected override void OnExit(ExitEventArgs e)
    {
        IsExiting = true;
        _tray?.Dispose();
        try { GameModeService.Instance.Stop(); } catch { }
        HardwareMonitorService.Instance.Dispose();
        try { _single?.ReleaseMutex(); } catch { }
        base.OnExit(e);
    }
}
