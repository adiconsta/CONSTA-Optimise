using System.ComponentModel;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Threading;
using System.Windows.Media;
using System.Windows.Media.Animation;
using ConstaOptimise.Core;
using ConstaOptimise.ViewModels;

namespace ConstaOptimise;

public partial class MainWindow : Window
{
    private readonly MainViewModel _vm;

    public MainWindow()
    {
        InitializeComponent();
        Controls.SeasonalBinding.Attach(Snow);
        Controls.SeasonalBinding.Attach(Hat);
        void Sub() => SubLogo.Text = Core.SeasonalTheme.Active ? Core.Loc.T("xmas.sub") : "Optimise";
        Sub();
        Core.SeasonalTheme.Changed += () => Dispatcher.InvokeAsync(Sub);
        Core.Loc.Changed += () => Dispatcher.InvokeAsync(Sub);
        _vm = new MainViewModel();
        DataContext = _vm;
        _vm.PropertyChanged += OnVmChanged;
        Toast.Requested += ShowToast;
        SourceInitialized += (_, _) =>
        {
            if (GlassWindow.Apply(this))
            {
                // sticla Windows 11 vizibilă prin fundal
                Background = Brushes.Transparent;
                Chrome.GlassFrameThickness = new Thickness(-1);
                Tint.Background = new SolidColorBrush(Color.FromArgb(0xC4, 0x07, 0x08, 0x0D));
            }
        };
        StateChanged += (_, _) =>
        {
            Root.Margin = WindowState == WindowState.Maximized ? new Thickness(7) : new Thickness(0);
            MaxButton.Content = WindowState == WindowState.Maximized ? "" : "";
        };
        Loaded += (_, _) => AnimatePage();
        ContentRendered += async (_, _) => { await Task.Delay(1200); var mvm = DataContext as ConstaOptimise.ViewModels.MainViewModel; mvm?.ShowNotesAfterUpdate(); await Task.Delay(400); if (ConstaOptimise.Services.RestartTest.Pending && ConstaOptimise.Services.RestartTest.Rebooted) mvm?.ShowRestartTestPrompt(); else mvm?.ShowFirstBenchPrompt(); };
    }

    private void OnVmChanged(object sender, PropertyChangedEventArgs e)
    {
        if (e.PropertyName == nameof(MainViewModel.CurrentPage) && _vm.CurrentPage != null) AnimatePage();
        if (e.PropertyName == nameof(MainViewModel.CurrentKey)) { SyncNav(); SyncSidebar(); }
    }

    // ---------- meniul din stânga ascuns în Cloth Studio (editorul pe tot ecranul) ----------
    private bool FullScreenPage => _vm.CurrentKey == "cloth";
    private bool _sideOpen;

    private void SyncSidebar()
    {
        _sideOpen = false;
        ApplySidebar();
    }

    private void ApplySidebar()
    {
        bool full = FullScreenPage;
        bool hidden = full && !_sideOpen;
        // fără animație și fără urmărirea mouse-ului: editorul se redimensionează o singură dată, la click
        SideCol.Width = new GridLength(!full ? 248 : hidden ? 22 : 270);
        SideBar.Visibility = hidden ? Visibility.Collapsed : Visibility.Visible;
        SideBar.Margin = full && !hidden ? new Thickness(12, 12, 22, 12) : new Thickness(12, 12, 0, 12);
        SideEdge.Visibility = full ? Visibility.Visible : Visibility.Collapsed;
        SideEdge.HorizontalAlignment = hidden ? HorizontalAlignment.Left : HorizontalAlignment.Right;
        SideEdge.Content = hidden ? "\uE76C" : "\uE76B"; // ›  /  ‹
    }

    private void SideEdge_Click(object sender, RoutedEventArgs e)
    {
        if (!FullScreenPage) return;
        _sideOpen = !_sideOpen;
        ApplySidebar();
    }

    private void SyncNav()
    {
        RadioButton target = MainViewModel.GroupOf(_vm.CurrentKey) switch
        {
            "home" => NavHome, "games" => NavGames, "optimize" => NavOpt, "bench" => NavBench, "monitor" => NavMonitor, "live" => NavLive,
            "care" => NavCare, "settings" => NavSettings, "account" => NavAccount, "admin" => NavAdmin, "cloth" => NavCloth, "fivemserver" => NavFiveMServer, _ => null,
        };
        if (target != null && target.IsChecked != true) target.IsChecked = true;
    }

    private void AnimatePage()
    {
        var ease = new CubicEase { EasingMode = EasingMode.EaseOut };
        PageHost.BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(280)) { EasingFunction = ease });
        ((TranslateTransform)PageHost.RenderTransform).BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(10, 0, TimeSpan.FromMilliseconds(380)) { EasingFunction = ease });
    }

    private void ShowToast(string message, ToastKind kind)
    {
        string icon = kind switch { ToastKind.Success => "", ToastKind.Warning => "", ToastKind.Error => "", _ => "" };
        var accent = (Brush)FindResource(kind switch { ToastKind.Success => "SuccessBrush", ToastKind.Warning => "WarningBrush", ToastKind.Error => "DangerBrush", _ => "AccentBrush" });

        var panel = new DockPanel();
        var ic = new Border
        {
            Width = 28, Height = 28, CornerRadius = new CornerRadius(14), Margin = new Thickness(0, 0, 12, 0), VerticalAlignment = VerticalAlignment.Top,
            Background = new SolidColorBrush(Color.FromArgb(0x30, ((SolidColorBrush)accent).Color.R, ((SolidColorBrush)accent).Color.G, ((SolidColorBrush)accent).Color.B)),
            Child = new TextBlock { Text = icon, FontFamily = (FontFamily)FindResource("IconFont"), FontSize = 13, Foreground = accent, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center },
        };
        DockPanel.SetDock(ic, Dock.Left);
        panel.Children.Add(ic);
        panel.Children.Add(new TextBlock { Text = message, TextWrapping = TextWrapping.Wrap, FontSize = 13, Foreground = (Brush)FindResource("TextBrush"), VerticalAlignment = VerticalAlignment.Center });

        var card = new Border
        {
            Background = new SolidColorBrush(Color.FromArgb(0xF2, 0x1C, 0x1D, 0x24)),
            BorderBrush = (Brush)FindResource("GlassRim"), BorderThickness = new Thickness(1),
            CornerRadius = new CornerRadius(16), Padding = new Thickness(14, 12, 16, 12), Margin = new Thickness(0, 8, 0, 0),
            Child = panel, Opacity = 0, RenderTransform = new TranslateTransform(0, 16),
            Effect = new System.Windows.Media.Effects.DropShadowEffect { BlurRadius = 30, ShadowDepth = 6, Opacity = 0.45, Color = Colors.Black },
        };
        ToastHost.Children.Add(card);
        while (ToastHost.Children.Count > 4) ToastHost.Children.RemoveAt(0);
        var ease = new BackEase { EasingMode = EasingMode.EaseOut, Amplitude = 0.3 };
        card.BeginAnimation(OpacityProperty, new DoubleAnimation(1, TimeSpan.FromMilliseconds(220)));
        ((TranslateTransform)card.RenderTransform).BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(0, TimeSpan.FromMilliseconds(380)) { EasingFunction = ease });

        var timer = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromSeconds(4.2) };
        timer.Tick += (_, _) =>
        {
            timer.Stop();
            var fade = new DoubleAnimation(0, TimeSpan.FromMilliseconds(280));
            fade.Completed += (_, _) => ToastHost.Children.Remove(card);
            card.BeginAnimation(OpacityProperty, fade);
        };
        timer.Start();
    }

    private void Minimize_Click(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;
    private void Maximize_Click(object sender, RoutedEventArgs e) => WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized;
    private void Close_Click(object sender, RoutedEventArgs e) => ((App)Application.Current).HideToTray();

    /// <summary>X / Alt+F4 nu închid aplicația: rămâne lângă ceas. Se închide din meniul iconiței (click dreapta → Închide).</summary>
    protected override void OnClosing(CancelEventArgs e)
    {
        if (!App.IsExiting && Application.Current.ShutdownMode == ShutdownMode.OnMainWindowClose)
        {
            e.Cancel = true;
            ((App)Application.Current).HideToTray();
            return;
        }
        base.OnClosing(e);
    }

    protected override void OnClosed(EventArgs e)
    {
        Toast.Requested -= ShowToast;
        base.OnClosed(e);
    }
}
