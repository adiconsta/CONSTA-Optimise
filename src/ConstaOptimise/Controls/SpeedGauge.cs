using System.Globalization;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Animation;

namespace ConstaOptimise.Controls;

/// <summary>
/// Vitezometru pentru testul de internet: arc de 270° cu scară neliniară (0, 5, 10, 50, 100, 250, 500, 750, 1000 Mbps),
/// umplere în culoarea de accent, ac și valoarea mare în centru. Valoarea se animă lin.
/// </summary>
public class SpeedGauge : FrameworkElement
{
    private static readonly double[] Ticks = { 0, 5, 10, 50, 100, 250, 500, 750, 1000 };
    private static readonly Brush Track = Freeze(new SolidColorBrush(Color.FromArgb(0x1C, 0xFF, 0xFF, 0xFF)));
    private static readonly Brush TickText = Freeze(new SolidColorBrush(Color.FromRgb(0x8E, 0x8E, 0x96)));
    private static readonly Brush Text = Freeze(new SolidColorBrush(Color.FromRgb(0xF5, 0xF5, 0xF7)));
    private static readonly Typeface Light = new(new FontFamily("Segoe UI Variable Display Light, Segoe UI Light, Segoe UI"), FontStyles.Normal, FontWeights.Light, FontStretches.Normal);
    private static readonly Typeface Semi = new(new FontFamily("Segoe UI Variable Display, Segoe UI"), FontStyles.Normal, FontWeights.SemiBold, FontStretches.Normal);
    private static T Freeze<T>(T f) where T : Freezable { f.Freeze(); return f; }

    public static readonly DependencyProperty ValueProperty = DependencyProperty.Register(nameof(Value), typeof(double), typeof(SpeedGauge),
        new PropertyMetadata(0.0, (d, e) => ((SpeedGauge)d).AnimateTo((double)e.NewValue)));
    public double Value { get => (double)GetValue(ValueProperty); set => SetValue(ValueProperty, value); }

    private static readonly DependencyProperty ShownProperty = DependencyProperty.Register("Shown", typeof(double), typeof(SpeedGauge),
        new FrameworkPropertyMetadata(0.0, FrameworkPropertyMetadataOptions.AffectsRender));

    public static readonly DependencyProperty CaptionProperty = DependencyProperty.Register(nameof(Caption), typeof(string), typeof(SpeedGauge),
        new FrameworkPropertyMetadata("Mbps", FrameworkPropertyMetadataOptions.AffectsRender));
    public string Caption { get => (string)GetValue(CaptionProperty); set => SetValue(CaptionProperty, value); }

    public static readonly DependencyProperty SecondaryProperty = DependencyProperty.Register(nameof(Secondary), typeof(bool), typeof(SpeedGauge),
        new FrameworkPropertyMetadata(false, FrameworkPropertyMetadataOptions.AffectsRender));
    /// <summary>Folosește a doua culoare de accent (pentru upload).</summary>
    public bool Secondary { get => (bool)GetValue(SecondaryProperty); set => SetValue(SecondaryProperty, value); }

    public SpeedGauge()
    {
        Loaded += (_, _) => Core.ThemeService.Changed += InvalidateVisual;
        Unloaded += (_, _) => Core.ThemeService.Changed -= InvalidateVisual;
    }

    private void AnimateTo(double v)
        => BeginAnimation(ShownProperty, new DoubleAnimation(Math.Max(0, v), TimeSpan.FromMilliseconds(350)) { EasingFunction = new QuadraticEase { EasingMode = EasingMode.EaseOut } });

    /// <summary>Poziția pe arc (0..1) pentru o viteză: fiecare interval între gradații ocupă o parte egală.</summary>
    private static double Frac(double v)
    {
        if (v <= 0) return 0;
        if (v >= Ticks[^1]) return 1;
        int i = 1; while (v > Ticks[i]) i++;
        double seg = 1.0 / (Ticks.Length - 1);
        return (i - 1) * seg + (v - Ticks[i - 1]) / (Ticks[i] - Ticks[i - 1]) * seg;
    }

    private const double Start = 135, Sweep = 270;

    private static Point P(Point c, double r, double deg)
    {
        double a = deg * Math.PI / 180;
        return new Point(c.X + r * Math.Cos(a), c.Y + r * Math.Sin(a));
    }

    private static Geometry Arc(Point c, double r, double from, double sweep)
    {
        if (sweep <= 0.01) return Geometry.Empty;
        var g = new StreamGeometry();
        using (var ctx = g.Open())
        {
            ctx.BeginFigure(P(c, r, from), false, false);
            ctx.ArcTo(P(c, r, from + sweep), new Size(r, r), 0, sweep > 180, SweepDirection.Clockwise, true, false);
        }
        g.Freeze();
        return g;
    }

    protected override void OnRender(DrawingContext dc)
    {
        double size = Math.Min(ActualWidth, ActualHeight);
        if (size < 40) return;
        var c = new Point(ActualWidth / 2, ActualHeight / 2 + size * 0.04);
        double thick = size * 0.075, r = size / 2 - thick / 2 - 2;
        double dpi = VisualTreeHelper.GetDpi(this).PixelsPerDip;

        string k1 = Secondary ? "Accent2Color" : "AccentColor", k2 = Secondary ? "AccentColor" : "Accent2Color";
        var a1 = TryFindResource(k1) is Color x1 ? x1 : Color.FromRgb(0x0A, 0x84, 0xFF);
        var a2 = TryFindResource(k2) is Color x2 ? x2 : Color.FromRgb(0x5E, 0x5C, 0xE6);

        dc.DrawGeometry(null, new Pen(Track, thick) { StartLineCap = PenLineCap.Round, EndLineCap = PenLineCap.Round }, Arc(c, r, Start, Sweep));

        double shown = (double)GetValue(ShownProperty);
        double f = Frac(shown);
        if (f > 0.002)
        {
            var grad = new LinearGradientBrush(a2, a1, new Point(0, 1), new Point(1, 0));
            grad.Freeze();
            dc.DrawGeometry(null, new Pen(grad, thick) { StartLineCap = PenLineCap.Round, EndLineCap = PenLineCap.Round }, Arc(c, r, Start, Sweep * f));
        }

        // gradații
        double fs = Math.Max(10, size * 0.042);
        for (int i = 0; i < Ticks.Length; i++)
        {
            double deg = Start + Sweep * i / (Ticks.Length - 1);
            var pos = P(c, r - thick * 1.55, deg);
            var ft = new FormattedText(Ticks[i].ToString(CultureInfo.InvariantCulture), CultureInfo.InvariantCulture, FlowDirection.LeftToRight, Semi, fs,
                shown >= Ticks[i] && shown > 0 ? Text : TickText, dpi);
            dc.DrawText(ft, new Point(pos.X - ft.Width / 2, pos.Y - ft.Height / 2));
        }

        // ac
        if (shown > 0)
        {
            double deg = Start + Sweep * f;
            var tip = P(c, r - thick * 2.4, deg);
            var baseL = P(c, size * 0.05, deg - 90);
            var baseR = P(c, size * 0.05, deg + 90);
            var needle = new StreamGeometry();
            using (var ctx = needle.Open()) { ctx.BeginFigure(baseL, true, true); ctx.LineTo(tip, true, true); ctx.LineTo(baseR, true, true); }
            needle.Freeze();
            var nb = new LinearGradientBrush(Color.FromArgb(0, 255, 255, 255), Color.FromArgb(0xE6, 255, 255, 255), P(new Point(0.5, 0.5), 0.5, deg + 180), P(new Point(0.5, 0.5), 0.5, deg));
            nb.Freeze();
            dc.DrawGeometry(nb, null, needle);
        }

        // valoarea
        string val = shown <= 0 ? "—" : shown >= 100 ? shown.ToString("0", CultureInfo.InvariantCulture) : shown.ToString("0.0", CultureInfo.InvariantCulture);
        var big = new FormattedText(val, CultureInfo.InvariantCulture, FlowDirection.LeftToRight, Light, size * 0.15, Text, dpi);
        double by = c.Y + r * 0.42;
        dc.DrawText(big, new Point(c.X - big.Width / 2, by - big.Height / 2));
        var cap = new FormattedText(Caption ?? "", CultureInfo.InvariantCulture, FlowDirection.LeftToRight, Semi, Math.Max(10, size * 0.045), TickText, dpi);
        dc.DrawText(cap, new Point(c.X - cap.Width / 2, by + big.Height / 2 - 2));
    }
}
