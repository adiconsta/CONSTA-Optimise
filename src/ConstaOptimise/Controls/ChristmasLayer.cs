using System.Windows;
using System.Windows.Media;
using ConstaOptimise.Core;

namespace ConstaOptimise.Controls;

/// <summary>
/// Stratul de Crăciun: ninsoare cu fulgi în trei planuri (paralaxă + vânt), o ghirlandă de beculețe care
/// pâlpâie sus, nămeți de zăpadă jos și o strălucire caldă. Nu primește clicuri (IsHitTestVisible=false)
/// și se oprește singur când fereastra e ascunsă, ca să nu consume procesor.
/// </summary>
public class ChristmasLayer : FrameworkElement
{
    private struct Flake { public double X, Y, R, Speed, Phase, Sway, Alpha; public int Layer; }

    private readonly Random _rnd = new(7);
    private Flake[] _flakes = Array.Empty<Flake>();
    private TimeSpan _last;
    private double _t, _wind;
    private bool _running;

    private static readonly Color[] Bulbs =
    {
        Color.FromRgb(0xFF, 0x45, 0x3A), Color.FromRgb(0xFF, 0xD6, 0x0A), Color.FromRgb(0x30, 0xD1, 0x58),
        Color.FromRgb(0x0A, 0x84, 0xFF), Color.FromRgb(0xFF, 0x9F, 0x0A), Color.FromRgb(0xBF, 0x5A, 0xF2),
    };
    private static readonly Pen WirePen = Fz(new Pen(new SolidColorBrush(Color.FromArgb(0xAA, 0x1E, 0x3A, 0x22)), 1.6));

    public ChristmasLayer()
    {
        IsHitTestVisible = false;
        SnapsToDevicePixels = false;
        IsVisibleChanged += (_, _) => Toggle();
        Loaded += (_, _) => Toggle();
        Unloaded += (_, _) => Stop();
        SizeChanged += (_, _) => Seed();
    }

    private static T Fz<T>(T f) where T : Freezable { f.Freeze(); return f; }

    private void Toggle() { if (IsVisible && IsLoaded) Start(); else Stop(); }
    private void Start() { if (_running) return; _running = true; _last = TimeSpan.Zero; Seed(); CompositionTarget.Rendering += OnFrame; }
    private void Stop() { if (!_running) return; _running = false; CompositionTarget.Rendering -= OnFrame; }

    private void Seed()
    {
        double w = Math.Max(ActualWidth, 1), h = Math.Max(ActualHeight, 1);
        int n = (int)Math.Clamp(w * h / 9000, 60, 220);
        _flakes = new Flake[n];
        for (int i = 0; i < n; i++) _flakes[i] = NewFlake(w, h, _rnd.NextDouble() * h);
    }

    private Flake NewFlake(double w, double h, double y)
    {
        int layer = _rnd.NextDouble() < 0.55 ? 0 : _rnd.NextDouble() < 0.7 ? 1 : 2; // departe / mijloc / aproape
        return new Flake
        {
            Layer = layer,
            X = _rnd.NextDouble() * w, Y = y,
            R = layer switch { 0 => 0.9 + _rnd.NextDouble() * 0.9, 1 => 1.7 + _rnd.NextDouble() * 1.2, _ => 2.8 + _rnd.NextDouble() * 1.8 },
            Speed = layer switch { 0 => 18 + _rnd.NextDouble() * 14, 1 => 34 + _rnd.NextDouble() * 18, _ => 58 + _rnd.NextDouble() * 26 },
            Phase = _rnd.NextDouble() * Math.PI * 2,
            Sway = 8 + _rnd.NextDouble() * 22,
            Alpha = layer switch { 0 => 0.35, 1 => 0.6, _ => 0.85 } * (0.7 + _rnd.NextDouble() * 0.3),
        };
    }

    private void OnFrame(object s, EventArgs e)
    {
        var now = ((RenderingEventArgs)e).RenderingTime;
        if (_last == TimeSpan.Zero) { _last = now; return; }
        double dt = (now - _last).TotalSeconds;
        if (dt < 1 / 40.0) return; // ~40 fps ajung pentru zăpadă și economisesc procesorul
        _last = now;
        dt = Math.Min(dt, 0.1);
        _t += dt;
        _wind = Math.Sin(_t * 0.23) * 14 + Math.Sin(_t * 0.07) * 10;

        double w = ActualWidth, h = ActualHeight;
        for (int i = 0; i < _flakes.Length; i++)
        {
            ref var f = ref _flakes[i];
            f.Y += f.Speed * dt;
            f.X += (_wind * (0.4 + f.Layer * 0.3)) * dt;
            if (f.Y > h + 6) f = NewFlake(w, h, -6);
            if (f.X < -10) f.X += w + 20; else if (f.X > w + 10) f.X -= w + 20;
        }
        InvalidateVisual();
    }

    protected override void OnRender(DrawingContext dc)
    {
        double w = ActualWidth, h = ActualHeight;
        if (w < 10 || h < 10) return;

        // strălucire caldă jos, ca de la un șemineu
        var glow = new RadialGradientBrush(Color.FromArgb(0x30, 0xFF, 0x7A, 0x3A), Colors.Transparent) { Center = new Point(0.5, 1.05), GradientOrigin = new Point(0.5, 1.05), RadiusX = 0.7, RadiusY = 0.45 };
        dc.DrawRectangle(glow, null, new Rect(0, 0, w, h));

        // fulgii
        foreach (var f in _flakes)
        {
            double x = f.X + Math.Sin(_t * 0.9 + f.Phase) * f.Sway * (0.5 + f.Layer * 0.25);
            byte a = (byte)(255 * f.Alpha);
            var b = new SolidColorBrush(Color.FromArgb(a, 0xFF, 0xFF, 0xFF));
            dc.DrawEllipse(b, null, new Point(x, f.Y), f.R, f.R);
            if (f.Layer == 2) // fulgii apropiați au un halou moale
                dc.DrawEllipse(new SolidColorBrush(Color.FromArgb((byte)(a / 6), 0xFF, 0xFF, 0xFF)), null, new Point(x, f.Y), f.R * 2.4, f.R * 2.4);
        }

        DrawGarland(dc, w);
        DrawDrifts(dc, w, h);
    }

    /// <summary>Ghirlandă în arce, cu beculețe colorate care pâlpâie pe rând.</summary>
    private void DrawGarland(DrawingContext dc, double fullW)
    {
        const double span = 120, sag = 16, top = 2;
        double w = Math.Max(0, fullW - 190); // lăsăm liber colțul cu butoanele ferestrei
        int arcs = (int)Math.Floor(w / span);
        var geo = new StreamGeometry();
        using (var g = geo.Open())
        {
            g.BeginFigure(new Point(0, top), false, false);
            for (int i = 0; i < arcs; i++)
                g.QuadraticBezierTo(new Point(i * span + span / 2, top + sag * 2), new Point((i + 1) * span, top), true, true);
        }
        geo.Freeze();
        dc.DrawGeometry(null, WirePen, geo);

        int idx = 0;
        for (int i = 0; i < arcs; i++)
            for (int k = 1; k <= 5; k++, idx++)
            {
                double u = k / 6.0;
                double x = i * span + u * span;
                double y = top + 2 * u * (1 - u) * sag * 2 + 4; // punct pe curba Bézier
                var c = Bulbs[idx % Bulbs.Length];
                double pulse = 0.55 + 0.45 * Math.Sin(_t * 2.6 + idx * 1.7);
                byte ga = (byte)(70 * pulse);
                dc.DrawEllipse(new SolidColorBrush(Color.FromArgb(ga, c.R, c.G, c.B)), null, new Point(x, y + 3), 9, 9);
                dc.DrawRectangle(new SolidColorBrush(Color.FromRgb(0x55, 0x5E, 0x55)), null, new Rect(x - 1.8, y - 2.5, 3.6, 3));
                dc.DrawEllipse(new SolidColorBrush(Color.FromArgb((byte)(150 + 105 * pulse), c.R, c.G, c.B)), null, new Point(x, y + 3.5), 3.2, 4.4);
                dc.DrawEllipse(new SolidColorBrush(Color.FromArgb(0xB0, 0xFF, 0xFF, 0xFF)), null, new Point(x - 1, y + 2), 0.9, 1.2);
            }
    }

    /// <summary>Nămeți moi de-a lungul marginii de jos.</summary>
    private static void DrawDrifts(DrawingContext dc, double w, double h)
    {
        var geo = new StreamGeometry();
        using (var g = geo.Open())
        {
            g.BeginFigure(new Point(0, h), true, true);
            g.LineTo(new Point(0, h - 14), true, true);
            double x = 0; int i = 0;
            while (x < w)
            {
                double step = 140 + (i % 3) * 60;
                double peak = 10 + (i * 37 % 4) * 5;
                g.BezierTo(new Point(x + step * 0.3, h - 14 - peak), new Point(x + step * 0.7, h - 14 - peak), new Point(x + step, h - 12 - (i % 2) * 4), true, true);
                x += step; i++;
            }
            g.LineTo(new Point(w, h), true, true);
        }
        geo.Freeze();
        var snow = new LinearGradientBrush(Color.FromArgb(0xF0, 0xF4, 0xF8, 0xFF), Color.FromArgb(0xC8, 0xD8, 0xE6, 0xF5), 90);
        dc.DrawGeometry(snow, new Pen(new SolidColorBrush(Color.FromArgb(0x80, 0xFF, 0xFF, 0xFF)), 1), geo);
    }
}

/// <summary>Căciula lui Moș Crăciun, desenată vectorial, pusă peste logo.</summary>
public class SantaHat : FrameworkElement
{
    public SantaHat() { IsHitTestVisible = false; Width = 32; Height = 26; }

    protected override void OnRender(DrawingContext dc)
    {
        dc.PushTransform(new ScaleTransform(32 / 30.0, 26 / 24.0));
        var red = new LinearGradientBrush(Color.FromRgb(0xFF, 0x4D, 0x5A), Color.FromRgb(0xC4, 0x1A, 0x2C), 90);
        var white = new SolidColorBrush(Color.FromRgb(0xFF, 0xFF, 0xFF));
        // umbră ușoară, ca să se vadă și pe logo-ul închis la culoare
        dc.DrawGeometry(new SolidColorBrush(Color.FromArgb(0x55, 0, 0, 0)), null, Geometry.Parse("M 4,20 C 7,8 15,3 23,6 C 27,8 29,12 29,16 L 26,20 Z"));
        // conul căciulii, aplecat spre dreapta
        var cone = Geometry.Parse("M 3,18 C 6,6 14,1 22,4 C 26,6 28,10 28,14 C 24,10 20,10 18,12 C 21,13 24,16 25,18 Z");
        dc.DrawGeometry(red, null, cone);
        // borul alb
        dc.DrawRoundedRectangle(white, null, new Rect(0, 16, 26, 7), 3.5, 3.5);
        // ciucurele
        dc.DrawEllipse(white, null, new Point(27.5, 15), 3.2, 3.2);
        dc.Pop();
    }
}

/// <summary>Arată stratul de Crăciun doar când tema e activă.</summary>
public static class SeasonalBinding
{
    public static void Attach(UIElement el)
    {
        void Upd() => el.Visibility = SeasonalTheme.Active ? Visibility.Visible : Visibility.Collapsed;
        Upd();
        SeasonalTheme.Changed += () => el.Dispatcher.InvokeAsync(Upd);
    }
}
