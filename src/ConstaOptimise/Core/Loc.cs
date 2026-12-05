using System.ComponentModel;
using System.Globalization;
using System.Windows.Data;
using System.Windows.Markup;
using Microsoft.Win32;

namespace ConstaOptimise.Core;

/// <summary>Traduceri RO/EN. Schimbarea limbii actualizează imediat toată interfața.</summary>
public sealed class Loc : INotifyPropertyChanged
{
    public static Loc I { get; } = new();
    public static event Action Changed;
    public event PropertyChangedEventHandler PropertyChanged;

    public string Lang { get; private set; } = "ro";
    public bool IsEnglish => Lang == "en";
    public string this[string key] => Strings.Get(key, Lang);

    public static string T(string key) => I[key];
    public static string F(string key, params object[] args)
    {
        try { return string.Format(I[key], args); } catch { return I[key]; }
    }

    public static string DetectInitial()
    {
        if (!string.IsNullOrEmpty(Settings.Current.Language)) return Settings.Current.Language;
        try
        {
            using var k = Registry.CurrentUser.OpenSubKey(@"Software\CONSTA-Optimise");
            if (k?.GetValue("Language") is string s && (s == "ro" || s == "en")) return s;
        }
        catch { }
        return CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "ro" ? "ro" : "en";
    }

    public void SetLanguage(string lang, bool save = true)
    {
        Lang = lang == "en" ? "en" : "ro";
        if (save) { Settings.Current.Language = Lang; Settings.Save(); }
        PropertyChanged?.Invoke(this, new PropertyChangedEventArgs("Item[]"));
        PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(Lang)));
        PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(IsEnglish)));
        Changed?.Invoke();
    }
}

/// <summary>Folosire în XAML: Text="{l:T dash.title}"</summary>
public sealed class T : MarkupExtension
{
    public T() { }
    public T(string key) { Key = key; }
    public string Key { get; set; }

    public override object ProvideValue(IServiceProvider sp)
        => new Binding("[" + Key + "]") { Source = Loc.I, Mode = BindingMode.OneWay }.ProvideValue(sp);
}
