using System.Windows;
using System.Windows.Media;

namespace ConstaOptimise.Controls;

/// <summary>Grafic mic de istoric (ultimele 60 de secunde).</summary>
public class Sparkline : FrameworkElement
{
    public static readonly DependencyProperty ValuesProperty = DependencyProperty.Register(
        nameof(Values), typeof(System.Collections.Generic.IReadOnlyList<double>), typeof(Sparkline), new FrameworkPropertyMetadata(null, FrameworkPropertyMetadataOptions.AffectsRender));
    public System.Collections.Generic.IReadOnlyList<double> Values { get => (System.Collections.Generic.IReadOnlyList<double>)GetValue(ValuesProperty); set => SetValue(ValuesProperty, value); }

    public static readonly DependencyProperty MaximumProperty = DependencyProperty.Register(
        nameof(Maximum), typeof(double), typeof(Sparkline), new FrameworkPropertyMetadata(100.0, FrameworkPropertyMetadataOptions.AffectsRender));
    public double Maximum { get => (double)GetValue(MaximumProperty); set => SetValue(MaximumProperty, value); }

    public static readonly DependencyProperty ColorProperty = DependencyProperty.Register(
        nameof(Color), typeof(Color), typeof(Sparkline), new FrameworkPropertyMetadata(Color.FromRgb(0x00, 0xE5, 0xFF), FrameworkPropertyMetadataOptions.AffectsRender));
    public Color Color { get => (Color)GetValue(ColorProperty); set => SetValue(ColorProperty, value); }

    public static readonly DependencyProperty CapacityProperty = DependencyProperty.Register(
        nameof(Capacity), typeof(int), typeof(Sparkline), new FrameworkPropertyMetadata(60, FrameworkPropertyMetadataOptions.AffectsRender));
    public int Capacity { get => (int)GetValue(CapacityProperty); set => SetValue(CapacityProperty, value); }

    public static readonly DependencyProperty SecondaryProperty = DependencyProperty.Register(
        nameof(Secondary), typeof(bool), typeof(Sparkline), new FrameworkPropertyMetadata(false, FrameworkPropertyMetadataOptions.AffectsRender));
    /// <summary>Dacă e setat, ignoră Color și folosește accentul temei (Secondary = a doua culoare).</summary>
    public bool Secondary { get => (bool)GetValue(SecondaryProperty); set => SetValue(SecondaryProperty, value); }

    public static readonly DependencyProperty UseThemeProperty = DependencyProperty.Register(
        nameof(UseTheme), typeof(bool), typeof(Sparkline), new FrameworkPropertyMetadata(true, FrameworkPropertyMetadataOptions.AffectsRender));
    public bool UseTheme { get => (bool)GetValue(UseThemeProperty); set => SetValue(UseThemeProperty, value); }

    public Sparkline()
    {
        Loaded += (_, _) => ConstaOptimise.Core.ThemeService.Changed += InvalidateVisual;
        Unloaded += (_, _) => ConstaOptimise.Core.ThemeService.Changed -= InvalidateVisual;
    }

    private static readonly Pen GridPen = CreateGridPen();
    private static Pen CreateGridPen()
    {
        var p = new Pen(new SolidColorBrush(Color.FromArgb(0x10, 0xFF, 0xFF, 0xFF)), 1) { DashStyle = new DashStyle(new double[] { 3, 4 }, 0) };
        p.Freeze();
        return p;
    }

    protected override void OnRender(DrawingContext dc)
    {
        double w = ActualWidth, h = ActualHeight;
        if (w < 4 || h < 4) return;
        dc.DrawRectangle(Brushes.Transparent, null, new Rect(0, 0, w, h));
        for (int i = 1; i < 4; i++) dc.DrawLine(GridPen, new Point(0, h * i / 4), new Point(w, h * i / 4));

        var v = Values;
        if (v == null || v.Count < 2) return;
        double max = Maximum > 0 ? Maximum : Math.Max(1, v.Max());
        int cap = Math.Max(Capacity, v.Count);
        double step = w / (cap - 1);
        double x0 = w - step * (v.Count - 1);

        Point Pt(int i) => new(x0 + i * step, h - Math.Clamp(v[i] / max, 0, 1) * (h - 2) - 1);

        var line = new StreamGeometry();
        using (var ctx = line.Open())
        {
            ctx.BeginFigure(Pt(0), false, false);
            for (int i = 1; i < v.Count; i++) ctx.LineTo(Pt(i), true, true);
        }
        line.Freeze();

        var fill = new StreamGeometry();
        using (var ctx = fill.Open())
        {
            ctx.BeginFigure(new Point(x0, h), true, true);
            for (int i = 0; i < v.Count; i++) ctx.LineTo(Pt(i), true, true);
            ctx.LineTo(new Point(w, h), true, true);
        }
        fill.Freeze();

        var c = UseTheme ? (Secondary ? ConstaOptimise.Core.ThemeService.Accent2 : ConstaOptimise.Core.ThemeService.Accent) : Color;
        var fillBrush = new LinearGradientBrush(Color.FromArgb(0x55, c.R, c.G, c.B), Color.FromArgb(0x00, c.R, c.G, c.B), 90);
        fillBrush.Freeze();
        var pen = new Pen(new SolidColorBrush(c), 2) { LineJoin = PenLineJoin.Round };
        pen.Freeze();

        dc.DrawGeometry(fillBrush, null, fill);
        dc.DrawGeometry(null, pen, line);
        var last = Pt(v.Count - 1);
        dc.DrawEllipse(new SolidColorBrush(c), null, last, 3.5, 3.5);
    }
}
