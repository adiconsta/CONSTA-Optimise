using System.Windows;

namespace ConstaOptimise.Core;

/// <summary>
/// Tema de sezon (Crăciun), pornită de administrator de pe site pentru toți utilizatorii.
/// Fiecare utilizator o poate opri local din Setări. Ultima stare primită de la server e ținută în setări,
/// ca tema să apară imediat la pornire, chiar înainte de verificarea online.
/// </summary>
public static class SeasonalTheme
{
    public static event Action Changed;
    public static string Server => Settings.Current.SeasonalServer ?? "off";
    public static bool Active => Server == "christmas" && !Settings.Current.SeasonalOff;

    public static void SetServer(string theme)
    {
        theme = theme == "christmas" ? "christmas" : "off";
        if (theme == Server) return;
        Settings.Current.SeasonalServer = theme; Settings.Save();
        Apply();
    }

    public static void SetOptOut(bool off)
    {
        Settings.Current.SeasonalOff = off; Settings.Save();
        Apply();
    }

    /// <summary>Culorile de sărbători (roșu → verde brad) sau accentul ales de utilizator.</summary>
    public static void Apply()
    {
        void Do()
        {
            if (Active) ThemeService.ApplyPair("#E5374B", "#25A85F");
            else ThemeService.Apply(Settings.Current.Accent, save: false);
            Changed?.Invoke();
        }
        var d = Application.Current?.Dispatcher;
        if (d == null || d.CheckAccess()) Do(); else d.InvokeAsync(Do);
    }
}
