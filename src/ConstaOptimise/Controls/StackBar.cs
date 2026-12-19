using System.Collections;
using System.Windows;
using System.Windows.Media;

namespace ConstaOptimise.Controls;

/// <summary>O bucată din bară: ce fracțiune ocupă și ce culoare are.</summary>
public sealed class BarSeg
{
    public double Fraction { get; init; }
    public Brush Brush { get; init; }
}

/// <summary>Bară orizontală împărțită în segmente proporționale (ex. cum e împărțită memoria RAM), cu colțuri rotunjite.</summary>
public sealed class StackBar : FrameworkElement
{
    public static readonly DependencyProperty SegmentsProperty = DependencyProperty.Register(nameof(Segments), typeof(IEnumerable), typeof(StackBar),
        new FrameworkPropertyMetadata(null, FrameworkPropertyMetadataOptions.AffectsRender));
    public IEnumerable Segments { get => (IEnumerable)GetValue(SegmentsProperty); set => SetValue(SegmentsProperty, value); }

    public static readonly DependencyProperty RadiusProperty = DependencyProperty.Register(nameof(Radius), typeof(double), typeof(StackBar),
        new FrameworkPropertyMetadata(9.0, FrameworkPropertyMetadataOptions.AffectsRender));
    public double Radius { get => (double)GetValue(RadiusProperty); set => SetValue(RadiusProperty, value); }

    private static readonly Brush Track = Freeze(new SolidColorBrush(Color.FromArgb(0x1A, 0xFF, 0xFF, 0xFF)));
    private static readonly Pen Gap = new(Freeze(new SolidColorBrush(Color.FromArgb(0x66, 0, 0, 0))), 1.5);
    private static Brush Freeze(Brush b) { b.Freeze(); return b; }

    protected override void OnRender(DrawingContext dc)
    {
        double w = ActualWidth, h = ActualHeight;
        if (w <= 0 || h <= 0) return;
        var clip = new RectangleGeometry(new Rect(0, 0, w, h), Radius, Radius);
        dc.PushClip(clip);
        dc.DrawRectangle(Track, null, new Rect(0, 0, w, h));
        double x = 0;
        if (Segments != null)
            foreach (var o in Segments)
            {
                if (o is not BarSeg s || s.Fraction <= 0) continue;
                double sw = Math.Max(0, Math.Min(w - x, s.Fraction * w));
                if (sw < 0.5) continue;
                dc.DrawRectangle(s.Brush, null, new Rect(x, 0, sw, h));
                x += sw;
                if (x < w - 1) dc.DrawLine(Gap, new Point(x, 0), new Point(x, h));
            }
        dc.Pop();
    }
}
