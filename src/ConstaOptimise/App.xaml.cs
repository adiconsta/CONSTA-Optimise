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
    private bool _autoUpdating;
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

    private static bool ShowLogin(string message) => new LoginWindow(message).ShowDialog() == true;

    private void ShowMain()
    {
        if (!_servicesStarted)
        {
            _servicesStarted = true;
            HardwareMonitorService.Instance.Start();
            if (ProfileService.CheckWindowsUpdate()) _ = OnWindowsUpdatedAsync();
            _timer = new DispatcherTimer { Interval = TimeSpan.FromHours(6) };
            _timer.Tick += async (_, _) => { await BackgroundRefreshAsync(); await UpdateService.CheckAsync(); };
            _timer.Start();
            _ = Task.Delay(4000).ContinueWith(_ => UpdateService.CheckAsync());
            _tray = new TrayIcon("CONSTA Optimise");
            _tray.Open += ShowFromTray;
            _tray.Exit += ExitApp;
            var started = DateTime.Now;
            UpdateService.Found += u => Dispatcher.InvokeAsync(async () =>
            {
                bool hidden = MainWindow?.IsVisible != true;
                // actualizare automată: imediat după pornire sau cât timp aplicația e ascunsă lângă ceas (nu în mijlocul unei sesiuni)
                if (Settings.Current.AutoUpdate && !_autoUpdating && (hidden || (DateTime.Now - started).TotalSeconds < 90))
                {
                    _autoUpdating = true;
                    Toast.Show(Loc.F("upd.auto", u.Version), ToastKind.Info);
                    if (hidden) _tray?.ShowBalloon("CONSTA Optimise", Loc.F("upd.auto", u.Version));
                    string err = await UpdateService.DownloadAndInstallAsync(null);
                    if (err != null) { _autoUpdating = false; Toast.Show(err, ToastKind.Error); }
                }
                else if (hidden) _tray?.ShowBalloon("CONSTA Optimise", Loc.F("upd.available", u.Version));
            });
        }
        var main = new MainWindow();
        MainWindow = main;
        ShutdownMode = ShutdownMode.OnMainWindowClose;
        main.Show();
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
        HardwareMonitorService.Instance.Dispose();
        try { _single?.ReleaseMutex(); } catch { }
        base.OnExit(e);
    }
}
