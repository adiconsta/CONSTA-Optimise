using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Effects;

namespace ConstaOptimise.Views;

/// <summary>
/// Banda de sus din timpul testului ghidat în joc: etapa curentă, ce ai de făcut și cât a mai rămas.
/// Transparentă la click și mereu deasupra (merge în jocurile pe „borderless” / fereastră, ca FiveM).
/// </summary>
public sealed class BenchPromptWindow : Window
{
    private readonly TextBlock _step = new() { FontSize = 12, FontWeight = FontWeights.SemiBold, Foreground = new SolidColorBrush(Color.FromRgb(0x6C, 0xB4, 0xFF)) };
    private readonly TextBlock _title = new() { FontSize = 22, FontWeight = FontWeights.Bold, Foreground = Brushes.White };
    private readonly TextBlock _text = new() { FontSize = 13.5, Foreground = new SolidColorBrush(Color.FromArgb(0xE0, 255, 255, 255)), TextWrapping = TextWrapping.Wrap, MaxWidth = 620 };
    private readonly TextBlock _time = new() { FontSize = 34, FontWeight = FontWeights.Light, Foreground = Brushes.White, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(24, 0, 0, 0) };
    private readonly Border _bar = new() { Height = 3, CornerRadius = new CornerRadius(2), HorizontalAlignment = HorizontalAlignment.Left, Background = new SolidColorBrush(Color.FromRgb(0x0A, 0x84, 0xFF)) };

    public BenchPromptWindow()
    {
        WindowStyle = WindowStyle.None; AllowsTransparency = true; Background = Brushes.Transparent;
        Topmost = true; ShowInTaskbar = false; ShowActivated = false; ResizeMode = ResizeMode.NoResize;
        SizeToContent = SizeToContent.WidthAndHeight; Focusable = false;
        FontFamily = new FontFamily("Segoe UI Variable Display, Segoe UI");

        var left = new StackPanel();
        left.Children.Add(_step); left.Children.Add(_title); left.Children.Add(_text);
        var row = new DockPanel();
        DockPanel.SetDock(_time, Dock.Right);
        row.Children.Add(_time); row.Children.Add(left);
        var stack = new StackPanel();
        stack.Children.Add(row);
        stack.Children.Add(new Grid { Margin = new Thickness(0, 10, 0, 0), Children = { new Border { Height = 3, CornerRadius = new CornerRadius(2), Background = new SolidColorBrush(Color.FromArgb(0x30, 255, 255, 255)) }, _bar } });
        Content = new Border
        {
            Background = new SolidColorBrush(Color.FromArgb(0xD8, 0x0B, 0x0C, 0x12)),
            BorderBrush = new SolidColorBrush(Color.FromArgb(0x50, 255, 255, 255)), BorderThickness = new Thickness(1),
            CornerRadius = new CornerRadius(16), Padding = new Thickness(20, 12, 20, 14), Margin = new Thickness(16), MinWidth = 520,
            Effect = new DropShadowEffect { BlurRadius = 22, ShadowDepth = 2, Opacity = 0.55 },
            Child = stack,
        };
        SourceInitialized += (_, _) =>
        {
            var h = new WindowInteropHelper(this).Handle;
            SetWindowLong(h, -20, GetWindowLong(h, -20) | 0x20 | 0x80000 | 0x80 | 0x08000000); // TRANSPARENT | LAYERED | TOOLWINDOW | NOACTIVATE
        };
        Loaded += (_, _) => Place();
        SizeChanged += (_, _) => Place();
    }

    private void Place()
    {
        Left = (SystemParameters.PrimaryScreenWidth - ActualWidth) / 2;
        Top = 24;
    }

    /// <summary>Actualizează textele. progress = 0..1 (bara), seconds = secundele rămase.</summary>
    public void Set(string step, string title, string text, int seconds, double progress)
    {
        _step.Text = step; _title.Text = title; _text.Text = text;
        _time.Text = seconds >= 0 ? TimeSpan.FromSeconds(seconds).ToString(@"m\:ss") : "";
        double w = Math.Max(0, ((FrameworkElement)Content).ActualWidth - 42);
        _bar.Width = Math.Clamp(progress, 0, 1) * w;
    }

    [DllImport("user32.dll")] private static extern int GetWindowLong(IntPtr h, int i);
    [DllImport("user32.dll")] private static extern int SetWindowLong(IntPtr h, int i, int v);
}
