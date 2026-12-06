using System.Windows;
using System.Windows.Media;

namespace ConstaOptimise.Core;

/// <summary>Culoarea de accent aleasă de utilizator. Toate elementele folosesc DynamicResource, deci se schimbă live.</summary>
public static class ThemeService
{
    public static readonly (string Key, string Hex)[] Accents =
    {
        ("accent.blue", "#0A84FF"), ("accent.indigo", "#5E5CE6"), ("accent.purple", "#BF5AF2"), ("accent.pink", "#FF375F"),
        ("accent.red", "#FF453A"), ("accent.orange", "#FF9F0A"), ("accent.green", "#30D158"), ("accent.teal", "#40C8E0"),
    };

    public static event Action Changed;
    public static Color Accent { get; private set; } = Color.FromRgb(0x0A, 0x84, 0xFF);
    public static Color Accent2 { get; private set; } = Color.FromRgb(0x5E, 0x5C, 0xE6);

    private static Color Mix(Color a, Color b, double t)
        => Color.FromRgb((byte)(a.R + (b.R - a.R) * t), (byte)(a.G + (b.G - a.G) * t), (byte)(a.B + (b.B - a.B) * t));

    private static T Fz<T>(T f) where T : Freezable { f.Freeze(); return f; }

    /// <summary>Două culori fixe (pentru tema de sărbători). Nu se salvează ca alegerea utilizatorului.</summary>
    public static void ApplyPair(string hex1, string hex2)
    {
        var c = (Color)ColorConverter.ConvertFromString(hex1);
        var c2 = (Color)ColorConverter.ConvertFromString(hex2);
        Set(c, c2);
        Changed?.Invoke();
    }

    public static void Apply(string hex, bool save = true)
    {
        Color c;
        try { c = (Color)ColorConverter.ConvertFromString(hex); } catch { c = Color.FromRgb(0x0A, 0x84, 0xFF); hex = "#0A84FF"; }
        // a doua culoare: rotim spre violet/albastru pentru un gradient subtil
        Color c2 = Mix(c, Color.FromRgb(0x5E, 0x5C, 0xE6), 0.45);
        if (Math.Abs(c.R - c2.R) + Math.Abs(c.G - c2.G) + Math.Abs(c.B - c2.B) < 60) c2 = Mix(c, Colors.White, 0.35);
        Set(c, c2);
        if (save) { Settings.Current.Accent = hex; Settings.Save(); }
        Changed?.Invoke();
    }

    private static void Set(Color c, Color c2)
    {
        Accent = c; Accent2 = c2;

        var r = Application.Current.Resources;
        r["AccentColor"] = c;
        r["Accent2Color"] = c2;
        r["AccentBrush"] = Fz(new SolidColorBrush(c));
        r["Accent2Brush"] = Fz(new SolidColorBrush(c2));
        r["AccentSoftBrush"] = Fz(new SolidColorBrush(Color.FromArgb(0x2E, c.R, c.G, c.B)));
        r["AccentGlowBrush"] = Fz(new SolidColorBrush(Color.FromArgb(0x66, c.R, c.G, c.B)));
        r["AccentGradient"] = Fz(new LinearGradientBrush(c, c2, new Point(0, 0), new Point(1, 1)));
        r["AccentTextBrush"] = Fz(new SolidColorBrush(Mix(c, Colors.White, 0.3)));
    }
}
