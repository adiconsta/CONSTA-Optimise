using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using ConstaOptimise.Core;
using ConstaOptimise.Services;

namespace ConstaOptimise.Views;

/// <summary>
/// Cardul „Before &amp; After” salvat ca imagine (1600 × 900): diferența mare, FPS mediu și 1% low înainte → după,
/// barele pe etape, placa video, procesorul, rezoluția și dacă testele au fost făcute în aceleași condiții.
/// Se desenează din cod (fără resursele temei), ca să arate la fel oriunde e distribuit.
/// </summary>
public static class BeforeAfterCard
{
    private const double W = 1600, H = 900;
    private static readonly Color Bg1 = Color.FromRgb(0x07, 0x0A, 0x14), Bg2 = Color.FromRgb(0x0B, 0x1E, 0x3F);
    private static readonly Color Accent = Color.FromRgb(0x0A, 0x84, 0xFF), Accent2 = Color.FromRgb(0x5E, 0x5C, 0xE6);
    private static readonly Color Good = Color.FromRgb(0x30, 0xD1, 0x58), Bad = Color.FromRgb(0xFF, 0x45, 0x3A), Neutral = Color.FromRgb(0xFF, 0xD6, 0x0A);
    private static readonly FontFamily Font = new("Segoe UI Variable Display, Segoe UI");

    private static SolidColorBrush B(Color c, byte a = 255) => new(Color.FromArgb(a, c.R, c.G, c.B));
    private static TextBlock T(string text, double size, FontWeight weight, Brush fg, double op = 1) =>
        new() { Text = text, FontSize = size, FontWeight = weight, Foreground = fg, FontFamily = Font, Opacity = op, TextTrimming = TextTrimming.CharacterEllipsis };

    private static double Pct(double b, double a) => b > 0 ? (a - b) / b * 100 : 0;
    private static double _thr = 3;
    private static Color LevelColor(double d) => d >= _thr ? Good : d <= -_thr ? Bad : Neutral;
    private static string Big(double d) => Math.Abs(d) < _thr ? "≈0%" : (d >= 0 ? "+" : "") + d.ToString("0") + "%";

    public static void Render(BenchRun before, BenchRun after, bool valid, string file)
    {
        // testul FPS Boost (măsurat de două ori): sub marja de eroare = „≈0%”, nu pierdere / câștig
        _thr = before.Repeats >= 2 && after.Repeats >= 2 ? Math.Max(2, Math.Max(before.NoisePct ?? 0, after.NoisePct ?? 0) * 1.5) : 3;
        var root = new Grid { Width = W, Height = H };
        root.Background = new LinearGradientBrush(Bg1, Bg2, new Point(0, 0), new Point(1, 1));
        // lumină de fundal
        root.Children.Add(new Ellipse { Width = 900, Height = 900, Margin = new Thickness(900, -420, -200, 0), HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Top,
            Fill = new RadialGradientBrush(Color.FromArgb(0x55, Accent.R, Accent.G, Accent.B), Colors.Transparent) });
        root.Children.Add(new Ellipse { Width = 700, Height = 700, Margin = new Thickness(-250, 450, 0, 0), HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Top,
            Fill = new RadialGradientBrush(Color.FromArgb(0x40, Accent2.R, Accent2.G, Accent2.B), Colors.Transparent) });

        var page = new DockPanel { Margin = new Thickness(72, 60, 72, 52) };
        root.Children.Add(page);

        // ---- antet ----
        var head = new DockPanel { Margin = new Thickness(0, 0, 0, 34) };
        DockPanel.SetDock(head, Dock.Top);
        var brand = new StackPanel { Orientation = Orientation.Horizontal };
        brand.Children.Add(new Border { Width = 46, Height = 46, CornerRadius = new CornerRadius(12), Background = new LinearGradientBrush(Accent, Accent2, 45),
            Child = new TextBlock { Text = "C", FontSize = 26, FontWeight = FontWeights.Black, Foreground = Brushes.White, FontFamily = Font, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center } });
        var bt = new StackPanel { Margin = new Thickness(14, 0, 0, 0), VerticalAlignment = VerticalAlignment.Center };
        bt.Children.Add(T("CONSTA Optimise", 22, FontWeights.Bold, Brushes.White));
        bt.Children.Add(T("BEFORE & AFTER", 13, FontWeights.SemiBold, B(Accent)));
        brand.Children.Add(bt);
        var badge = new Border
        {
            CornerRadius = new CornerRadius(20), Padding = new Thickness(18, 8, 18, 8), VerticalAlignment = VerticalAlignment.Center,
            Background = B(valid ? Good : Neutral, 0x26), BorderBrush = B(valid ? Good : Neutral, 0x70), BorderThickness = new Thickness(1.5),
            Child = T((valid ? "✓  " : "!  ") + Loc.T(valid ? "card.valid" : "card.invalid"), 16, FontWeights.SemiBold, B(valid ? Good : Neutral)),
        };
        DockPanel.SetDock(badge, Dock.Right);
        head.Children.Add(badge); head.Children.Add(brand);
        page.Children.Add(head);

        // ---- subsol: PC-ul ----
        var c = after.Cond ?? before.Cond;
        string pc = string.Join("   ·   ", new[] { c?.Gpu, c?.Cpu, c != null && c.Width > 0 ? $"{c.Width}×{c.Height}" : null, $"{before.When:dd.MM.yyyy} → {after.When:dd.MM.yyyy}" }.Where(x => !string.IsNullOrWhiteSpace(x)));
        var foot = new DockPanel { Margin = new Thickness(0, 26, 0, 0) };
        DockPanel.SetDock(foot, Dock.Bottom);
        var site = T(Loc.T("card.made"), 15, FontWeights.SemiBold, Brushes.White, 0.7);
        DockPanel.SetDock(site, Dock.Right);
        foot.Children.Add(site);
        foot.Children.Add(T(pc, 15, FontWeights.Normal, Brushes.White, 0.6));
        page.Children.Add(foot);

        // ---- corp ----
        var body = new Grid();
        body.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(560) });
        body.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(56) });
        body.ColumnDefinitions.Add(new ColumnDefinition());
        page.Children.Add(body);

        double d = Pct(before.AvgFps, after.AvgFps), dl = Pct(before.Low1, after.Low1);
        var left = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
        left.Children.Add(T(after.Game, 24, FontWeights.SemiBold, Brushes.White, 0.85));
        left.Children.Add(T(Big(d), 170, FontWeights.Bold, B(LevelColor(d))));
        left.Children.Add(T(Loc.T("card.fps"), 24, FontWeights.SemiBold, Brushes.White, 0.85));
        var nums = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, 34, 0, 0) };
        nums.Children.Add(Metric(Loc.T("bench.avg"), before.AvgFps, after.AvgFps));
        nums.Children.Add(new Border { Width = 40 });
        nums.Children.Add(Metric("1% low", before.Low1, after.Low1));
        left.Children.Add(nums);
        body.Children.Add(left);

        // dreapta: etapele (sau graficul FPS dacă testul nu are etape)
        var right = new Border { CornerRadius = new CornerRadius(28), Background = B(Colors.White, 0x0C), BorderBrush = B(Colors.White, 0x1E), BorderThickness = new Thickness(1.5), Padding = new Thickness(36, 30, 36, 30) };
        Grid.SetColumn(right, 2);
        var rs = new StackPanel();
        right.Child = rs;
        var legend = new DockPanel { Margin = new Thickness(0, 0, 0, 22) };
        var lg = new StackPanel { Orientation = Orientation.Horizontal };
        lg.Children.Add(new Ellipse { Width = 12, Height = 12, Fill = B(Colors.White, 0x60), Margin = new Thickness(0, 0, 8, 0) });
        lg.Children.Add(T(Loc.T("bench.before"), 15, FontWeights.SemiBold, Brushes.White, 0.7));
        lg.Children.Add(new Ellipse { Width = 12, Height = 12, Fill = B(Accent), Margin = new Thickness(20, 0, 8, 0) });
        lg.Children.Add(T(Loc.T("bench.after"), 15, FontWeights.SemiBold, Brushes.White, 0.9));
        DockPanel.SetDock(lg, Dock.Right);
        legend.Children.Add(lg);
        legend.Children.Add(T(Loc.T(after.Stages.Count > 0 ? "card.stages" : "card.result"), 20, FontWeights.Bold, Brushes.White));
        rs.Children.Add(legend);

        var stages = after.Stages.Select(sa => (sa, sb: before.Stages.FirstOrDefault(s => s.Id == sa.Id))).Where(x => x.sb != null).ToList();
        if (stages.Count == 0)
            stages.Add((new BenchStage { Id = "all", AvgFps = after.AvgFps, Low1 = after.Low1 }, new BenchStage { Id = "all", AvgFps = before.AvgFps, Low1 = before.Low1 }));
        double max = Math.Max(1, stages.Max(x => Math.Max(x.sa.AvgFps, x.sb.AvgFps)));
        const double barW = 560;
        foreach (var (sa, sb) in stages)
        {
            double sd = Pct(sb.AvgFps, sa.AvgFps);
            var row = new StackPanel { Margin = new Thickness(0, 0, 0, stages.Count > 3 ? 18 : 26) };
            var top = new DockPanel { Margin = new Thickness(0, 0, 0, 8) };
            var pill = T(Big(sd), 17, FontWeights.Bold, B(LevelColor(sd)));
            DockPanel.SetDock(pill, Dock.Right);
            top.Children.Add(pill);
            top.Children.Add(T(sa.Id == "all" ? Loc.T("bench.avg") : sa.Title, 17, FontWeights.SemiBold, Brushes.White, 0.9));
            row.Children.Add(top);
            row.Children.Add(Bar(sb.AvgFps / max * barW, B(Colors.White, 0x50), sb.AvgFps.ToString("0") + " FPS", 0.75));
            row.Children.Add(new Border { Height = 6 });
            row.Children.Add(Bar(sa.AvgFps / max * barW, new LinearGradientBrush(Accent, Accent2, 0), sa.AvgFps.ToString("0") + " FPS", 1));
            rs.Children.Add(row);
        }
        body.Children.Add(right);

        root.Measure(new Size(W, H));
        root.Arrange(new Rect(0, 0, W, H));
        root.UpdateLayout();
        var bmp = new RenderTargetBitmap((int)W, (int)H, 96, 96, PixelFormats.Pbgra32);
        bmp.Render(root);
        var enc = new PngBitmapEncoder();
        enc.Frames.Add(BitmapFrame.Create(bmp));
        using var fs = File.Create(file);
        enc.Save(fs);
    }

    private static FrameworkElement Metric(string title, double before, double after)
    {
        var s = new StackPanel();
        s.Children.Add(T(title, 16, FontWeights.SemiBold, Brushes.White, 0.6));
        var r = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, 4, 0, 0) };
        r.Children.Add(new TextBlock { Text = before.ToString("0"), FontSize = 30, Foreground = Brushes.White, Opacity = 0.5, FontFamily = Font, VerticalAlignment = VerticalAlignment.Bottom, Margin = new Thickness(0, 0, 0, 6) });
        r.Children.Add(new TextBlock { Text = "  →  ", FontSize = 24, Foreground = Brushes.White, Opacity = 0.5, FontFamily = Font, VerticalAlignment = VerticalAlignment.Bottom, Margin = new Thickness(0, 0, 0, 8) });
        r.Children.Add(new TextBlock { Text = after.ToString("0"), FontSize = 52, FontWeight = FontWeights.Bold, Foreground = Brushes.White, FontFamily = Font });
        s.Children.Add(r);
        return s;
    }

    private static FrameworkElement Bar(double width, Brush fill, string label, double op)
    {
        var g = new StackPanel { Orientation = Orientation.Horizontal };
        g.Children.Add(new Border { Width = Math.Max(8, width), Height = 22, CornerRadius = new CornerRadius(11), Background = fill });
        g.Children.Add(new TextBlock { Text = label, FontSize = 15, FontWeight = FontWeights.SemiBold, Foreground = Brushes.White, Opacity = op, FontFamily = Font, Margin = new Thickness(12, 0, 0, 0), VerticalAlignment = VerticalAlignment.Center });
        return g;
    }
}
