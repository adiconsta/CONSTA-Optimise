using System.Windows;
using System.Windows.Controls;
using ConstaOptimise.ViewModels;

namespace ConstaOptimise.Controls;

/// <summary>Alege șablonul vizual al unui widget după Id (resursele „W_cpuTemp”, „W_ram” ... din DashboardView).</summary>
public class WidgetSelector : DataTemplateSelector
{
    public override DataTemplate SelectTemplate(object item, DependencyObject container)
        => item is WidgetVM w && container is FrameworkElement fe ? fe.TryFindResource("W_" + w.Id) as DataTemplate : null;
}
