using ConstaOptimise.Core;

namespace ConstaOptimise.ViewModels;

/// <summary>Cloth Studio: editorul de haine pentru FiveM (doar pentru administratori).</summary>
public sealed class ClothStudioViewModel : ObservableObject
{
    /// <summary>Controlul WebView2 trăiește cât pagina, ca editorul să nu se reîncarce la fiecare schimbare de tab.</summary>
    public Microsoft.Web.WebView2.Wpf.WebView2 Web { get; set; }
    public bool Started { get; set; }
}
