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
        if (!first) { Shutdown(); return; }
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
            int n = await Task.Run(() => ProfileService.Apply(p));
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

    private void OnUnhandled(object sender, DispatcherUnhandledExceptionEventArgs e)
    {
        try { File.AppendAllText(Path.Combine(AppConfig.DataDir, "errors.log"), $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] {e.Exception}\n\n"); } catch { }
        Toast.Show(Loc.T("err.generic") + e.Exception.Message, ToastKind.Error);
        e.Handled = true;
    }

    protected override void OnExit(ExitEventArgs e)
    {
        HardwareMonitorService.Instance.Dispose();
        try { _single?.ReleaseMutex(); } catch { }
        base.OnExit(e);
    }
}
