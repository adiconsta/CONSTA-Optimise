using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Effects;
using ConstaOptimise.Core;
using ConstaOptimise.Services;

namespace ConstaOptimise.Views;

/// <summary>
/// Overlay-ul din joc: FPS, 1% low, frametime, temperaturi și încărcare. Transparent la click (nu încurcă jocul),
/// mereu deasupra, ascuns din Alt+Tab. Funcționează în jocurile pe ecran complet „borderless” / fereastră.
/// Comutare: Ctrl + Shift + O.
/// </summary>
public sealed class OverlayWindow : Window
{
    private readonly TextBlock _fps = new() { FontSize = 26, FontWeight = FontWeights.Bold, Foreground = Brushes.White };
    private readonly TextBlock _fpsUnit = new() { Text = " FPS", FontSize = 12, FontWeight = FontWeights.SemiBold, Foreground = new SolidColorBrush(Color.FromArgb(0xB0, 255, 255, 255)), VerticalAlignment = VerticalAlignment.Bottom, Margin = new Thickness(0, 0, 0, 5) };
    private readonly TextBlock _sub = new() { FontSize = 11.5, Foreground = new SolidColorBrush(Color.FromArgb(0xD0, 255, 255, 255)) };
    private readonly TextBlock _cpu = new() { FontSize = 12, Foreground = Brushes.White };
    private readonly TextBlock _gpu = new() { FontSize = 12, Foreground = Brushes.White };

    public OverlayWindow()
    {
        WindowStyle = WindowStyle.None; AllowsTransparency = true; Background = Brushes.Transparent;
        Topmost = true; ShowInTaskbar = false; ShowActivated = false; ResizeMode = ResizeMode.NoResize;
        SizeToContent = SizeToContent.WidthAndHeight; Focusable = false;
        FontFamily = new FontFamily("Segoe UI Variable Display, Segoe UI");

        var fpsRow = new StackPanel { Orientation = Orientation.Horizontal };
        fpsRow.Children.Add(_fps); fpsRow.Children.Add(_fpsUnit);
        var stack = new StackPanel();
        stack.Children.Add(fpsRow);
        stack.Children.Add(_sub);
        stack.Children.Add(new Border { Height = 1, Background = new SolidColorBrush(Color.FromArgb(0x30, 255, 255, 255)), Margin = new Thickness(0, 6, 0, 6) });
        stack.Children.Add(_cpu);
        stack.Children.Add(_gpu);
        Content = new Border
        {
            Background = new SolidColorBrush(Color.FromArgb(0x9E, 0x0B, 0x0C, 0x12)),
            BorderBrush = new SolidColorBrush(Color.FromArgb(0x40, 255, 255, 255)), BorderThickness = new Thickness(1),
            CornerRadius = new CornerRadius(14), Padding = new Thickness(14, 8, 16, 10), Margin = new Thickness(12),
            Effect = new DropShadowEffect { BlurRadius = 18, ShadowDepth = 2, Opacity = 0.5 },
            Child = stack,
        };
        _fps.Text = "—"; _sub.Text = Loc.T("ov.waiting"); _cpu.Text = "CPU —"; _gpu.Text = "GPU —";

        SourceInitialized += (_, _) =>
        {
            var h = new WindowInteropHelper(this).Handle;
            int ex = GetWindowLong(h, -20);
            SetWindowLong(h, -20, ex | 0x20 | 0x80000 | 0x80 | 0x08000000); // TRANSPARENT | LAYERED | TOOLWINDOW | NOACTIVATE
        };
        Loaded += (_, _) => Place();
        SizeChanged += (_, _) => Place();

        GameModeService.Instance.LiveFps += OnFps;
        HardwareMonitorService.Instance.Updated += OnSensors;
        Closed += (_, _) => { GameModeService.Instance.LiveFps -= OnFps; HardwareMonitorService.Instance.Updated -= OnSensors; };
    }

    private void Place()
    {
        var wa = SystemParameters.WorkArea;
        double w = ActualWidth, h = ActualHeight;
        switch (Settings.Current.OverlayCorner)
        {
            case "tr": Left = SystemParameters.PrimaryScreenWidth - w; Top = 0; break;
            case "bl": Left = 0; Top = wa.Bottom - h; break;
            case "br": Left = SystemParameters.PrimaryScreenWidth - w; Top = wa.Bottom - h; break;
            default: Left = 0; Top = 0; break;
        }
    }

    private void OnFps(double fps, double low1, double ft) => Dispatcher.InvokeAsync(() =>
    {
        _fps.Text = fps.ToString("0");
        _fps.Foreground = fps >= 100 ? Brushes.White : fps >= 50 ? new SolidColorBrush(Color.FromRgb(0xFF, 0xD6, 0x0A)) : new SolidColorBrush(Color.FromRgb(0xFF, 0x45, 0x3A));
        _sub.Text = $"1% low {low1:0}  ·  {ft:0.0} ms";
    });

    private void OnSensors(HwSnapshot s) => Dispatcher.InvokeAsync(() =>
    {
        _cpu.Text = $"CPU  {(s.CpuTemp.HasValue ? s.CpuTemp.Value.ToString("0") + "°C" : "—")}   {s.CpuLoad ?? 0:0}%";
        _gpu.Text = $"GPU  {(s.GpuTemp.HasValue ? s.GpuTemp.Value.ToString("0") + "°C" : "—")}   {s.GpuLoad ?? 0:0}%";
    });

    [DllImport("user32.dll")] private static extern int GetWindowLong(IntPtr h, int i);
    [DllImport("user32.dll")] private static extern int SetWindowLong(IntPtr h, int i, int v);
}
