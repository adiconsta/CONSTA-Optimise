using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text.Json;
using Vortice.D3DCompiler;
using Vortice.Direct3D;
using Vortice.Direct3D11;
using Vortice.DXGI;
using Vortice.Mathematics;

namespace ConstaBench;

/// <summary>
/// CONSTA Bench: test de placă video reproductibil. Randează pe tot ecranul o scenă procedurală grea (DirectX 11),
/// fără limită de FPS (V-Sync oprit), timp de N secunde, apoi scrie rezultatele (FPS mediu, 1% low, 0.1% low) într-un fișier JSON.
/// Utilizare: ConstaBench.exe --out rezultat.json [--seconds 60] [--quality normal|extreme]
/// Test complet pe etape (ca 3DMark): ConstaBench.exe --out rezultat.json --stages [--seconds 15]
///   1. Drum liber (Lejer)  2. Oraș (Normal)  3. Oraș aglomerat, noaptea (Greu)  4. Server plin (procesor: mii de obiecte desenate separat + simulare pe toate nucleele)
/// </summary>
internal static unsafe class Program
{
    [StructLayout(LayoutKind.Sequential)]
    private struct Params
    {
        public float ResX, ResY, Time, Quality;
        public float Progress, Fps, Stage, Fade;
    }

    // ---------------- Win32 ----------------
    private delegate IntPtr WndProcDelegate(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct WNDCLASSEX
    {
        public uint cbSize, style; public IntPtr lpfnWndProc; public int cbClsExtra, cbWndExtra;
        public IntPtr hInstance, hIcon, hCursor, hbrBackground; public string lpszMenuName, lpszClassName; public IntPtr hIconSm;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MSG { public IntPtr hwnd; public uint message; public IntPtr wParam, lParam; public uint time; public int x, y; }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern ushort RegisterClassEx(ref WNDCLASSEX c);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr CreateWindowEx(uint ex, string cls, string name, uint style, int x, int y, int w, int h, IntPtr parent, IntPtr menu, IntPtr inst, IntPtr param);
    [DllImport("user32.dll")] private static extern IntPtr DefWindowProc(IntPtr h, uint m, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] private static extern bool PeekMessage(out MSG m, IntPtr h, uint min, uint max, uint remove);
    [DllImport("user32.dll")] private static extern bool TranslateMessage(ref MSG m);
    [DllImport("user32.dll")] private static extern IntPtr DispatchMessage(ref MSG m);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] private static extern int GetSystemMetrics(int i);
    [DllImport("user32.dll")] private static extern bool SetProcessDpiAwarenessContext(IntPtr v);
    [DllImport("user32.dll")] private static extern IntPtr LoadCursor(IntPtr inst, IntPtr name);
    [DllImport("user32.dll")] private static extern int ShowCursor(bool show);
    [DllImport("kernel32.dll")] private static extern IntPtr GetModuleHandle(string name);

    private const uint WS_POPUP = 0x80000000, WS_VISIBLE = 0x10000000, WM_DESTROY = 0x0002, WM_CLOSE = 0x0010, WM_KEYDOWN = 0x0100;
    private static bool _quit, _aborted;
    private static WndProcDelegate _proc; // ținut în viață ca să nu fie colectat de GC

    private static IntPtr WndProc(IntPtr h, uint m, IntPtr w, IntPtr l)
    {
        if (m == WM_KEYDOWN && (int)w == 0x1B) { _aborted = true; _quit = true; return IntPtr.Zero; } // ESC
        if (m == WM_CLOSE || m == WM_DESTROY) { _aborted = true; _quit = true; return IntPtr.Zero; }
        return DefWindowProc(h, m, w, l);
    }

    [STAThread]
    private static int Main(string[] args)
    {
        // scena Bistro (dacă pachetul e descărcat): motorul nou; altfel scena procedurală de rezervă
        string scene = Arg(args, "--scene");
        if (scene != null && File.Exists(Path.Combine(scene, "geometry.bin"))) return BistroBench.Run(args, scene);

        string outFile = Arg(args, "--out") ?? Path.Combine(Path.GetTempPath(), "consta-bench.json");
        bool staged = args.Contains("--stages");
        int seconds = int.TryParse(Arg(args, "--seconds"), out var s) ? Math.Clamp(s, staged ? 8 : 10, 300) : staged ? 15 : 60;
        bool extreme = string.Equals(Arg(args, "--quality"), "extreme", StringComparison.OrdinalIgnoreCase);

        try { return Run(outFile, seconds, extreme, staged); }
        catch (Exception ex)
        {
            File.WriteAllText(outFile, JsonSerializer.Serialize(new { error = ex.Message }));
            return 2;
        }
    }

    private static string Arg(string[] a, string name)
    {
        int i = Array.IndexOf(a, name);
        return i >= 0 && i + 1 < a.Length ? a[i + 1] : null;
    }

    private sealed record StageDef(string Id, float Level, bool Cpu);

    [StructLayout(LayoutKind.Sequential)]
    private struct EntParams { public float X, Y, Size, Aspect, R, G, B, A; }

    private static int Run(string outFile, int seconds, bool extreme, bool staged)
    {
        SetProcessDpiAwarenessContext(new IntPtr(-4)); // rezoluția nativă, nu cea scalată
        int w = GetSystemMetrics(0), h = GetSystemMetrics(1);

        _proc = WndProc;
        IntPtr inst = GetModuleHandle(null);
        var wc = new WNDCLASSEX
        {
            cbSize = (uint)Marshal.SizeOf<WNDCLASSEX>(), lpfnWndProc = Marshal.GetFunctionPointerForDelegate(_proc),
            hInstance = inst, hCursor = LoadCursor(IntPtr.Zero, new IntPtr(32512)), lpszClassName = "ConstaBenchWnd",
        };
        RegisterClassEx(ref wc);
        IntPtr hwnd = CreateWindowEx(0, "ConstaBenchWnd", "CONSTA Bench", WS_POPUP | WS_VISIBLE, 0, 0, w, h, IntPtr.Zero, IntPtr.Zero, inst, IntPtr.Zero);
        ShowWindow(hwnd, 5);
        SetForegroundWindow(hwnd);
        ShowCursor(false);

        // ---- DirectX 11 ----
        D3D11.D3D11CreateDevice((IDXGIAdapter)null, DriverType.Hardware, DeviceCreationFlags.BgraSupport,
            new[] { FeatureLevel.Level_11_1, FeatureLevel.Level_11_0 }, out ID3D11Device device, out ID3D11DeviceContext ctx).CheckError();

        using var factory = DXGI.CreateDXGIFactory1<IDXGIFactory2>();
        bool tearing = false;
        using (var f5 = factory.QueryInterfaceOrNull<IDXGIFactory5>()) tearing = f5 != null && f5.PresentAllowTearing;

        var desc = new SwapChainDescription1
        {
            Width = (uint)w, Height = (uint)h, Format = Format.B8G8R8A8_UNorm, BufferCount = 3,
            BufferUsage = Usage.RenderTargetOutput, SampleDescription = new SampleDescription(1, 0),
            SwapEffect = SwapEffect.FlipDiscard, Scaling = Scaling.Stretch, AlphaMode = AlphaMode.Ignore,
            Flags = tearing ? SwapChainFlags.AllowTearing : SwapChainFlags.None,
        };
        using var swap = factory.CreateSwapChainForHwnd(device, hwnd, desc);
        factory.MakeWindowAssociation(hwnd, WindowAssociationFlags.IgnoreAltEnter);
        using var back = swap.GetBuffer<ID3D11Texture2D>(0);
        using var rtv = device.CreateRenderTargetView(back);

        string src;
        using (var st = typeof(Program).Assembly.GetManifestResourceStream("ConstaBench.Scene.hlsl"))
        using (var rd = new StreamReader(st)) src = rd.ReadToEnd();
        byte[] vsCode = Compiler.Compile(src, "VS", "Scene.hlsl", "vs_5_0").ToArray();
        byte[] psCode = Compiler.Compile(src, "PS", "Scene.hlsl", "ps_5_0").ToArray();
        using var vs = device.CreateVertexShader(vsCode);
        using var ps = device.CreatePixelShader(psCode);
        using var cb = device.CreateBuffer(new BufferDescription((uint)sizeof(Params), BindFlags.ConstantBuffer, ResourceUsage.Dynamic, CpuAccessFlags.Write));
        byte[] qvsCode = Compiler.Compile(src, "VSQuad", "Scene.hlsl", "vs_5_0").ToArray();
        byte[] qpsCode = Compiler.Compile(src, "PSQuad", "Scene.hlsl", "ps_5_0").ToArray();
        using var qvs = device.CreateVertexShader(qvsCode);
        using var qps = device.CreatePixelShader(qpsCode);
        using var ecb = device.CreateBuffer(new BufferDescription((uint)sizeof(EntParams), BindFlags.ConstantBuffer, ResourceUsage.Dynamic, CpuAccessFlags.Write));

        // ---- etapele ----
        var stages = staged
            ? new List<StageDef> { new("drive", 0, false), new("city", 1, false), new("night", 2, false), new("server", -1, true) }
            : new List<StageDef> { new("single", extreme ? 3 : 1, false) };
        const double warmup = 3.0, stageWarm = 2.0; // încălzirea (GPU, compilare driver) și trecerea între etape nu se măsoară

        // etapa CPU: entitățile (mașini / jucători) se mișcă pe grila orașului; poziția fiecăreia se calculează pe toate nucleele
        const int Entities = 6000, Neighbors = 48;
        var ex = new float[Entities]; var ey = new float[Entities]; var vx = new float[Entities]; var vy = new float[Entities];
        var rng = new Random(1234); // aceeași scenă la fiecare rulare
        for (int k = 0; k < Entities; k++) { ex[k] = rng.NextSingle() * 2 - 1; ey[k] = rng.NextSingle() * 2 - 1; vx[k] = (rng.NextSingle() - 0.5f) * 0.01f; vy[k] = (rng.NextSingle() - 0.5f) * 0.01f; }
        var nb = new int[Entities * Neighbors];
        for (int k = 0; k < nb.Length; k++) nb[k] = rng.Next(Entities);
        float aspect = (float)w / h;

        var all = new List<double>(seconds * 400 * stages.Count);
        var results = new List<object>();
        var clock = Stopwatch.StartNew();
        double fpsShown = 0;

        for (int si = 0; si < stages.Count && !_quit; si++)
        {
            var st = stages[si];
            double warm = si == 0 ? warmup : stageWarm;
            double start = clock.Elapsed.TotalSeconds, last = start;
            double fpsMark = start; int fpsFrames = 0;
            var frameTimes = new List<double>(seconds * 400);
            // fiecare etapă începe din același punct al traseului, ca rezultatele să fie comparabile între rulări
            double sceneOffset = st.Id switch { "drive" => 5, "city" => 70, "night" => 42, _ => 0 };

            while (!_quit)
            {
                while (PeekMessage(out var msg, IntPtr.Zero, 0, 0, 1)) { TranslateMessage(ref msg); DispatchMessage(ref msg); }
                if (_quit) break;

                double now = clock.Elapsed.TotalSeconds, el = now - start;
                if (el >= warm + seconds) break;

                if (now - fpsMark >= 0.25) { fpsShown = fpsFrames / (now - fpsMark); fpsFrames = 0; fpsMark = now; }
                fpsFrames++;
                float fade = staged ? (float)Math.Max(Math.Clamp(1 - el / 0.6, 0, 1), Math.Clamp((el - (warm + seconds - 0.4)) / 0.4, 0, 1)) : 0;
                var p = new Params
                {
                    ResX = w, ResY = h, Time = (float)(sceneOffset + el), Quality = st.Level,
                    Progress = (float)Math.Clamp((el - warm) / seconds, 0, 1), Fps = (float)fpsShown,
                    Stage = staged ? si + 1 : 0, Fade = fade,
                };
                var map = ctx.Map(cb, 0, MapMode.WriteDiscard, Vortice.Direct3D11.MapFlags.None);
                *(Params*)map.DataPointer = p;
                ctx.Unmap(cb, 0);

                ctx.OMSetRenderTargets(rtv);
                ctx.RSSetViewport(new Viewport(w, h));
                ctx.IASetPrimitiveTopology(PrimitiveTopology.TriangleList);
                ctx.VSSetShader(vs);
                ctx.PSSetShader(ps);
                ctx.PSSetConstantBuffer(0, cb);
                ctx.Draw(3, 0);

                if (st.Cpu)
                {
                    // „scripturile serverului”: fiecare entitate se uită la vecinii ei (pe toate nucleele)
                    Parallel.For(0, Entities, k =>
                    {
                        float fx = 0, fy = 0;
                        int b0 = k * Neighbors;
                        for (int j = 0; j < Neighbors; j++)
                        {
                            int o = nb[b0 + j];
                            float dx = ex[o] - ex[k], dy = ey[o] - ey[k];
                            float d2 = dx * dx + dy * dy + 1e-4f;
                            float inv = 1f / MathF.Sqrt(d2);
                            float f = MathF.Sin(d2 * 40f) * 0.00002f * inv;
                            fx += dx * f; fy += dy * f;
                        }
                        float nvx = (vx[k] + fx) * 0.999f, nvy = (vy[k] + fy) * 0.999f;
                        float sp = MathF.Sqrt(nvx * nvx + nvy * nvy);
                        if (sp > 0.012f) { nvx *= 0.012f / sp; nvy *= 0.012f / sp; }
                        vx[k] = nvx; vy[k] = nvy;
                    });
                    // firul principal: mută entitățile și le desenează pe fiecare separat (un apel de desen per entitate)
                    ctx.VSSetShader(qvs);
                    ctx.PSSetShader(qps);
                    ctx.VSSetConstantBuffer(1, ecb);
                    ctx.PSSetConstantBuffer(1, ecb);
                    for (int k = 0; k < Entities; k++)
                    {
                        float nx = ex[k] + vx[k], ny = ey[k] + vy[k];
                        if (nx < -1 || nx > 1) { vx[k] = -vx[k]; nx = Math.Clamp(nx, -1, 1); }
                        if (ny < -1 || ny > 1) { vy[k] = -vy[k]; ny = Math.Clamp(ny, -1, 1); }
                        ex[k] = nx; ey[k] = ny;
                        var em = ctx.Map(ecb, 0, MapMode.WriteDiscard, Vortice.Direct3D11.MapFlags.None);
                        int hue = k % 3;
                        *(EntParams*)em.DataPointer = new EntParams
                        {
                            X = nx, Y = ny, Size = 0.006f + (k % 5) * 0.0015f, Aspect = aspect,
                            R = hue == 0 ? 1f : 0.2f, G = hue == 1 ? 0.8f : 0.35f, B = hue == 2 ? 1f : 0.3f, A = 1,
                        };
                        ctx.Unmap(ecb, 0);
                        ctx.Draw(6, 0);
                    }
                }
                swap.Present(0, tearing ? PresentFlags.AllowTearing : PresentFlags.None);

                double t = clock.Elapsed.TotalSeconds;
                if (t - start > warm && last - start > warm) frameTimes.Add((t - last) * 1000.0);
                last = t;
            }

            if (_quit) break;
            all.AddRange(frameTimes);
            if (staged && frameTimes.Count >= 10)
            {
                var (avg, l1, l01, _, _, ser) = Stats(frameTimes);
                results.Add(new { id = st.Id, frames = frameTimes.Count, seconds = frameTimes.Sum() / 1000.0, avgFps = avg, low1 = l1, low01 = l01, fpsSeries = ser });
            }
        }

        ShowCursor(true);
        ctx.ClearState();
        ctx.Dispose();
        device.Dispose();

        if (_aborted || all.Count < 30)
        {
            File.WriteAllText(outFile, JsonSerializer.Serialize(new { error = "aborted" }));
            return 1;
        }

        var (aAvg, aL1, aL01, aFt, aP99, aSeries) = Stats(all);
        var result = new
        {
            frames = all.Count,
            seconds = all.Sum() / 1000.0,
            avgFps = aAvg,
            low1 = aL1,
            low01 = aL01,
            avgFrameTime = aFt,
            p99FrameTime = aP99,
            width = w, height = h,
            quality = staged ? "stages" : extreme ? "extreme" : "normal",
            tearing,
            fpsSeries = aSeries,
            stages = results,
        };
        File.WriteAllText(outFile, JsonSerializer.Serialize(result));
        return 0;
    }

    private static (double avg, double low1, double low01, double avgFt, double p99, List<double> series) Stats(List<double> ft)
    {
        var sorted = ft.OrderByDescending(x => x).ToList();
        double Low(double pct) => 1000.0 / sorted.Take(Math.Max(1, (int)Math.Round(sorted.Count * pct))).Average();
        double avgFt = ft.Average();
        var series = new List<double>();
        double acc = 0; int cnt = 0;
        foreach (var f in ft) { acc += f; cnt++; if (acc >= 500) { series.Add(cnt * 1000.0 / acc); acc = 0; cnt = 0; } }
        return (1000.0 / avgFt, Low(0.01), Low(0.001), avgFt, sorted[Math.Min(sorted.Count - 1, (int)(sorted.Count * 0.01))], series);
    }
}
