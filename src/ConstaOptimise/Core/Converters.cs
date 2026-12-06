using System.Globalization;
using System.Windows;
using System.Windows.Data;

namespace ConstaOptimise.Core;

public sealed class BoolToVisibility : IValueConverter
{
    public bool Invert { get; set; }
    public object Convert(object value, Type targetType, object parameter, CultureInfo culture)
    {
        bool b = value is bool v && v;
        if (Invert) b = !b;
        return b ? Visibility.Visible : Visibility.Collapsed;
    }
    public object ConvertBack(object value, Type targetType, object parameter, CultureInfo culture) => throw new NotSupportedException();
}

public sealed class EmptyToCollapsed : IValueConverter
{
    public object Convert(object value, Type targetType, object parameter, CultureInfo culture)
        => value == null || (value is string s && string.IsNullOrWhiteSpace(s)) ? Visibility.Collapsed : Visibility.Visible;
    public object ConvertBack(object value, Type targetType, object parameter, CultureInfo culture) => throw new NotSupportedException();
}

/// <summary>Bool -> brush (ex: disc aproape plin = rosu).</summary>
public sealed class BoolToBrush : IValueConverter
{
    public object TrueBrush { get; set; }
    public object FalseBrush { get; set; }
    public object Convert(object value, Type targetType, object parameter, CultureInfo culture)
        => value is bool b && b ? TrueBrush : FalseBrush;
    public object ConvertBack(object value, Type targetType, object parameter, CultureInfo culture) => throw new NotSupportedException();
}

/// <summary>"ok" / "warn" / "bad" → culoare (Soft = fundal translucid).</summary>
public sealed class LevelToBrush : IValueConverter
{
    public bool Soft { get; set; }
    public object Convert(object value, Type targetType, object parameter, CultureInfo culture)
    {
        string l = value as string;
        if (l == "info") return Application.Current.FindResource(Soft ? "AccentSoftBrush" : "AccentTextBrush");
        string key = l == "bad" || l == "high" ? "Danger" : l == "warn" || l == "medium" ? "Warning" : "Success";
        return Application.Current.FindResource(key + (Soft ? "SoftBrush" : "Brush"));
    }
    public object ConvertBack(object value, Type targetType, object parameter, CultureInfo culture) => throw new NotSupportedException();
}

/// <summary>Inversează un bool (pentru IsChecked).</summary>
public sealed class InvertBool : IValueConverter
{
    public object Convert(object value, Type targetType, object parameter, CultureInfo culture) => !(value is bool b && b);
    public object ConvertBack(object value, Type targetType, object parameter, CultureInfo culture) => !(value is bool b && b);
}

/// <summary>Lățime = fracție (0..1) × lățimea disponibilă (pentru barele de progres din liste).</summary>
public sealed class FractionWidth : IMultiValueConverter
{
    public object Convert(object[] values, Type targetType, object parameter, CultureInfo culture)
    {
        double f = values.Length > 0 && values[0] is double a ? a : 0, w = values.Length > 1 && values[1] is double b ? b : 0;
        return Math.Max(0, Math.Min(1, f)) * w;
    }
    public object[] ConvertBack(object value, Type[] targetTypes, object parameter, CultureInfo culture) => throw new NotSupportedException();
}

/// <summary>true → „✓”, false → „✗” (pentru pastilele DLSS / FSR / Reflex).</summary>
public sealed class YesNo : System.Windows.Data.IValueConverter
{
    public static readonly YesNo Instance = new();
    public object Convert(object value, Type targetType, object parameter, System.Globalization.CultureInfo culture) => value is true ? "✓" : "✗";
    public object ConvertBack(object value, Type targetType, object parameter, System.Globalization.CultureInfo culture) => throw new NotSupportedException();
}
