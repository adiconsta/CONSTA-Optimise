using System.Windows;
using System.Windows.Data;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using ConstaOptimise.FiveMServer;

namespace ConstaOptimise.Views;

/// <summary>Alegi iconița unui item din pachetul foto (SwisserDev, CC0): pe categorii, cu căutare.</summary>
public sealed class IconPickerWindow : Window
{
    private readonly List<IconEntry> _all;
    private readonly WrapPanel _grid = new();
    private readonly TextBox _search = new() { MinWidth = 260, Padding = new Thickness(8, 5, 8, 5) };
    private readonly ComboBox _cat = new() { MinWidth = 200, Margin = new Thickness(10, 0, 0, 0) };
    private readonly TextBlock _info = new() { Opacity = 0.75, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(0, 0, 12, 0) };
    private static readonly Dictionary<string, BitmapImage> Cache = new();
    public string Result { get; private set; }

    private static readonly Dictionary<string, string> CatRo = new()
    {
        ["food"] = "Mâncare", ["drink"] = "Băuturi", ["alcohol"] = "Alcool", ["medical"] = "Medical", ["drugs"] = "Droguri", ["smoking"] = "Fumat",
        ["cooking_ingredients"] = "Ingrediente", ["farming_produce"] = "Ferma", ["tools"] = "Unelte", ["ammo"] = "Gloanțe", ["weapon_parts"] = "Piese de arme",
        ["police"] = "Poliție", ["ems"] = "Ambulanță", ["tech"] = "Electronice", ["documents"] = "Documente", ["keys"] = "Chei", ["bags"] = "Genți",
        ["security"] = "Securitate", ["materials"] = "Materiale", ["crafting"] = "Crafting", ["vehicle_parts"] = "Piese auto", ["vehicle_tuning"] = "Tuning",
        ["mining"] = "Minerit", ["fishing"] = "Pescuit", ["hunting"] = "Vânătoare", ["valuables"] = "Valori", ["misc"] = "Diverse", ["weapons"] = "Arme",
    };

    public IconPickerWindow(List<IconEntry> icons, string current, string itemName)
    {
        _all = icons;
        Title = "Alege iconița · " + itemName;
        Width = 980; Height = 760;
        WindowStartupLocation = WindowStartupLocation.CenterOwner;
        Background = new SolidColorBrush(Color.FromRgb(0x10, 0x14, 0x1C));
        Foreground = Brushes.White;

        var root = new DockPanel { Margin = new Thickness(18) };
        var top = new DockPanel { Margin = new Thickness(0, 0, 0, 12) };
        top.Children.Add(new TextBlock { Text = "Caută:", VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(0, 0, 8, 0) });
        top.Children.Add(_search);
        top.Children.Add(_cat);
        DockPanel.SetDock(top, Dock.Top);
        root.Children.Add(top);

        var bar = new DockPanel { Margin = new Thickness(0, 12, 0, 0) };
        var credit = new TextBlock { Text = "Iconițe: SwisserDev / fivem-icons-photoreal (CC0, domeniu public)", Opacity = 0.5, FontSize = 11, VerticalAlignment = VerticalAlignment.Center };
        var none = new Button { Content = "Fără poză (desenul simplu)", Padding = new Thickness(12, 6, 12, 6), Margin = new Thickness(8, 0, 0, 0) };
        none.Click += (_, _) => { Result = null; DialogResult = true; };
        var cancel = new Button { Content = "Anulează", Padding = new Thickness(12, 6, 12, 6), Margin = new Thickness(8, 0, 0, 0) };
        cancel.Click += (_, _) => DialogResult = false;
        var right = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right };
        right.Children.Add(_info); right.Children.Add(none); right.Children.Add(cancel);
        DockPanel.SetDock(right, Dock.Right);
        bar.Children.Add(right);
        bar.Children.Add(credit);
        DockPanel.SetDock(bar, Dock.Bottom);
        root.Children.Add(bar);

        root.Children.Add(new ScrollViewer { Content = _grid, VerticalScrollBarVisibility = ScrollBarVisibility.Auto });
        Content = root;

        _cat.Items.Add("Toate categoriile");
        var cats = icons.Select(i => i.Category).Distinct().OrderBy(c => CatRo.TryGetValue(c, out var r) ? r : c).ToList();
        foreach (var c in cats) _cat.Items.Add(new ComboBoxItem { Content = CatRo.TryGetValue(c, out var r) ? r : c, Tag = c });
        var curCat = current?.Split('/')[0];
        _cat.SelectedIndex = curCat != null && cats.Contains(curCat) ? cats.IndexOf(curCat) + 1 : 1;
        _cat.SelectionChanged += (_, _) => Render(current);
        _search.TextChanged += (_, _) => Render(current);
        Loaded += (_, _) => { Render(current); _search.Focus(); };
    }

    private void Render(string current)
    {
        _grid.Children.Clear();
        var q = (_search.Text ?? "").Trim().ToLowerInvariant();
        var cat = (_cat.SelectedItem as ComboBoxItem)?.Tag as string;
        IEnumerable<IconEntry> list = _all;
        if (q.Length > 0) list = list.Where(i => i.Key.Contains(q) || (i.Label ?? "").ToLowerInvariant().Contains(q) || (CatRo.TryGetValue(i.Category, out var r) && r.ToLowerInvariant().Contains(q)));
        else if (cat != null) list = list.Where(i => i.Category == cat);
        var shown = list.Take(240).ToList();
        _info.Text = shown.Count == 240 ? "primele 240 (scrie ca să cauți)" : $"{shown.Count} iconițe";
        foreach (var ic in shown)
        {
            var img = new Image { Width = 84, Height = 84, Source = Load(ic.Png) };
            RenderOptions.SetBitmapScalingMode(img, BitmapScalingMode.HighQuality);
            var sp = new StackPanel { Width = 108 };
            sp.Children.Add(img);
            sp.Children.Add(new TextBlock { Text = ic.Label, FontSize = 11, TextAlignment = TextAlignment.Center, TextTrimming = TextTrimming.CharacterEllipsis, Opacity = 0.85, Margin = new Thickness(0, 4, 0, 0) });
            var b = new Button
            {
                Content = sp, Margin = new Thickness(4), Padding = new Thickness(6), ToolTip = ic.Key, Cursor = System.Windows.Input.Cursors.Hand,
                Background = ic.Key == current ? new SolidColorBrush(Color.FromArgb(0x55, 0x3D, 0xD6, 0xF5)) : new SolidColorBrush(Color.FromArgb(0x14, 0xFF, 0xFF, 0xFF)),
                BorderBrush = new SolidColorBrush(Color.FromArgb(0x30, 0xFF, 0xFF, 0xFF)), Foreground = Brushes.White,
            };
            var key = ic.Key;
            b.Click += (_, _) => { Result = key; DialogResult = true; };
            _grid.Children.Add(b);
        }
    }

    public static BitmapImage Load(string path)
    {
        if (string.IsNullOrEmpty(path)) return null;
        if (Cache.TryGetValue(path, out var bi)) return bi;
        try
        {
            bi = new BitmapImage();
            bi.BeginInit();
            bi.CacheOption = BitmapCacheOption.OnLoad;
            bi.DecodePixelWidth = 96;
            bi.UriSource = new Uri(path);
            bi.EndInit();
            bi.Freeze();
            Cache[path] = bi;
            return bi;
        }
        catch { return null; }
    }
}

/// <summary>Calea unei poze → miniatură mică (pentru listele din pagina Server FiveM).</summary>
public sealed class ThumbConverter : System.Windows.Data.IValueConverter
{
    public object Convert(object value, Type targetType, object parameter, System.Globalization.CultureInfo culture) => IconPickerWindow.Load(value as string);
    public object ConvertBack(object value, Type targetType, object parameter, System.Globalization.CultureInfo culture) => Binding.DoNothing;
}
