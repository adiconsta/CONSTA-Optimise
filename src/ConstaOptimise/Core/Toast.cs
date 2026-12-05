namespace ConstaOptimise.Core;

public enum ToastKind { Info, Success, Warning, Error }

/// <summary>Notificari mici in coltul ferestrei.</summary>
public static class Toast
{
    public static event Action<string, ToastKind> Requested;

    public static void Show(string message, ToastKind kind = ToastKind.Info)
    {
        var app = System.Windows.Application.Current;
        if (app == null) return;
        app.Dispatcher.InvokeAsync(() => Requested?.Invoke(message, kind));
    }
}
