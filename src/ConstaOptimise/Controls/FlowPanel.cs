using System.Windows;
using System.Windows.Controls;

namespace ConstaOptimise.Controls;

/// <summary>
/// Grilă cu N coloane în care fiecare copil ocupă 1..N coloane (proprietatea atașată Span).
/// Rândurile au înălțimea celui mai înalt element. Folosit pentru dashboard-ul editabil.
/// </summary>
public class FlowPanel : Panel
{
    public static readonly DependencyProperty ColumnsProperty = DependencyProperty.Register(
        nameof(Columns), typeof(int), typeof(FlowPanel), new FrameworkPropertyMetadata(4, FrameworkPropertyMetadataOptions.AffectsMeasure));
    public int Columns { get => (int)GetValue(ColumnsProperty); set => SetValue(ColumnsProperty, value); }

    public static readonly DependencyProperty GapProperty = DependencyProperty.Register(
        nameof(Gap), typeof(double), typeof(FlowPanel), new FrameworkPropertyMetadata(16.0, FrameworkPropertyMetadataOptions.AffectsMeasure));
    public double Gap { get => (double)GetValue(GapProperty); set => SetValue(GapProperty, value); }

    public static readonly DependencyProperty SpanProperty = DependencyProperty.RegisterAttached(
        "Span", typeof(int), typeof(FlowPanel), new FrameworkPropertyMetadata(1, FrameworkPropertyMetadataOptions.AffectsParentMeasure));
    public static int GetSpan(DependencyObject o) => (int)o.GetValue(SpanProperty);
    public static void SetSpan(DependencyObject o, int v) => o.SetValue(SpanProperty, v);

    private int SpanOf(UIElement c)
    {
        int s = GetSpan(c);
        if (s <= 1 && c is ContentPresenter cp && cp.Content is DependencyObject d) s = GetSpan(d);
        if (s <= 1 && c is FrameworkElement fe && VisualChildCount(fe) > 0 && System.Windows.Media.VisualTreeHelper.GetChild(fe, 0) is DependencyObject first) s = Math.Max(s, GetSpan(first));
        return Math.Clamp(s, 1, Columns);
    }

    private static int VisualChildCount(DependencyObject o) => System.Windows.Media.VisualTreeHelper.GetChildrenCount(o);

    private List<(UIElement el, int row, int col, int span)> Layout()
    {
        var list = new List<(UIElement, int, int, int)>();
        int row = 0, col = 0;
        foreach (UIElement c in InternalChildren)
        {
            if (c.Visibility == Visibility.Collapsed) continue;
            int s = SpanOf(c);
            if (col + s > Columns) { row++; col = 0; }
            list.Add((c, row, col, s));
            col += s;
            if (col >= Columns) { row++; col = 0; }
        }
        return list;
    }

    protected override Size MeasureOverride(Size available)
    {
        double w = double.IsInfinity(available.Width) ? 1200 : available.Width;
        double colW = (w - Gap * (Columns - 1)) / Columns;
        var heights = new Dictionary<int, double>();
        foreach (var (el, row, _, span) in Layout())
        {
            el.Measure(new Size(colW * span + Gap * (span - 1), double.PositiveInfinity));
            heights[row] = Math.Max(heights.GetValueOrDefault(row), el.DesiredSize.Height);
        }
        foreach (UIElement c in InternalChildren) if (c.Visibility == Visibility.Collapsed) c.Measure(new Size(0, 0));
        double h = heights.Values.Sum() + Gap * Math.Max(0, heights.Count - 1);
        return new Size(w, h);
    }

    protected override Size ArrangeOverride(Size final)
    {
        double colW = (final.Width - Gap * (Columns - 1)) / Columns;
        var layout = Layout();
        var heights = new Dictionary<int, double>();
        foreach (var (el, row, _, _) in layout) heights[row] = Math.Max(heights.GetValueOrDefault(row), el.DesiredSize.Height);
        var tops = new Dictionary<int, double>(); double y = 0;
        foreach (var r in heights.Keys.OrderBy(k => k)) { tops[r] = y; y += heights[r] + Gap; }
        foreach (var (el, row, col, span) in layout)
            el.Arrange(new Rect(col * (colW + Gap), tops[row], colW * span + Gap * (span - 1), heights[row]));
        return final;
    }
}
