using System.Globalization;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Animation;

namespace ConstaOptimise.Controls;

/// <summary>Indicator circular (270°) cu animatie si culoare dupa praguri (ex: temperatura).</summary>
public class ArcGauge : FrameworkElement
{
    private static readonly Color Warn = Color.FromRgb(0xFF, 0x9F, 0x0A);
    private static readonly Color Danger = Color.FromRgb(0xFF, 0x45, 0x3A);
    private static readonly Brush TrackBrush = Freeze(new SolidColorBrush(Color.FromArgb(0x1C, 0xFF, 0xFF, 0xFF)));
    private static readonly Brush TextBrush = Freeze(new SolidColorBrush(Color.FromRgb(0xF5, 0xF5, 0xF7)));
    private static readonly Brush MutedBrush = Freeze(new SolidColorBrush(Color.FromRgb(0x8E, 0x8E, 0x96)));

    /// <summary>Folosește a doua culoare de accent (pentru GPU), ca să se distingă de CPU.</summary>
    public static readonly DependencyProperty SecondaryProperty = Reg(nameof(Secondary), false);
    public bool Secondary { get => (bool)GetValue(SecondaryProperty); set => SetValue(SecondaryProperty, value); }

    public ArcGauge()
    {
        Loaded += (_, _) => ConstaOptimise.Core.ThemeService.Changed += InvalidateVisual;
        Unloaded += (_, _) => ConstaOptimise.Core.ThemeService.Changed -= InvalidateVisual;
    }
    private static readonly Typeface Bold = new(new FontFamily("Segoe UI Variable Display, Segoe UI"), FontStyles.Normal, FontWeights.Bold, FontStretches.Normal);
    private static readonly Typeface Semi = new(new FontFamily("Segoe UI Variable Display, Segoe UI"), FontStyles.Normal, FontWeights.SemiBold, FontStretches.Normal);

    private static T Freeze<T>(T f) where T : Freezable { f.Freeze(); return f; }

    public static readonly DependencyProperty ValueProperty = DependencyProperty.Register(
        nameof(Value), typeof(double), typeof(ArcGauge), new PropertyMetadata(double.NaN, OnValueChanged));
    public double Value { get => (double)GetValue(ValueProperty); set => SetValue(ValueProperty, value); }

    private static readonly DependencyProperty DisplayValueProperty = DependencyProperty.Register(
        "DisplayValue", typeof(double), typeof(ArcGauge), new FrameworkPropertyMetadata(double.NaN, FrameworkPropertyMetadataOptions.AffectsRender));

    public static readonly DependencyProperty MaximumProperty = Reg(nameof(Maximum), 100.0);
    public double Maximum { get => (double)GetValue(MaximumProperty); set => SetValue(MaximumProperty, value); }

    public static readonly DependencyProperty WarnAtProperty = Reg(nameof(WarnAt), double.PositiveInfinity);
    public double WarnAt { get => (double)GetValue(WarnAtProperty); set => SetValue(WarnAtProperty, value); }

    public static readonly DependencyProperty DangerAtProperty = Reg(nameof(DangerAt), double.PositiveInfinity);
    public double DangerAt { get => (double)GetValue(DangerAtProperty); set => SetValue(DangerAtProperty, value); }

    public static readonly DependencyProperty ThicknessProperty = Reg(nameof(Thickness), 10.0);
    public double Thickness { get => (double)GetValue(ThicknessProperty); set => SetValue(ThicknessProperty, value); }

    public static readonly DependencyProperty UnitProperty = Reg(nameof(Unit), "");
    public string Unit { get => (string)GetValue(UnitProperty); set => SetValue(UnitProperty, value); }

    public static readonly DependencyProperty LabelProperty = Reg(nameof(Label), "");
    public string Label { get => (string)GetValue(LabelProperty); set => SetValue(LabelProperty, value); }

    /// <summary>Culoare fixă pentru arc (ex: verde/galben/roșu după scor), în locul culorii de accent.</summary>
    public static readonly DependencyProperty FillProperty = DependencyProperty.Register(nameof(Fill), typeof(Brush), typeof(ArcGauge), new FrameworkPropertyMetadata(null, FrameworkPropertyMetadataOptions.AffectsRender));
    public Brush Fill { get => (Brush)GetValue(FillProperty); set => SetValue(FillProperty, value); }
    public static readonly DependencyProperty SubTextProperty = Reg(nameof(SubText), "");
    public string SubText { get => (string)GetValue(SubTextProperty); set => SetValue(SubTextProperty, value); }

    private static DependencyProperty Reg<T>(string name, T def) => DependencyProperty.Register(
        name, typeof(T), typeof(ArcGauge), new FrameworkPropertyMetadata(def, FrameworkPropertyMetadataOptions.AffectsRender));

    private static void OnValueChanged(DependencyObject d, DependencyPropertyChangedEventArgs e)
    {
        var g = (ArcGauge)d;
        double v = (double)e.NewValue;
        double cur = (double)g.GetValue(DisplayValueProperty);
        if (double.IsNaN(v) || double.IsNaN(cur))
        {
            g.BeginAnimation(DisplayValueProperty, null);
            g.SetValue(DisplayValueProperty, v);
            return;
        }
        var anim = new DoubleAnimation(cur, v, TimeSpan.FromMilliseconds(600))
        {
            EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut },
        };
        g.BeginAnimation(DisplayValueProperty, anim, HandoffBehavior.SnapshotAndReplace);
    }

    private static Point P(Point c, double r, double deg)
    {
        double a = deg * Math.PI / 180;
        return new Point(c.X + r * Math.Cos(a), c.Y + r * Math.Sin(a));
    }

    private static Geometry Arc(Point c, double r, double from, double sweep)
    {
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
        if (size < 20) return;
        double t = Thickness;
        var c = new Point(ActualWidth / 2, ActualHeight / 2);
        double r = size / 2 - t / 2 - 6;
        const double start = 135, total = 270;

        var track = new Pen(TrackBrush, t) { StartLineCap = PenLineCap.Round, EndLineCap = PenLineCap.Round };
        dc.DrawGeometry(null, track, Arc(c, r, start, total));

        double val = (double)GetValue(DisplayValueProperty);
        double real = Value;
        if (!double.IsNaN(val) && Maximum > 0)
        {
            double frac = Math.Clamp(val / Maximum, 0, 1);
            if (frac > 0.003)
            {
                Brush b;
                if (Fill is SolidColorBrush fc) b = new LinearGradientBrush(fc.Color, Color.FromRgb((byte)Math.Min(255, fc.Color.R + 50), (byte)Math.Min(255, fc.Color.G + 50), (byte)Math.Min(255, fc.Color.B + 50)), new Point(0, 1), new Point(1, 0));
                else if (real >= DangerAt) b = new SolidColorBrush(Danger);
                else if (real >= WarnAt) b = new SolidColorBrush(Warn);
                else
                {
                    var a1 = Secondary ? ConstaOptimise.Core.ThemeService.Accent2 : ConstaOptimise.Core.ThemeService.Accent;
                    var a2 = Color.FromRgb((byte)Math.Min(255, a1.R + 60), (byte)Math.Min(255, a1.G + 60), (byte)Math.Min(255, a1.B + 60));
                    b = new LinearGradientBrush(a1, a2, new Point(0, 1), new Point(1, 0));
                }
                b.Freeze();

                var geo = Arc(c, r, start, total * frac);
                var glowBrush = b.CloneCurrentValue(); glowBrush.Opacity = 0.14;
                dc.DrawGeometry(null, new Pen(glowBrush, t + 8) { StartLineCap = PenLineCap.Round, EndLineCap = PenLineCap.Round }, geo);
                dc.DrawGeometry(null, new Pen(b, t) { StartLineCap = PenLineCap.Round, EndLineCap = PenLineCap.Round }, geo);
            }
        }

        double dpi = VisualTreeHelper.GetDpi(this).PixelsPerDip;
        string main = double.IsNaN(val) ? "—" : val.ToString("0", CultureInfo.InvariantCulture);
        var ftMain = new FormattedText(main, CultureInfo.CurrentUICulture, FlowDirection.LeftToRight, Bold, size * 0.22, TextBrush, dpi);
        var ftUnit = new FormattedText(double.IsNaN(val) ? "" : Unit ?? "", CultureInfo.CurrentUICulture, FlowDirection.LeftToRight, Semi, size * 0.1, MutedBrush, dpi);
        double w = ftMain.Width + ftUnit.Width + 2;
        double y = c.Y - ftMain.Height / 2 - size * 0.04;
        dc.DrawText(ftMain, new Point(c.X - w / 2, y));
        dc.DrawText(ftUnit, new Point(c.X - w / 2 + ftMain.Width + 2, y + ftMain.Height - ftUnit.Height - size * 0.025));

        if (!string.IsNullOrEmpty(Label))
        {
            var ftLabel = new FormattedText(Label.ToUpperInvariant(), CultureInfo.CurrentUICulture, FlowDirection.LeftToRight, Semi, Math.Max(9, size * 0.065), MutedBrush, dpi);
            dc.DrawText(ftLabel, new Point(c.X - ftLabel.Width / 2, y + ftMain.Height));
        }
        if (!string.IsNullOrEmpty(SubText))
        {
            var ftSub = new FormattedText(SubText, CultureInfo.CurrentUICulture, FlowDirection.LeftToRight, Semi, Math.Max(10, size * 0.07), TextBrush, dpi);
            dc.DrawText(ftSub, new Point(c.X - ftSub.Width / 2, c.Y + r * 0.72));
        }
    }
}
