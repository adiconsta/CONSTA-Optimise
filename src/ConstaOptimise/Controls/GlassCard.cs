using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;

namespace ConstaOptimise.Controls;

/// <summary>
/// Card „liquid glass”: umplere translucidă, margine luminoasă sus, reflexie care urmărește cursorul,
/// ridicare ușoară la hover și apariție animată (în cascadă față de cardurile vecine).
/// </summary>
public class GlassCard : ContentControl
{
    public static readonly DependencyProperty CornerRadiusProperty = DependencyProperty.Register(
        nameof(CornerRadius), typeof(CornerRadius), typeof(GlassCard), new PropertyMetadata(new CornerRadius(20)));
    public CornerRadius CornerRadius { get => (CornerRadius)GetValue(CornerRadiusProperty); set => SetValue(CornerRadiusProperty, value); }

    public static readonly DependencyProperty HoverLiftProperty = DependencyProperty.Register(
        nameof(HoverLift), typeof(bool), typeof(GlassCard), new PropertyMetadata(false));
    public bool HoverLift { get => (bool)GetValue(HoverLiftProperty); set => SetValue(HoverLiftProperty, value); }

    public static readonly DependencyProperty TintProperty = DependencyProperty.Register(
        nameof(Tint), typeof(Brush), typeof(GlassCard), new PropertyMetadata(null));
    public Brush Tint { get => (Brush)GetValue(TintProperty); set => SetValue(TintProperty, value); }

    private readonly RadialGradientBrush _sheen;
    public Brush Sheen => _sheen;
    private readonly TranslateTransform _shift = new();
    private bool _shown;

    public GlassCard()
    {
        Padding = new Thickness(20);
        Focusable = false;
        _sheen = new RadialGradientBrush
        {
            RadiusX = 0.9, RadiusY = 1.1, Center = new Point(0.25, 0), GradientOrigin = new Point(0.25, 0),
            GradientStops = { new GradientStop(Color.FromArgb(0x24, 255, 255, 255), 0), new GradientStop(Color.FromArgb(0, 255, 255, 255), 1) },
        };
        RenderTransform = _shift;
        Opacity = 0;
        Loaded += OnLoaded;
        MouseMove += OnMove;
        MouseEnter += (_, _) => { if (HoverLift) Lift(-3); };
        MouseLeave += (_, _) =>
        {
            if (HoverLift) Lift(0);
            Animate(_sheen, RadialGradientBrush.CenterProperty, new Point(0.25, 0));
            Animate(_sheen, RadialGradientBrush.GradientOriginProperty, new Point(0.25, 0));
        };
        Template = BuildTemplate();
    }

    private ControlTemplate BuildTemplate()
    {
        var t = new ControlTemplate(typeof(GlassCard));
        var outer = new FrameworkElementFactory(typeof(Border));
        outer.SetValue(Border.BackgroundProperty, Application.Current.FindResource("GlassFill"));
        outer.SetValue(Border.BorderBrushProperty, Application.Current.FindResource("GlassRim"));
        outer.SetValue(Border.BorderThicknessProperty, new Thickness(1));
        outer.SetBinding(Border.CornerRadiusProperty, new System.Windows.Data.Binding(nameof(CornerRadius)) { RelativeSource = System.Windows.Data.RelativeSource.TemplatedParent });

        var grid = new FrameworkElementFactory(typeof(Grid));
        var tint = new FrameworkElementFactory(typeof(Border));
        tint.SetBinding(Border.BackgroundProperty, new System.Windows.Data.Binding(nameof(Tint)) { RelativeSource = System.Windows.Data.RelativeSource.TemplatedParent });
        tint.SetBinding(Border.CornerRadiusProperty, new System.Windows.Data.Binding(nameof(CornerRadius)) { RelativeSource = System.Windows.Data.RelativeSource.TemplatedParent });
        var sheen = new FrameworkElementFactory(typeof(Border));
        // Legat prin binding: o valoare pusă direct în template ar fi înghețată (frozen) și n-ar mai putea fi animată.
        sheen.SetBinding(Border.BackgroundProperty, new System.Windows.Data.Binding(nameof(Sheen)) { RelativeSource = System.Windows.Data.RelativeSource.TemplatedParent });
        sheen.SetValue(UIElement.IsHitTestVisibleProperty, false);
        sheen.SetBinding(Border.CornerRadiusProperty, new System.Windows.Data.Binding(nameof(CornerRadius)) { RelativeSource = System.Windows.Data.RelativeSource.TemplatedParent });
        var cp = new FrameworkElementFactory(typeof(ContentPresenter));
        cp.SetBinding(ContentPresenter.MarginProperty, new System.Windows.Data.Binding(nameof(Padding)) { RelativeSource = System.Windows.Data.RelativeSource.TemplatedParent });

        grid.AppendChild(tint);
        grid.AppendChild(sheen);
        grid.AppendChild(cp);
        outer.AppendChild(grid);
        t.VisualTree = outer;
        return t;
    }

    private void OnLoaded(object sender, RoutedEventArgs e)
    {
        if (_shown) { Opacity = 1; return; }
        _shown = true;
        int index = 0;
        if (VisualTreeHelper.GetParent(this) is Panel p) index = Math.Max(0, p.Children.IndexOf(this));
        else if (VisualTreeHelper.GetParent(this) is ContentPresenter c && VisualTreeHelper.GetParent(c) is Panel p2) index = Math.Max(0, p2.Children.IndexOf(c));
        var delay = TimeSpan.FromMilliseconds(Math.Min(index, 10) * 45);
        var ease = new CubicEase { EasingMode = EasingMode.EaseOut };
        BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(420)) { BeginTime = delay, EasingFunction = ease });
        _shift.BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(14, 0, TimeSpan.FromMilliseconds(520)) { BeginTime = delay, EasingFunction = ease });
    }

    private void OnMove(object sender, MouseEventArgs e)
    {
        if (ActualWidth < 1 || ActualHeight < 1) return;
        var pos = e.GetPosition(this);
        var pt = new Point(pos.X / ActualWidth, pos.Y / ActualHeight);
        _sheen.BeginAnimation(RadialGradientBrush.CenterProperty, null);
        _sheen.BeginAnimation(RadialGradientBrush.GradientOriginProperty, null);
        _sheen.Center = pt;
        _sheen.GradientOrigin = pt;
    }

    private void Lift(double y)
        => _shift.BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(y, TimeSpan.FromMilliseconds(260)) { EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut } });

    private static void Animate(Animatable target, DependencyProperty prop, Point to)
        => target.BeginAnimation(prop, new PointAnimation(to, TimeSpan.FromMilliseconds(500)) { EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut } });
}
