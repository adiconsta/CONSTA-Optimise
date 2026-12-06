using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace ConstaOptimise.Core;

/// <summary>
/// Desenează un card cu specificațiile PC-ului (PNG 1200×675, potrivit pentru Discord / Twitter),
/// în stilul aplicației: fundal închis, accent, sticlă, logo și adresa site-ului.
/// </summary>
public static class SpecsCard
{
    public static BitmapSource Render(string cpu, string gpu, string ram, string board, string storage, string os, string user)
    {
        const double W = 1200, H = 675;
        var accent = Application.Current.TryFindResource("AccentColor") is Color a ? a : Color.FromRgb(0x0A, 0x84, 0xFF);
        var accent2 = Application.Current.TryFindResource("Accent2Color") is Color b ? b : Color.FromRgb(0x5E, 0x5C, 0xE6);
        var font = new FontFamily("Segoe UI Variable Display, Segoe UI");

        var root = new Grid { Width = W, Height = H, Background = new SolidColorBrush(Color.FromRgb(0x0B, 0x0C, 0x11)) };
        // lumini de fundal
        root.Children.Add(new Border
        {
            Background = new RadialGradientBrush(Color.FromArgb(0x70, accent.R, accent.G, accent.B), Colors.Transparent) { Center = new Point(0.12, 0.05), GradientOrigin = new Point(0.12, 0.05), RadiusX = 0.7, RadiusY = 0.9 },
        });
        root.Children.Add(new Border
        {
            Background = new RadialGradientBrush(Color.FromArgb(0x55, accent2.R, accent2.G, accent2.B), Colors.Transparent) { Center = new Point(0.95, 1), GradientOrigin = new Point(0.95, 1), RadiusX = 0.6, RadiusY = 0.8 },
        });

        var panel = new Border
        {
            Margin = new Thickness(48), CornerRadius = new CornerRadius(32), Padding = new Thickness(44, 38, 44, 34),
            Background = new LinearGradientBrush(Color.FromArgb(0x26, 255, 255, 255), Color.FromArgb(0x0A, 255, 255, 255), 45),
            BorderBrush = new LinearGradientBrush(Color.FromArgb(0x66, 255, 255, 255), Color.FromArgb(0x10, 255, 255, 255), 90), BorderThickness = new Thickness(1.2),
        };
        var dock = new DockPanel();

        // antet
        var head = new DockPanel { Margin = new Thickness(0, 0, 0, 26) };
        DockPanel.SetDock(head, Dock.Top);
        var logo = new Image { Width = 54, Height = 54, Margin = new Thickness(0, 0, 16, 0) };
        try { logo.Source = new BitmapImage(new Uri("pack://application:,,,/Assets/logo.png")); } catch { }
        head.Children.Add(logo);
        var brand = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
        brand.Children.Add(new TextBlock { Text = "MY GAMING RIG", FontFamily = font, FontSize = 14, FontWeight = FontWeights.SemiBold, Foreground = new SolidColorBrush(Color.FromArgb(0xB0, 255, 255, 255)) });
        brand.Children.Add(new TextBlock { Text = string.IsNullOrWhiteSpace(user) ? "CONSTA Optimise" : user, FontFamily = font, FontSize = 30, FontWeight = FontWeights.Bold, Foreground = Brushes.White });
        var tag = new Border
        {
            CornerRadius = new CornerRadius(14), Padding = new Thickness(14, 6, 14, 6), VerticalAlignment = VerticalAlignment.Center,
            Background = new LinearGradientBrush(accent, accent2, 0),
            Child = new TextBlock { Text = "CONSTA Optimise", FontFamily = font, FontSize = 14, FontWeight = FontWeights.SemiBold, Foreground = Brushes.White },
        };
        DockPanel.SetDock(tag, Dock.Right);
        head.Children.Add(tag);
        head.Children.Add(brand);
        dock.Children.Add(head);

        // subsol
        var foot = new TextBlock { Text = "Windows · " + os + "   ·   " + AppConfig.ApiBase.Replace("https://", ""), FontFamily = font, FontSize = 13, Foreground = new SolidColorBrush(Color.FromArgb(0x90, 255, 255, 255)), Margin = new Thickness(0, 18, 0, 0) };
        DockPanel.SetDock(foot, Dock.Bottom);
        dock.Children.Add(foot);

        // rânduri
        var grid = new UniformGrid { Columns = 2, Rows = 3 };
        void Row(string icon, string label, string value)
        {
            var g = new DockPanel { Margin = new Thickness(0, 6, 22, 6) };
            var ic = new Border
            {
                Width = 52, Height = 52, CornerRadius = new CornerRadius(15), Margin = new Thickness(0, 0, 16, 0), VerticalAlignment = VerticalAlignment.Center,
                Background = new SolidColorBrush(Color.FromArgb(0x30, accent.R, accent.G, accent.B)),
                Child = new TextBlock { Text = icon, FontFamily = new FontFamily("Segoe Fluent Icons, Segoe MDL2 Assets"), FontSize = 22, Foreground = new SolidColorBrush(accent), HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center },
            };
            DockPanel.SetDock(ic, Dock.Left);
            g.Children.Add(ic);
            var t = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
            t.Children.Add(new TextBlock { Text = label.ToUpperInvariant(), FontFamily = font, FontSize = 12.5, FontWeight = FontWeights.SemiBold, Foreground = new SolidColorBrush(Color.FromArgb(0x99, 255, 255, 255)) });
            t.Children.Add(new TextBlock { Text = string.IsNullOrWhiteSpace(value) ? "—" : value, FontFamily = font, FontSize = 21, FontWeight = FontWeights.SemiBold, Foreground = Brushes.White, TextTrimming = TextTrimming.CharacterEllipsis });
            g.Children.Add(t);
            grid.Children.Add(g);
        }
        Row("", Loc.T("card.cpu"), cpu);
        Row("", Loc.T("card.gpu"), gpu);
        Row("", "RAM", ram);
        Row("", Loc.T("card.board"), board);
        Row("", Loc.T("card.storage"), storage);
        Row("", "Windows", os);
        dock.Children.Add(grid);

        panel.Child = dock;
        root.Children.Add(panel);

        root.Measure(new Size(W, H));
        root.Arrange(new Rect(0, 0, W, H));
        root.UpdateLayout();
        var bmp = new RenderTargetBitmap((int)W, (int)H, 96, 96, PixelFormats.Pbgra32);
        bmp.Render(root);
        bmp.Freeze();
        return bmp;
    }

    public static string SavePng(BitmapSource bmp)
    {
        string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyPictures), "CONSTA Optimise");
        Directory.CreateDirectory(dir);
        string path = Path.Combine(dir, $"PC-specs-{DateTime.Now:yyyyMMdd-HHmm}.png");
        var enc = new PngBitmapEncoder();
        enc.Frames.Add(BitmapFrame.Create(bmp));
        using var fs = File.Create(path);
        enc.Save(fs);
        return path;
    }
}
