using System.Diagnostics;
using System.IO.Compression;
using System.Numerics;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Text.RegularExpressions;
using Vortice.D3DCompiler;
using Vortice.Direct3D;
using Vortice.Direct3D11;
using Vortice.DXGI;
using Vortice.Mathematics;

namespace ConstaBench;

/// <summary>
/// CONSTA Bench pe scena Amazon Lumberyard Bistro (ORCA, CC BY 4.0): o stradă europeană de ~2,8 milioane de triunghiuri,
/// randată în timp real (DirectX 11), cu camera care zboară pe stradă în 4 etape:
///   1. Ziua, detalii reduse (Lejer)   2. După-amiaza, umbre și normale (Mediu)
///   3. Noaptea: umbre mari, 64 de lumini, MSAA 4x (Greu)   4. Server plin: sute de obiecte în mișcare desenate separat + calcule pe toate nucleele (Procesor)
/// Utilizare: ConstaBench.exe --scene &lt;folder&gt; --out rezultat.json [--stages] [--seconds 15] [--quality normal|extreme]
/// Capturi (pentru verificare, fără fereastră, merge și fără placă video): --scene &lt;folder&gt; --shots &lt;folder&gt; --warp [--size 1280x720]
/// </summary>
internal static unsafe class BistroBench
{
    // ---------------- date trimise la placa video ----------------
    [StructLayout(LayoutKind.Sequential)]
    private struct FrameCB
    {
        public Matrix4x4 ViewProj, InvViewProj, ShadowVP;
        public Vector4 CamPos_Time, SunDir_Int, SunCol_Night, AmbSky_Fog, AmbGround_Shadow, Res_Stage_Fps, Prog_Fade_Lights_Exp, Opts, FogCol, PostA, PostB, Screen;
    }
    [StructLayout(LayoutKind.Sequential)] private struct ObjCB { public Matrix4x4 World; public Vector4 Tint; }
    [StructLayout(LayoutKind.Sequential)] private struct MatCB { public Vector4 Flags, Kind; }

    private sealed class Material
    {
        public string Name; public ID3D11ShaderResourceView C, N, S, E;
        public bool Alpha, Glass, Lamp;
    }
    private sealed class Sub { public uint Start, Count; public int Mat, Obj; public Vector3 Min, Max; }

    private sealed class Settings
    {
        public string Id; public bool Cpu;
        public Vector3 SunDir; public float SunInt; public Vector3 SunCol; public float Night;
        public Vector3 AmbSky, AmbGround, Fog; public float FogDensity, Exposure, Emissive;
        public int ShadowSize, Pcf, Msaa, Lights; public bool Normals; public int Aniso;
        // post-procesare (încărcarea plăcii video crește cu rezoluția, ca în jocurile moderne)
        public int AoSamples, VolSteps, BloomTaps; public float AoRadius = 0.6f, VolIntensity = 0.4f, BloomThreshold = 0.82f, BloomIntensity = 0.6f;
        public float PathFrom, PathTo;
        /// <summary>Traseul etapei (puncte pe stradă); camera privește înainte pe traseu, sau spre Focus dacă e dat.</summary>
        public Vector3[] Path; public Vector3? Focus;
        /// <summary>Rotire în jurul unui punct (piața): centru, rază, înălțime, unghi de start și de final (grade).</summary>
        public Vector4? Orbit; public Vector2 OrbitAngles;
    }

    private static Settings Day(string id, float a, float b) => new()
    {
        Id = id, SunDir = Vector3.Normalize(new(0.35f, 0.85f, 0.25f)), SunInt = 3.2f, SunCol = new(1.0f, 0.96f, 0.9f), Night = 0,
        AmbSky = new(0.15f, 0.19f, 0.27f), AmbGround = new(0.09f, 0.08f, 0.07f), Fog = new(0.62f, 0.70f, 0.80f), FogDensity = 0.0018f, Exposure = 0.72f, Emissive = 0.5f,
        ShadowSize = 0, Pcf = 0, Msaa = 1, Lights = 0, Normals = false, Aniso = 2, PathFrom = a, PathTo = b,
    };

    private static List<Settings> StageList(bool staged, bool extreme)
    {
        var drive = Day("drive", 0.00f, 0.25f);
        drive.ShadowSize = 2048; drive.Pcf = 1; drive.Normals = true; drive.Aniso = 4; drive.AoSamples = 8; drive.BloomTaps = 8;
        var city = Day("city", 0.25f, 0.50f);
        city.SunDir = Vector3.Normalize(new(-0.65f, 0.38f, 0.45f)); city.SunCol = new(1.0f, 0.78f, 0.55f); city.SunInt = 3.0f;
        city.AmbSky = new(0.18f, 0.20f, 0.28f); city.Fog = new(0.78f, 0.66f, 0.55f); city.FogDensity = 0.003f;
        city.ShadowSize = 4096; city.Pcf = 2; city.Normals = true; city.Aniso = 16; city.Exposure = 0.85f;
        city.AoSamples = 16; city.AoRadius = 0.7f; city.VolSteps = 24; city.VolIntensity = 0.35f; city.BloomTaps = 16;
        var night = Day("night", 0.50f, 0.75f);
        night.SunDir = Vector3.Normalize(new(-0.4f, 0.55f, 0.6f)); night.SunCol = new(0.45f, 0.55f, 0.85f); night.SunInt = 0.35f; night.Night = 1;
        night.AmbSky = new(0.020f, 0.026f, 0.050f); night.AmbGround = new(0.015f, 0.012f, 0.010f); night.Fog = new(0.035f, 0.035f, 0.05f); night.FogDensity = 0.010f;
        night.ShadowSize = 4096; night.Pcf = 2; night.Normals = true; night.Aniso = 16; night.Msaa = 4; night.Lights = 64; night.Emissive = 6f; night.Exposure = 1.6f;
        night.AoSamples = 16; night.VolSteps = 32; night.VolIntensity = 1.0f; night.BloomTaps = 24; night.BloomThreshold = 0.7f; night.BloomIntensity = 1.0f;
        var server = Day("server", 0.75f, 1.00f);
        server.Cpu = true; server.Normals = true; server.Aniso = 4; server.SunDir = Vector3.Normalize(new(0.5f, 0.7f, -0.3f));
        server.ShadowSize = 2048; server.Pcf = 1; server.AoSamples = 8; server.BloomTaps = 8;
        // traseele, alese pe harta de sus a scenei (metri)
        drive.Path = new Vector3[] { new(25.6f, 3.0f, -61.0f), new(23.0f, 2.7f, -50.0f), new(20.0f, 2.5f, -43.0f), new(15.0f, 2.5f, -35.5f), new(9.5f, 2.7f, -29.5f) };
        city.Path = new Vector3[] { new(17.7f, 3.4f, -40.0f), new(9.0f, 3.0f, -30.5f), new(1.5f, 3.2f, -22.0f), new(-4.5f, 3.6f, -13.0f), new(-9.2f, 3.4f, -5.5f) };
        night.Path = new Vector3[] { new(-11.5f, 2.3f, -9.0f), new(-13.0f, 2.0f, -1.0f), new(-12.0f, 1.9f, 6.5f), new(-7.5f, 2.0f, 11.5f) };
        night.Focus = new Vector3(2.0f, 1.6f, 1.5f);
        server.Orbit = new Vector4(71.5f, 39.3f, 17f, 6.5f); server.OrbitAngles = new Vector2(100, 250);
        server.Focus = new Vector3(71.5f, 1.5f, 39.3f);
        foreach (var x in new[] { drive, city, night, server }) { x.PathFrom = 0; x.PathTo = 1; }
        if (staged) return new() { drive, city, night, server };
        if (extreme) { night.Id = "single"; night.Msaa = 8; return new() { night }; }
        city.Id = "single"; return new() { city };
    }

    // ---------------- Win32 (fereastra pe tot ecranul) ----------------
    private delegate IntPtr WndProcDelegate(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct WNDCLASSEX
    {
        public uint cbSize, style; public IntPtr lpfnWndProc; public int cbClsExtra, cbWndExtra;
        public IntPtr hInstance, hIcon, hCursor, hbrBackground; public string lpszMenuName, lpszClassName; public IntPtr hIconSm;
    }
    [StructLayout(LayoutKind.Sequential)] private struct MSG { public IntPtr hwnd; public uint message; public IntPtr wParam, lParam; public uint time; public int x, y; }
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
    private static bool _quit, _aborted;
    private static WndProcDelegate _proc;
    private static IntPtr WndProc(IntPtr h, uint m, IntPtr w, IntPtr l)
    {
        if (m == 0x0100 && (int)w == 0x1B) { _aborted = true; _quit = true; return IntPtr.Zero; }
        if (m == 0x0010 || m == 0x0002) { _aborted = true; _quit = true; return IntPtr.Zero; }
        return DefWindowProc(h, m, w, l);
    }

    // ---------------- resurse ----------------
    private static ID3D11Device _dev;
    private static ID3D11DeviceContext _ctx;
    private static ID3D11Buffer _vb, _ib, _frameCb, _objCb, _matCb, _lightCb;
    private static ID3D11InputLayout _layout;
    private static ID3D11VertexShader _vs, _vsShadow, _vsFull;
    private static ID3D11PixelShader _ps, _psGlass, _psShadowAlpha, _psSky, _psHud, _psPost, _psBlit;
    private static ID3D11SamplerState _sampLinear;
    private static FrameCB _lastFrame;
    private static ID3D11RasterizerState _rsBack, _rsNone, _rsShadow, _rsShadowNone;
    private static ID3D11DepthStencilState _dsWrite, _dsRead, _dsOff;
    private static ID3D11BlendState _bsOpaque, _bsAlpha;
    private static ID3D11SamplerState _sampShadow;
    private static readonly Dictionary<int, ID3D11SamplerState> _sampAniso = new();
    private static ID3D11ShaderResourceView _white, _flatN, _defSpec, _black;
    private static readonly List<Material> _mats = new();
    private static readonly List<Sub> _subs = new();
    private static readonly List<string> _objNames = new();
    private static Vector3 _sceneMin, _sceneMax;
    private static Vector3 _cam0, _camDir0;
    private static readonly List<Vector4> _lampPos = new();

    public static int Run(string[] args, string sceneDir)
    {
        string outFile = Arg(args, "--out") ?? Path.Combine(Path.GetTempPath(), "consta-bench.json");
        string shots = Arg(args, "--shots");
        bool staged = args.Contains("--stages") || shots != null;
        int seconds = int.TryParse(Arg(args, "--seconds"), out var s) ? Math.Clamp(s, staged ? 8 : 10, 300) : staged ? 15 : 60;
        bool extreme = string.Equals(Arg(args, "--quality"), "extreme", StringComparison.OrdinalIgnoreCase);
        bool warp = args.Contains("--warp");
        _render = Arg(args, "--render"); _timer = args.Contains("--timer");
        _warmup = int.TryParse(Arg(args, "--warmup"), out var wu) ? Math.Clamp(wu, 0, 120) : 0;
        try { return shots != null ? Shots(sceneDir, shots, warp, Arg(args, "--size") ?? "1280x720") : Bench(sceneDir, outFile, seconds, extreme, staged); }
        catch (Exception ex)
        {
            if (shots != null) { Directory.CreateDirectory(shots); Log(shots, "EROARE: " + ex); return 2; }
            File.WriteAllText(outFile, JsonSerializer.Serialize(new { error = ex.Message }));
            return 2;
        }
    }

    private static string Arg(string[] a, string name) { int i = Array.IndexOf(a, name); return i >= 0 && i + 1 < a.Length ? a[i + 1] : null; }

    private static void CreateDevice(bool warp)
    {
        D3D11.D3D11CreateDevice((IDXGIAdapter)null, warp ? DriverType.Warp : DriverType.Hardware, DeviceCreationFlags.BgraSupport,
            new[] { FeatureLevel.Level_11_1, FeatureLevel.Level_11_0 }, out _dev, out _ctx).CheckError();
    }

    // ---------------- încărcarea scenei ----------------
    private static void LoadScene(string dir)
    {
        // geometria
        byte[] g = File.ReadAllBytes(Path.Combine(dir, "geometry.bin"));
        if (g[0] != 'C' || g[1] != 'B' || g[2] != 'G' || g[3] != '1') throw new InvalidDataException("geometry.bin");
        int vc = BitConverter.ToInt32(g, 4), ic = BitConverter.ToInt32(g, 8), sc = BitConverter.ToInt32(g, 12);
        int vOff = 16, iOff = vOff + vc * 20, sOff = iOff + ic * 4;
        fixed (byte* p = g)
        {
            _vb = _dev.CreateBuffer(new BufferDescription((uint)(vc * 20), BindFlags.VertexBuffer, ResourceUsage.Immutable), new SubresourceData((IntPtr)(p + vOff)));
            _ib = _dev.CreateBuffer(new BufferDescription((uint)(ic * 4), BindFlags.IndexBuffer, ResourceUsage.Immutable), new SubresourceData((IntPtr)(p + iOff)));
        }
        for (int k = 0; k < sc; k++)
        {
            int o = sOff + k * 40;
            _subs.Add(new Sub
            {
                Start = BitConverter.ToUInt32(g, o), Count = BitConverter.ToUInt32(g, o + 4), Mat = BitConverter.ToInt32(g, o + 8), Obj = BitConverter.ToInt32(g, o + 12),
                Min = new(BitConverter.ToSingle(g, o + 16), BitConverter.ToSingle(g, o + 20), BitConverter.ToSingle(g, o + 24)),
                Max = new(BitConverter.ToSingle(g, o + 28), BitConverter.ToSingle(g, o + 32), BitConverter.ToSingle(g, o + 36)),
            });
        }

        // materiale, obiecte, camera
        using var doc = JsonDocument.Parse(File.ReadAllText(Path.Combine(dir, "scene.json")));
        var r = doc.RootElement;
        Vector3 V(JsonElement e) => new(e[0].GetSingle(), e[1].GetSingle(), e[2].GetSingle());
        _sceneMin = V(r.GetProperty("min")); _sceneMax = V(r.GetProperty("max"));
        foreach (var o in r.GetProperty("objects").EnumerateArray()) _objNames.Add(o.GetString());
        var cams = r.GetProperty("cameras");
        if (cams.GetArrayLength() > 0) { _cam0 = V(cams[0].GetProperty("pos")); _camDir0 = Vector3.Normalize(V(cams[0].GetProperty("dir"))); }
        else { _cam0 = (_sceneMin + _sceneMax) / 2; _camDir0 = Vector3.UnitZ; }

        string tdir = Path.Combine(dir, "textures");
        var cache = new Dictionary<string, ID3D11ShaderResourceView>(StringComparer.OrdinalIgnoreCase);
        ID3D11ShaderResourceView Tex(JsonElement m, string key, ID3D11ShaderResourceView def)
        {
            if (!m.TryGetProperty(key, out var f) || f.ValueKind != JsonValueKind.String) return def;
            string name = f.GetString();
            if (cache.TryGetValue(name, out var v)) return v;
            string path = Path.Combine(tdir, name);
            v = File.Exists(path) ? LoadDds(path) : def;
            cache[name] = v;
            return v;
        }
        foreach (var m in r.GetProperty("materials").EnumerateArray())
        {
            string name = m.GetProperty("name").GetString();
            var mat = new Material
            {
                Name = name,
                C = Tex(m, "c", _white), N = Tex(m, "n", null), S = Tex(m, "s", null), E = Tex(m, "e", null),
                Alpha = m.TryGetProperty("alpha", out var a) && a.ValueKind == JsonValueKind.True,
                Glass = Regex.IsMatch(name, "glass|window_?pane", RegexOptions.IgnoreCase) && !Regex.IsMatch(name, "frame", RegexOptions.IgnoreCase),
                Lamp = Regex.IsMatch(name, "lamp|light|bulb|lantern|neon", RegexOptions.IgnoreCase),
            };
            _mats.Add(mat);
        }

        // luminile de noapte: centrele lămpilor (felinare, ghirlande, aplice), câte una la ~2 m
        foreach (var sb in _subs)
        {
            bool lamp = _mats[sb.Mat].Lamp || Regex.IsMatch(_objNames[sb.Obj], "lamp|light|lantern|bulb", RegexOptions.IgnoreCase);
            if (!lamp) continue;
            var c = (sb.Min + sb.Max) / 2;
            if ((sb.Max - sb.Min).Length() > 12) continue;
            if (_lampPos.Any(l => Vector3.Distance(new Vector3(l.X, l.Y, l.Z), c) < 2.5f)) continue;
            _lampPos.Add(new Vector4(c, 9f));
        }
        // aproape de cameră au prioritate (pe acolo trece traseul)
        var mid = _cam0 + _camDir0 * 40;
        _lampPos.Sort((x, y) => Vector3.Distance(new(x.X, x.Y, x.Z), mid).CompareTo(Vector3.Distance(new(y.X, y.Y, y.Z), mid)));
    }

    // ---------------- DDS (BC1 / BC3 / BC5 / BC7, cu mipmap-uri) ----------------
    private static ID3D11ShaderResourceView LoadDds(string path)
    {
        byte[] d = File.ReadAllBytes(path);
        int h = BitConverter.ToInt32(d, 12), w = BitConverter.ToInt32(d, 16), mips = Math.Max(1, BitConverter.ToInt32(d, 28));
        string four = System.Text.Encoding.ASCII.GetString(d, 84, 4);
        int off = 128; Format fmt;
        if (four == "DX10") { fmt = (Format)BitConverter.ToInt32(d, 128); off = 148; }
        else fmt = four switch
        {
            "DXT1" => Format.BC1_UNorm, "DXT3" => Format.BC2_UNorm, "DXT5" => Format.BC3_UNorm,
            "ATI2" or "BC5U" => Format.BC5_UNorm, "ATI1" or "BC4U" => Format.BC4_UNorm, _ => throw new InvalidDataException(path + " " + four),
        };
        int block = fmt is Format.BC1_UNorm or Format.BC1_UNorm_SRgb or Format.BC4_UNorm ? 8 : 16;
        var subs = new SubresourceData[mips];
        var handle = GCHandle.Alloc(d, GCHandleType.Pinned);
        try
        {
            IntPtr basePtr = handle.AddrOfPinnedObject();
            int mw = w, mh = h, pos = off, used = 0;
            for (int m = 0; m < mips; m++)
            {
                int pitch = Math.Max(1, (mw + 3) / 4) * block, rows = Math.Max(1, (mh + 3) / 4);
                if (pos + pitch * rows > d.Length) break;
                subs[m] = new SubresourceData(basePtr + pos, (uint)pitch, (uint)(pitch * rows));
                pos += pitch * rows; used++;
                mw = Math.Max(1, mw / 2); mh = Math.Max(1, mh / 2);
            }
            if (used < mips) Array.Resize(ref subs, used);
            var desc = new Texture2DDescription
            {
                Width = (uint)w, Height = (uint)h, MipLevels = (uint)subs.Length, ArraySize = 1, Format = fmt,
                SampleDescription = new SampleDescription(1, 0), Usage = ResourceUsage.Immutable, BindFlags = BindFlags.ShaderResource,
            };
            using var tex = _dev.CreateTexture2D(desc, subs);
            return _dev.CreateShaderResourceView(tex);
        }
        finally { handle.Free(); }
    }

    private static ID3D11ShaderResourceView Solid(uint rgba)
    {
        var desc = new Texture2DDescription
        {
            Width = 1, Height = 1, MipLevels = 1, ArraySize = 1, Format = Format.R8G8B8A8_UNorm,
            SampleDescription = new SampleDescription(1, 0), Usage = ResourceUsage.Immutable, BindFlags = BindFlags.ShaderResource,
        };
        uint px = rgba;
        using var tex = _dev.CreateTexture2D(desc, new[] { new SubresourceData((IntPtr)(&px), 4, 4) });
        return _dev.CreateShaderResourceView(tex);
    }

    // ---------------- shadere și stări ----------------
    private static void CreatePipeline()
    {
        string src;
        using (var st = typeof(BistroBench).Assembly.GetManifestResourceStream("ConstaBench.Bistro.hlsl"))
        using (var rd = new StreamReader(st)) src = rd.ReadToEnd();
        byte[] C(string e, string p) => Compiler.Compile(src, e, "Bistro.hlsl", p).ToArray();
        byte[] vsCode = C("VS", "vs_5_0");
        _vs = _dev.CreateVertexShader(vsCode);
        _vsShadow = _dev.CreateVertexShader(C("VSShadow", "vs_5_0"));
        _vsFull = _dev.CreateVertexShader(C("VSFull", "vs_5_0"));
        _ps = _dev.CreatePixelShader(C("PS", "ps_5_0"));
        _psGlass = _dev.CreatePixelShader(C("PSGlass", "ps_5_0"));
        _psShadowAlpha = _dev.CreatePixelShader(C("PSShadowAlpha", "ps_5_0"));
        _psSky = _dev.CreatePixelShader(C("PSSky", "ps_5_0"));
        _psHud = _dev.CreatePixelShader(C("PSHud", "ps_5_0"));
        _psPost = _dev.CreatePixelShader(C("PSPost", "ps_5_0"));
        _psBlit = _dev.CreatePixelShader(C("PSBlit", "ps_5_0"));
        _sampLinear = _dev.CreateSamplerState(new SamplerDescription
        {
            Filter = Filter.MinMagMipLinear, AddressU = TextureAddressMode.Clamp, AddressV = TextureAddressMode.Clamp, AddressW = TextureAddressMode.Clamp,
            ComparisonFunc = ComparisonFunction.Never, MaxLOD = float.MaxValue,
        });
        _layout = _dev.CreateInputLayout(new[]
        {
            new InputElementDescription("POSITION", 0, Format.R32G32B32_Float, 0, 0),
            new InputElementDescription("NORMAL", 0, Format.R16G16_SNorm, 12, 0),
            new InputElementDescription("TEXCOORD", 0, Format.R16G16_Float, 16, 0),
        }, vsCode);

        ID3D11Buffer Cb(int size) => _dev.CreateBuffer(new BufferDescription((uint)size, BindFlags.ConstantBuffer, ResourceUsage.Dynamic, CpuAccessFlags.Write));
        _frameCb = Cb(sizeof(FrameCB)); _objCb = Cb(sizeof(ObjCB)); _matCb = Cb(sizeof(MatCB)); _lightCb = Cb(64 * 32);

        _rsBack = _dev.CreateRasterizerState(new RasterizerDescription(CullMode.Back, FillMode.Solid) { FrontCounterClockwise = true, DepthClipEnable = true, MultisampleEnable = true });
        _rsNone = _dev.CreateRasterizerState(new RasterizerDescription(CullMode.None, FillMode.Solid) { FrontCounterClockwise = true, DepthClipEnable = true, MultisampleEnable = true });
        _rsShadow = _dev.CreateRasterizerState(new RasterizerDescription(CullMode.Back, FillMode.Solid) { FrontCounterClockwise = true, DepthClipEnable = true, DepthBias = 400, SlopeScaledDepthBias = 2.0f, DepthBiasClamp = 0.01f });
        _rsShadowNone = _dev.CreateRasterizerState(new RasterizerDescription(CullMode.None, FillMode.Solid) { FrontCounterClockwise = true, DepthClipEnable = true, DepthBias = 400, SlopeScaledDepthBias = 2.0f, DepthBiasClamp = 0.01f });
        _dsWrite = _dev.CreateDepthStencilState(DepthStencilDescription.Default);
        _dsRead = _dev.CreateDepthStencilState(DepthStencilDescription.DepthRead);
        _dsOff = _dev.CreateDepthStencilState(DepthStencilDescription.None);
        _bsOpaque = _dev.CreateBlendState(BlendDescription.Opaque);
        _bsAlpha = _dev.CreateBlendState(BlendDescription.NonPremultiplied);
        _sampShadow = _dev.CreateSamplerState(new SamplerDescription
        {
            Filter = Filter.ComparisonMinMagLinearMipPoint, AddressU = TextureAddressMode.Border, AddressV = TextureAddressMode.Border, AddressW = TextureAddressMode.Border,
            ComparisonFunc = ComparisonFunction.LessEqual, BorderColor = new Color4(1, 1, 1, 1), MaxLOD = float.MaxValue,
        });
        _white = Solid(0xFFFFFFFF); _flatN = Solid(0xFFFF8080); _defSpec = Solid(0xFF00B000); _black = Solid(0xFF000000);
    }

    private static ID3D11SamplerState Aniso(int n)
    {
        if (_sampAniso.TryGetValue(n, out var s)) return s;
        s = _dev.CreateSamplerState(new SamplerDescription
        {
            Filter = n > 1 ? Filter.Anisotropic : Filter.MinMagMipLinear, AddressU = TextureAddressMode.Wrap, AddressV = TextureAddressMode.Wrap, AddressW = TextureAddressMode.Wrap,
            MaxAnisotropy = (uint)Math.Max(1, n), ComparisonFunc = ComparisonFunction.Never, MaxLOD = float.MaxValue,
        });
        return _sampAniso[n] = s;
    }

    private static void Upload<T>(ID3D11Buffer b, in T v) where T : unmanaged
    {
        var m = _ctx.Map(b, 0, MapMode.WriteDiscard, Vortice.Direct3D11.MapFlags.None);
        *(T*)m.DataPointer = v;
        _ctx.Unmap(b, 0);
    }

    // ---------------- ținte de randare ----------------
    private sealed class Targets
    {
        public int W, H, Samples;
        public ID3D11Texture2D Color, Depth; public ID3D11RenderTargetView Rtv; public ID3D11DepthStencilView Dsv;
        public ID3D11ShaderResourceView ColorSrv, DepthSrv;
    }
    private static Targets MakeTargets(int w, int h, int samples)
    {
        var t = new Targets { W = w, H = h, Samples = samples };
        t.Color = _dev.CreateTexture2D(new Texture2DDescription
        {
            Width = (uint)w, Height = (uint)h, MipLevels = 1, ArraySize = 1, Format = Format.B8G8R8A8_UNorm,
            SampleDescription = new SampleDescription((uint)samples, 0), Usage = ResourceUsage.Default,
            BindFlags = samples > 1 ? BindFlags.RenderTarget : BindFlags.RenderTarget | BindFlags.ShaderResource,
        });
        t.Rtv = _dev.CreateRenderTargetView(t.Color);
        if (samples == 1) t.ColorSrv = _dev.CreateShaderResourceView(t.Color);
        t.Depth = _dev.CreateTexture2D(new Texture2DDescription
        {
            Width = (uint)w, Height = (uint)h, MipLevels = 1, ArraySize = 1, Format = Format.R32_Typeless,
            SampleDescription = new SampleDescription((uint)samples, 0), Usage = ResourceUsage.Default, BindFlags = BindFlags.DepthStencil | BindFlags.ShaderResource,
        });
        t.Dsv = _dev.CreateDepthStencilView(t.Depth, new DepthStencilViewDescription(samples > 1 ? DepthStencilViewDimension.Texture2DMultisampled : DepthStencilViewDimension.Texture2D, Format.D32_Float));
        t.DepthSrv = _dev.CreateShaderResourceView(t.Depth, new ShaderResourceViewDescription(samples > 1 ? ShaderResourceViewDimension.Texture2DMultisampled : ShaderResourceViewDimension.Texture2D, Format.R32_Float, 0, 1));
        return t;
    }
    private static readonly Dictionary<(int, int, int), Targets> _targets = new();
    private static Targets TargetsFor(int w, int h, int samples)
    {
        if (!_targets.TryGetValue((w, h, samples), out var t)) _targets[(w, h, samples)] = t = MakeTargets(w, h, samples);
        return t;
    }
    private sealed class PostT { public ID3D11Texture2D Tex; public ID3D11RenderTargetView Rtv; public ID3D11ShaderResourceView Srv; }
    private static readonly Dictionary<(int, int), PostT> _post = new();
    private static PostT PostTarget(int w, int h)
    {
        if (_post.TryGetValue((w, h), out var p)) return p;
        var tex = _dev.CreateTexture2D(new Texture2DDescription
        {
            Width = (uint)w, Height = (uint)h, MipLevels = 1, ArraySize = 1, Format = Format.B8G8R8A8_UNorm,
            SampleDescription = new SampleDescription(1, 0), Usage = ResourceUsage.Default, BindFlags = BindFlags.RenderTarget | BindFlags.ShaderResource,
        });
        return _post[(w, h)] = new PostT { Tex = tex, Rtv = _dev.CreateRenderTargetView(tex), Srv = _dev.CreateShaderResourceView(tex) };
    }

    /// <summary>Imaginea finală (fereastra sau o textură pentru capturi).</summary>
    private sealed class Final { public ID3D11Texture2D Tex; public ID3D11RenderTargetView Rtv; }
    private static Final MakeFinal(int w, int h, ID3D11Texture2D external = null)
    {
        var tex = external ?? _dev.CreateTexture2D(new Texture2DDescription
        {
            Width = (uint)w, Height = (uint)h, MipLevels = 1, ArraySize = 1, Format = Format.B8G8R8A8_UNorm,
            SampleDescription = new SampleDescription(1, 0), Usage = ResourceUsage.Default, BindFlags = BindFlags.RenderTarget,
        });
        return new Final { Tex = tex, Rtv = _dev.CreateRenderTargetView(tex) };
    }

    private sealed class ShadowMap { public int Size; public ID3D11Texture2D Tex; public ID3D11DepthStencilView Dsv; public ID3D11ShaderResourceView Srv; }
    private static readonly Dictionary<int, ShadowMap> _shadow = new();
    private static ShadowMap Shadow(int size)
    {
        if (_shadow.TryGetValue(size, out var s)) return s;
        s = new ShadowMap { Size = size };
        s.Tex = _dev.CreateTexture2D(new Texture2DDescription
        {
            Width = (uint)size, Height = (uint)size, MipLevels = 1, ArraySize = 1, Format = Format.R32_Typeless,
            SampleDescription = new SampleDescription(1, 0), Usage = ResourceUsage.Default, BindFlags = BindFlags.DepthStencil | BindFlags.ShaderResource,
        });
        s.Dsv = _dev.CreateDepthStencilView(s.Tex, new DepthStencilViewDescription(DepthStencilViewDimension.Texture2D, Format.D32_Float));
        s.Srv = _dev.CreateShaderResourceView(s.Tex, new ShaderResourceViewDescription(ShaderResourceViewDimension.Texture2D, Format.R32_Float, 0, 1));
        return _shadow[size] = s;
    }

    // ---------------- camera: zbor pe stradă ----------------
    private static (Vector3 eye, float half) _mapView;
    private static Settings _camStage;

    private static Vector3 CatmullRom(Vector3 p0, Vector3 p1, Vector3 p2, Vector3 p3, float t)
    {
        float t2 = t * t, t3 = t2 * t;
        return 0.5f * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
    }
    private static Vector3 OnPath(Vector3[] p, float u)
    {
        u = Math.Clamp(u, 0, 1);
        float x = u * (p.Length - 1); int i = Math.Min((int)x, p.Length - 2); float t = x - i;
        Vector3 G(int k) => p[Math.Clamp(k, 0, p.Length - 1)];
        return CatmullRom(G(i - 1), G(i), G(i + 1), G(i + 2), t);
    }
    private static (Vector3 pos, Vector3 look) CameraAt(float u)
    {
        var st = _camStage;
        u = u * u * (3 - 2 * u) * 0.3f + u * 0.7f; // pornire și oprire line
        if (st?.Orbit is Vector4 o)
        {
            float a = (st.OrbitAngles.X + (st.OrbitAngles.Y - st.OrbitAngles.X) * u) * MathF.PI / 180;
            var pos = new Vector3(o.X + MathF.Cos(a) * o.Z, o.W, o.Y + MathF.Sin(a) * o.Z);
            return (pos, st.Focus ?? new Vector3(o.X, 1.5f, o.Y));
        }
        if (st?.Path != null)
        {
            var pos = OnPath(st.Path, u);
            if (st.Focus is Vector3 f) return (pos, f);
            var ahead = OnPath(st.Path, Math.Min(1, u + 0.12f));
            var dir = ahead - pos; if (dir.LengthSquared() < 1e-4f) dir = st.Path[^1] - st.Path[^2];
            return (pos, pos + Vector3.Normalize(new Vector3(dir.X, 0, dir.Z)) * 10 + new Vector3(0, -0.8f, 0));
        }
        return (_cam0, _cam0 + _camDir0 * 10);
    }

    // ---------------- etapa CPU: obiecte care se mișcă pe stradă ----------------
    private sealed class Prop { public int Obj; public Vector3 Center; public List<int> Subs = new(); }
    private static readonly List<Prop> _props = new();
    // scuterele din sensul giratoriu (vizibile) + „entitățile serverului” (calcule pe toate nucleele, ca scripturile unui server plin)
    private const int Crowd = 420, Entities = 72000, Neighbors = 32;
    private static float[] _px, _pz, _ang, _rad, _spd, _rot; private static int[] _pk;
    private static float[] _ex, _ez, _evx, _evz; private static int[] _nb;
    private static float _groundY;
    private const float PlazaX = 71.5f, PlazaZ = 39.3f;

    private static void BuildCrowd()
    {
        foreach (var pattern in new[] { "vespa", "bike|bicycle|scooter|moto" })
        {
            foreach (var grp in _subs.Select((s, i) => (s, i)).GroupBy(x => x.s.Obj))
            {
                if (!Regex.IsMatch(_objNames[grp.Key], pattern, RegexOptions.IgnoreCase)) continue;
                var mn = new Vector3(float.MaxValue); var mx = new Vector3(float.MinValue);
                foreach (var (s, _) in grp) { mn = Vector3.Min(mn, s.Min); mx = Vector3.Max(mx, s.Max); }
                var size = mx - mn;
                if (size.Length() > 4.5f || size.Length() < 0.5f) continue;
                var p = new Prop { Obj = grp.Key, Center = new Vector3((mn.X + mx.X) / 2, mn.Y, (mn.Z + mx.Z) / 2) };
                p.Subs.AddRange(grp.Select(x => x.i));
                _props.Add(p);
                if (_props.Count >= 6) break;
            }
            if (_props.Count > 0) break;
        }
        _groundY = 0.37f;
        var rng = new Random(1234);
        _px = new float[Crowd]; _pz = new float[Crowd]; _ang = new float[Crowd]; _rad = new float[Crowd]; _spd = new float[Crowd]; _rot = new float[Crowd]; _pk = new int[Crowd];
        for (int k = 0; k < Crowd; k++)
        {
            _ang[k] = rng.NextSingle() * MathF.Tau;
            _rad[k] = 9.4f + (k % 5) * 0.95f;                // 5 benzi
            _spd[k] = 3.5f + rng.NextSingle() * 2.5f;        // m/s
            _pk[k] = _props.Count == 0 ? 0 : rng.Next(_props.Count);
        }
        _ex = new float[Entities]; _ez = new float[Entities]; _evx = new float[Entities]; _evz = new float[Entities];
        for (int k = 0; k < Entities; k++) { _ex[k] = rng.NextSingle() * 200; _ez[k] = rng.NextSingle() * 200; _evx[k] = rng.NextSingle() - 0.5f; _evz[k] = rng.NextSingle() - 0.5f; }
        _nb = new int[Entities * Neighbors];
        for (int k = 0; k < _nb.Length; k++) _nb[k] = rng.Next(Entities);
        SimulateCrowd(0);
    }

    private static void SimulateCrowd(float dt)
    {
        // 1) „scripturile serverului”: fiecare entitate își calculează vecinii (pe toate nucleele)
        Parallel.For(0, Entities / 256, chunk =>
        {
            for (int k = chunk * 256; k < (chunk + 1) * 256; k++)
            {
                float fx = 0, fz = 0; int b0 = k * Neighbors;
                for (int j = 0; j < Neighbors; j++)
                {
                    int o = _nb[b0 + j];
                    float dx = _ex[o] - _ex[k], dz = _ez[o] - _ez[k];
                    float d2 = dx * dx + dz * dz + 0.01f, inv = 1f / MathF.Sqrt(d2);
                    float f = MathF.Sin(d2 * 0.05f) * inv * 0.01f;
                    fx -= dx * f; fz -= dz * f;
                }
                _evx[k] = (_evx[k] + fx) * 0.99f; _evz[k] = (_evz[k] + fz) * 0.99f;
                _ex[k] = (_ex[k] + _evx[k] * dt + 200) % 200; _ez[k] = (_ez[k] + _evz[k] * dt + 200) % 200;
            }
        });
        // 2) scuterele: încetinesc când au pe cineva în față pe aceeași bandă
        for (int k = 0; k < Crowd; k++)
        {
            float gap = float.MaxValue;
            for (int j = 0; j < Crowd; j++)
            {
                if (j == k || Math.Abs(_rad[j] - _rad[k]) > 0.5f) continue;
                float d = (_ang[j] - _ang[k]) * _rad[k]; d = (d % (MathF.Tau * _rad[k]) + MathF.Tau * _rad[k]) % (MathF.Tau * _rad[k]);
                if (d > 0 && d < gap) gap = d;
            }
            float v = gap < 2.2f ? _spd[k] * 0.3f : gap < 4f ? _spd[k] * 0.7f : _spd[k];
            _ang[k] += v * dt / _rad[k];
            _px[k] = PlazaX + MathF.Cos(_ang[k]) * _rad[k];
            _pz[k] = PlazaZ + MathF.Sin(_ang[k]) * _rad[k];
            _rot[k] = _ang[k] + MathF.PI / 2; // tangent la cerc
        }
    }

    // ---------------- randarea unui cadru ----------------
    private static readonly System.Numerics.Plane[] _planes = new System.Numerics.Plane[6];
    private static void ExtractPlanes(Matrix4x4 m)
    {
        _planes[0] = System.Numerics.Plane.Normalize(new System.Numerics.Plane(m.M14 + m.M11, m.M24 + m.M21, m.M34 + m.M31, m.M44 + m.M41));
        _planes[1] = System.Numerics.Plane.Normalize(new System.Numerics.Plane(m.M14 - m.M11, m.M24 - m.M21, m.M34 - m.M31, m.M44 - m.M41));
        _planes[2] = System.Numerics.Plane.Normalize(new System.Numerics.Plane(m.M14 + m.M12, m.M24 + m.M22, m.M34 + m.M32, m.M44 + m.M42));
        _planes[3] = System.Numerics.Plane.Normalize(new System.Numerics.Plane(m.M14 - m.M12, m.M24 - m.M22, m.M34 - m.M32, m.M44 - m.M42));
        _planes[4] = System.Numerics.Plane.Normalize(new System.Numerics.Plane(m.M13, m.M23, m.M33, m.M43));
        _planes[5] = System.Numerics.Plane.Normalize(new System.Numerics.Plane(m.M14 - m.M13, m.M24 - m.M23, m.M34 - m.M33, m.M44 - m.M43));
    }
    private static bool Visible(Vector3 mn, Vector3 mx)
    {
        foreach (var p in _planes)
        {
            var v = new Vector3(p.Normal.X >= 0 ? mx.X : mn.X, p.Normal.Y >= 0 ? mx.Y : mn.Y, p.Normal.Z >= 0 ? mx.Z : mn.Z);
            if (Vector3.Dot(p.Normal, v) + p.D < 0) return false;
        }
        return true;
    }

    private static int _curMat = -1; private static bool _curShadowPass;
    private static void BindMaterial(int mi, bool shadowPass)
    {
        if (mi == _curMat && shadowPass == _curShadowPass) return;
        _curMat = mi; _curShadowPass = shadowPass;
        var m = _mats[mi];
        Upload(_matCb, new MatCB
        {
            Flags = new Vector4(m.Alpha ? 1 : 0, m.N != null ? 1 : 0, m.S != null ? 1 : 0, m.E != null ? 1 : 0),
            Kind = new Vector4(m.Glass ? 1 : 0, 0, 0, 0),
        });
        _ctx.PSSetShaderResource(0, m.C ?? _white);
        if (!shadowPass)
        {
            _ctx.PSSetShaderResource(1, m.N ?? _flatN);
            _ctx.PSSetShaderResource(2, m.S ?? _defSpec);
            _ctx.PSSetShaderResource(3, m.E ?? _black);
        }
    }

    private static List<int> _opaqueOrder, _glassOrder;
    private static void BuildOrder()
    {
        _opaqueOrder = Enumerable.Range(0, _subs.Count).Where(i => !_mats[_subs[i].Mat].Glass).OrderBy(i => _subs[i].Mat).ToList();
        _glassOrder = Enumerable.Range(0, _subs.Count).Where(i => _mats[_subs[i].Mat].Glass).ToList();
    }

    private static void DrawSub(int i)
    {
        var s = _subs[i];
        _ctx.DrawIndexed(s.Count, s.Start, 0);
    }

    /// <summary>Desenează un cadru complet în ținta dată. Întoarce numărul de apeluri de desen.</summary>
    private static int RenderFrame(Settings st, int w, int h, float u, float time, float fps, float progress, float fade, int stageNo, Final screen, int sw = 0, int sh = 0)
    {
        if (sw == 0) { sw = w; sh = h; }
        var postT = PostTarget(w, h);
        var sceneT = TargetsFor(w, h, 1);
        var tgt = st.Msaa > 1 ? TargetsFor(w, h, st.Msaa) : sceneT;
        int draws = 0;
        _camStage = st;
        var (cam, look) = CameraAt(u);
        float aspect = (float)tgt.W / tgt.H;
        var view = Matrix4x4.CreateLookAt(cam, look, Vector3.UnitY);
        var proj = Matrix4x4.CreatePerspectiveFieldOfView(0.95f, aspect, 0.1f, 450f);
        if (_mapView.half > 0)
        {
            cam = _mapView.eye; look = cam - Vector3.UnitY;
            view = Matrix4x4.CreateLookAt(cam, look, -Vector3.UnitZ);
            proj = Matrix4x4.CreateOrthographicOffCenter(-_mapView.half, _mapView.half, -_mapView.half, _mapView.half, 1, 200);
        }
        var vp = view * proj;
        Matrix4x4.Invert(vp, out var ivp);
        ExtractPlanes(vp);

        // umbra: o hartă ortografică în jurul zonei văzute
        Matrix4x4 svp = Matrix4x4.Identity;
        ShadowMap sm = null;
        if (st.ShadowSize > 0)
        {
            sm = Shadow(st.ShadowSize);
            var center = cam + Vector3.Normalize(look - cam) * 28;
            var lv = Matrix4x4.CreateLookAt(center + st.SunDir * 120, center, Math.Abs(st.SunDir.Y) > 0.98f ? Vector3.UnitZ : Vector3.UnitY);
            var lp = Matrix4x4.CreateOrthographicOffCenter(-55, 55, -55, 55, 1, 260);
            svp = lv * lp;
        }

        var fcb = new FrameCB
        {
            ViewProj = vp, InvViewProj = ivp, ShadowVP = svp,
            CamPos_Time = new Vector4(cam, time),
            SunDir_Int = new Vector4(st.SunDir, st.SunInt),
            SunCol_Night = new Vector4(st.SunCol, st.Night),
            AmbSky_Fog = new Vector4(st.AmbSky, st.FogDensity),
            AmbGround_Shadow = new Vector4(st.AmbGround, st.ShadowSize > 0 ? 1 : 0),
            Res_Stage_Fps = new Vector4(tgt.W, tgt.H, stageNo, fps),
            Prog_Fade_Lights_Exp = new Vector4(progress, fade, Math.Min(st.Lights, _lampPos.Count), st.Exposure),
            Opts = new Vector4(st.Normals ? 1 : 0, st.ShadowSize > 0 ? 1f / st.ShadowSize : 0, st.Pcf, st.Emissive),
            FogCol = new Vector4(st.Fog, 1),
            PostA = new Vector4(st.AoSamples, st.VolSteps, st.BloomTaps, st.VolIntensity),
            PostB = new Vector4(st.AoRadius, st.BloomThreshold, st.BloomTaps > 0 ? st.BloomIntensity : 0, tgt.Samples > 1 ? 1 : 0),
            Screen = new Vector4(sw, sh, 0, 0),
        };
        Upload(_frameCb, fcb);
        Upload(_objCb, new ObjCB { World = Matrix4x4.Identity, Tint = Vector4.One });
        if (st.Lights > 0)
        {
            var l = stackalloc Vector4[128];
            int n = Math.Min(64, _lampPos.Count);
            for (int k = 0; k < 64; k++)
            {
                l[k] = k < n ? _lampPos[k] : Vector4.Zero;
                l[64 + k] = k < n ? new Vector4(1.0f, 0.72f, 0.42f, 7f) : Vector4.Zero;
            }
            var m = _ctx.Map(_lightCb, 0, MapMode.WriteDiscard, Vortice.Direct3D11.MapFlags.None);
            Buffer.MemoryCopy(l, (void*)m.DataPointer, 64 * 32, 64 * 32);
            _ctx.Unmap(_lightCb, 0);
        }

        _ctx.IASetInputLayout(_layout);
        _ctx.IASetVertexBuffer(0, _vb, 20, 0);
        _ctx.IASetIndexBuffer(_ib, Format.R32_UInt, 0);
        _ctx.IASetPrimitiveTopology(PrimitiveTopology.TriangleList);
        foreach (var stg in new[] { 0 })
        {
            _ctx.VSSetConstantBuffer(0, _frameCb); _ctx.VSSetConstantBuffer(1, _objCb);
            _ctx.PSSetConstantBuffer(0, _frameCb); _ctx.PSSetConstantBuffer(2, _lightCb); _ctx.PSSetConstantBuffer(3, _matCb);
        }
        _ctx.PSSetSampler(0, Aniso(st.Aniso));
        _ctx.PSSetSampler(1, _sampShadow);
        _curMat = -1;

        // 1) umbra
        if (sm != null)
        {
            _ctx.PSSetShaderResource(4, null);
            _ctx.OMSetRenderTargets((ID3D11RenderTargetView)null, sm.Dsv);
            _ctx.ClearDepthStencilView(sm.Dsv, DepthStencilClearFlags.Depth, 1, 0);
            _ctx.RSSetViewport(new Viewport(sm.Size, sm.Size));
            _ctx.OMSetDepthStencilState(_dsWrite);
            _ctx.VSSetShader(_vsShadow);
            foreach (int i in _opaqueOrder)
            {
                var m = _mats[_subs[i].Mat];
                _ctx.RSSetState(m.Alpha ? _rsShadowNone : _rsShadow);
                _ctx.PSSetShader(m.Alpha ? _psShadowAlpha : null);
                BindMaterial(_subs[i].Mat, true);
                DrawSub(i); draws++;
            }
            _curMat = -1;
        }

        // 2) scena
        for (uint k = 5; k <= 7; k++) _ctx.PSSetShaderResource(k, null);
        _ctx.OMSetRenderTargets(tgt.Rtv, tgt.Dsv);
        _ctx.ClearDepthStencilView(tgt.Dsv, DepthStencilClearFlags.Depth, 1, 0);
        _ctx.RSSetViewport(new Viewport(tgt.W, tgt.H));
        _ctx.OMSetBlendState(_bsOpaque);
        // cerul
        _ctx.OMSetDepthStencilState(_dsOff);
        _ctx.RSSetState(_rsNone);
        _ctx.VSSetShader(_vsFull); _ctx.PSSetShader(_psSky);
        _ctx.Draw(3, 0); draws++;
        // obiectele opace
        _ctx.OMSetDepthStencilState(_dsWrite);
        _ctx.VSSetShader(_vs); _ctx.PSSetShader(_ps);
        _ctx.PSSetShaderResource(4, sm?.Srv);
        bool cullNone = false; _ctx.RSSetState(_rsBack);
        foreach (int i in _opaqueOrder)
        {
            var s = _subs[i];
            if (!Visible(s.Min, s.Max)) continue;
            var m = _mats[s.Mat];
            if (m.Alpha != cullNone) { cullNone = m.Alpha; _ctx.RSSetState(cullNone ? _rsNone : _rsBack); }
            BindMaterial(s.Mat, false);
            DrawSub(i); draws++;
        }
        // etapa CPU: obiectele în mișcare, fiecare cu poziția lui (un apel de desen per bucată)
        if (st.Cpu && _props.Count > 0)
        {
            _ctx.RSSetState(_rsNone);
            for (int k = 0; k < Crowd; k++)
            {
                var p = _props[_pk[k]];
                var pos = new Vector3(_px[k], _groundY, _pz[k]);
                if (!Visible(pos - new Vector3(2.5f), pos + new Vector3(2.5f))) continue;
                var world = Matrix4x4.CreateTranslation(-p.Center) * Matrix4x4.CreateRotationY(-_rot[k]) * Matrix4x4.CreateTranslation(pos);
                Upload(_objCb, new ObjCB { World = world, Tint = Vector4.One });
                foreach (int si in p.Subs)
                {
                    BindMaterial(_subs[si].Mat, false);
                    DrawSub(si); draws++;
                }
            }
            Upload(_objCb, new ObjCB { World = Matrix4x4.Identity, Tint = Vector4.One });
        }
        // sticla
        _ctx.OMSetBlendState(_bsAlpha);
        _ctx.OMSetDepthStencilState(_dsRead);
        _ctx.RSSetState(_rsNone);
        _ctx.PSSetShader(_psGlass);
        foreach (int i in _glassOrder)
        {
            var s = _subs[i];
            if (!Visible(s.Min, s.Max)) continue;
            BindMaterial(s.Mat, false);
            DrawSub(i); draws++;
        }
        _ctx.PSSetShaderResource(4, null);

        // 3) MSAA → imaginea scenei; post-procesare (SSAO, raze volumetrice, bloom) → imaginea finală; apoi afișajul
        if (tgt.Samples > 1) _ctx.ResolveSubresource(sceneT.Color, 0, tgt.Color, 0, Format.B8G8R8A8_UNorm);
        _ctx.OMSetRenderTargets(postT.Rtv, (ID3D11DepthStencilView)null);
        _ctx.OMSetDepthStencilState(_dsOff);
        _ctx.OMSetBlendState(_bsOpaque);
        _ctx.RSSetState(_rsNone);
        _ctx.PSSetShaderResource(4, sm?.Srv);
        _ctx.PSSetShaderResource(5, sceneT.ColorSrv);
        if (tgt.Samples > 1) _ctx.PSSetShaderResource(7, tgt.DepthSrv); else _ctx.PSSetShaderResource(6, tgt.DepthSrv);
        _ctx.VSSetShader(_vsFull); _ctx.PSSetShader(_psPost);
        _ctx.Draw(3, 0); draws++;
        for (uint k = 4; k <= 7; k++) _ctx.PSSetShaderResource(k, null);
        // imaginea de test → ecran (scalată dacă rezoluția testului diferă de a ecranului), apoi afișajul
        _ctx.OMSetRenderTargets(screen.Rtv, (ID3D11DepthStencilView)null);
        _ctx.RSSetViewport(new Viewport(sw, sh));
        _ctx.PSSetSampler(2, _sampLinear);
        _ctx.PSSetShaderResource(5, postT.Srv);
        _ctx.PSSetShader(_psBlit);
        _ctx.Draw(3, 0); draws++;
        _ctx.PSSetShaderResource(5, null);
        _ctx.OMSetBlendState(_bsAlpha);
        _ctx.PSSetShader(_psHud);
        _ctx.Draw(3, 0); draws++;
        _ctx.OMSetBlendState(_bsOpaque);
        return draws;
    }

    private static void Init(string sceneDir, bool warp)
    {
        CreateDevice(warp);
        CreatePipeline();
        LoadScene(sceneDir);
        BuildOrder();
        BuildCrowd();
    }

    // ---------------- testul ----------------
    [DllImport("winmm.dll")] private static extern uint timeBeginPeriod(uint p);
    [DllImport("winmm.dll")] private static extern uint timeEndPeriod(uint p);
    private static string _render; private static bool _timer; private static int _warmup;

    private static int Bench(string sceneDir, string outFile, int seconds, bool extreme, bool staged)
    {
        SetProcessDpiAwarenessContext(new IntPtr(-4));
        int w = GetSystemMetrics(0), h = GetSystemMetrics(1);
        // rezoluția testului (nivelul ales: 1920×1080 / 2560×1440 / 3840×2160); implicit cea a ecranului
        int rw = w, rh = h;
        if (_render != null && _render.Split('x') is { Length: 2 } rp && int.TryParse(rp[0], out var a) && int.TryParse(rp[1], out var b) && a >= 640 && b >= 360) { rw = a; rh = b; }
        if (_timer) timeBeginPeriod(1);
        _proc = WndProc;
        IntPtr inst = GetModuleHandle(null);
        var wc = new WNDCLASSEX
        {
            cbSize = (uint)Marshal.SizeOf<WNDCLASSEX>(), lpfnWndProc = Marshal.GetFunctionPointerForDelegate(_proc),
            hInstance = inst, hCursor = LoadCursor(IntPtr.Zero, new IntPtr(32512)), lpszClassName = "ConstaBenchBistro",
        };
        RegisterClassEx(ref wc);
        IntPtr hwnd = CreateWindowEx(0, "ConstaBenchBistro", "CONSTA Bench", 0x80000000 | 0x10000000, 0, 0, w, h, IntPtr.Zero, IntPtr.Zero, inst, IntPtr.Zero);
        ShowWindow(hwnd, 5); SetForegroundWindow(hwnd); ShowCursor(false);

        Init(sceneDir, false);
        using var factory = DXGI.CreateDXGIFactory1<IDXGIFactory2>();
        bool tearing = false;
        using (var f5 = factory.QueryInterfaceOrNull<IDXGIFactory5>()) tearing = f5 != null && f5.PresentAllowTearing;
        using var swap = factory.CreateSwapChainForHwnd(_dev, hwnd, new SwapChainDescription1
        {
            Width = (uint)w, Height = (uint)h, Format = Format.B8G8R8A8_UNorm, BufferCount = 3, BufferUsage = Usage.RenderTargetOutput,
            SampleDescription = new SampleDescription(1, 0), SwapEffect = SwapEffect.FlipDiscard, Scaling = Scaling.Stretch, AlphaMode = AlphaMode.Ignore,
            Flags = tearing ? SwapChainFlags.AllowTearing : SwapChainFlags.None,
        });
        factory.MakeWindowAssociation(hwnd, WindowAssociationFlags.IgnoreAltEnter);
        var back = swap.GetBuffer<ID3D11Texture2D>(0);
        var direct = MakeFinal(w, h, back);

        var stages = StageList(staged, extreme);
        // încălzire: 3 s de obicei; la testul FPS Boost, mai lungă (placa video ajunge la temperatura de lucru înainte de măsurare)
        double warmup = Math.Max(3.0, _warmup), stageWarm = 2.0;
        var all = new List<double>(seconds * 300 * stages.Count);
        var results = new List<object>();
        var clock = Stopwatch.StartNew();
        double fpsShown = 0;

        for (int si = 0; si < stages.Count && !_quit; si++)
        {
            var st = stages[si];
            double warm = si == 0 ? warmup : stageWarm;
            double start = clock.Elapsed.TotalSeconds, last = start, fpsMark = start; int fpsFrames = 0;
            var ft = new List<double>(seconds * 300);
            while (!_quit)
            {
                while (PeekMessage(out var msg, IntPtr.Zero, 0, 0, 1)) { TranslateMessage(ref msg); DispatchMessage(ref msg); }
                if (_quit) break;
                double now = clock.Elapsed.TotalSeconds, el = now - start;
                if (el >= warm + seconds) break;
                if (now - fpsMark >= 0.25) { fpsShown = fpsFrames / (now - fpsMark); fpsFrames = 0; fpsMark = now; }
                fpsFrames++;
                float prog = (float)Math.Clamp((el - warm) / seconds, 0, 1);
                // camera merge pe traseu și în încălzire (aceeași mișcare de fiecare dată). Încălzirea lungă de la testul FPS Boost
                // parcurge traseul în buclă, apoi partea măsurată e exact aceeași ca la o rulare normală (rezultate comparabile)
                double baseWarm = si == 0 ? 3.0 : stageWarm, extra = warm - baseWarm, ep = el - extra;
                if (ep < 0) ep = el % (baseWarm + seconds);
                float u = st.PathFrom + (st.PathTo - st.PathFrom) * (float)Math.Clamp(ep / (baseWarm + seconds), 0, 1);
                float fade = staged ? (float)Math.Max(Math.Clamp(1 - el / 0.6, 0, 1), Math.Clamp((el - (warm + seconds - 0.4)) / 0.4, 0, 1)) : 0;
                if (st.Cpu) SimulateCrowd((float)Math.Min(0.05, now - last));
                RenderFrame(st, rw, rh, u, (float)now, (float)fpsShown, prog, fade, staged ? si + 1 : 0, direct, w, h);
                swap.Present(0, tearing ? PresentFlags.AllowTearing : PresentFlags.None);
                double tt = clock.Elapsed.TotalSeconds;
                if (tt - start > warm && last - start > warm) ft.Add((tt - last) * 1000.0);
                last = tt;
            }
            if (_quit) break;
            all.AddRange(ft);
            if (staged && ft.Count >= 10)
            {
                var (avg, l1, l01, _, _, ser) = Stats(ft);
                results.Add(new { id = st.Id, frames = ft.Count, seconds = ft.Sum() / 1000.0, avgFps = avg, low1 = l1, low01 = l01, fpsSeries = ser });
            }
        }
        ShowCursor(true);
        _ctx.ClearState();
        if (_timer) timeEndPeriod(1);

        if (_aborted || all.Count < 30) { File.WriteAllText(outFile, JsonSerializer.Serialize(new { error = "aborted" })); return 1; }
        var (aAvg, aL1, aL01, aFt, aP99, aSer) = Stats(all);
        File.WriteAllText(outFile, JsonSerializer.Serialize(new
        {
            frames = all.Count, seconds = all.Sum() / 1000.0, avgFps = aAvg, low1 = aL1, low01 = aL01, avgFrameTime = aFt, p99FrameTime = aP99,
            width = rw, height = rh, screenWidth = w, screenHeight = h, quality = staged ? "stages" : extreme ? "extreme" : "normal", tearing, fpsSeries = aSer, stages = results, scene = "bistro",
        }));
        return 0;
    }

    private static (double avg, double low1, double low01, double avgFt, double p99, List<double> series) Stats(List<double> ft)
    {
        var sorted = ft.OrderByDescending(x => x).ToList();
        double Low(double pct) => 1000.0 / sorted.Take(Math.Max(1, (int)Math.Round(sorted.Count * pct))).Average();
        double avgFt = ft.Average();
        var series = new List<double>(); double acc = 0; int cnt = 0;
        foreach (var f in ft) { acc += f; cnt++; if (acc >= 500) { series.Add(cnt * 1000.0 / acc); acc = 0; cnt = 0; } }
        return (1000.0 / avgFt, Low(0.01), Low(0.001), avgFt, sorted[Math.Min(sorted.Count - 1, (int)(sorted.Count * 0.01))], series);
    }

    // ---------------- capturi (verificare în CI, fără fereastră) ----------------
    private static int Shots(string sceneDir, string outDir, bool warp, string size)
    {
        Directory.CreateDirectory(outDir);
        var parts = size.Split('x'); int w = int.Parse(parts[0]), h = int.Parse(parts[1]);
        var sw = Stopwatch.StartNew();
        Init(sceneDir, warp);
        Log(outDir, $"scena incarcata in {sw.Elapsed.TotalSeconds:0.0}s: {_subs.Count} bucati, {_mats.Count} materiale, {_lampPos.Count} lampi, {_props.Count} tipuri de obiecte ({string.Join(", ", _props.Select(p => _objNames[p.Obj]))}), sol {_groundY:0.00}");
        var final = MakeFinal(w, h);
        var stages = StageList(true, false);
        for (int si = 0; si < stages.Count; si++)
        {
            var st = stages[si];
            if (st.Cpu) for (int k = 0; k < 20; k++) SimulateCrowd(0.05f);
            float u = st.PathFrom + (st.PathTo - st.PathFrom) * 0.5f;
            sw.Restart();
            int draws = RenderFrame(st, w, h, u, 10, 0, 0.5f, 0, si + 1, final);
            _ctx.Flush();
            SavePng(final.Tex, w, h, Path.Combine(outDir, $"stage{si + 1}-{st.Id}.png"));
            Log(outDir, $"etapa {si + 1} ({st.Id}): {draws} apeluri de desen, {sw.Elapsed.TotalSeconds:0.0}s");
        }
        // hartă văzută de sus (ortografică, cu limitele scenei): x spre dreapta, z în jos; punctele traseului desenate peste
        int M = 1400;
        var map = MakeFinal(M, M);
        var top = Day("top", 0, 1); top.FogDensity = 0; top.ShadowSize = 2048; top.Pcf = 1; top.SunDir = Vector3.Normalize(new(0.3f, 0.9f, 0.2f));
        float cx = (_sceneMin.X + _sceneMax.X) / 2, cz = (_sceneMin.Z + _sceneMax.Z) / 2, half = Math.Max(_sceneMax.X - _sceneMin.X, _sceneMax.Z - _sceneMin.Z) / 2 + 2;
        _mapView = (new Vector3(cx, _sceneMax.Y + 50, cz), half);
        top.Path = null; top.Orbit = null;
        RenderFrame(top, M, M, 0, 10, 0, 0, 0, 0, map);
        var marks = new List<(Vector3 p, uint rgb)> { (_cam0, 0xFF0000) };
        uint[] colors = { 0xFFFF00, 0xFF8800, 0x00FFFF, 0xFF00FF };
        for (int si2 = 0; si2 < stages.Count; si2++)
        {
            _camStage = stages[si2];
            for (float uu = 0; uu <= 1; uu += 0.02f) marks.Add((CameraAt(uu).pos, colors[si2]));
            marks.Add((CameraAt(0.5f).look, 0x0000FF));
        }
        for (int k = 0; k < Crowd; k++) marks.Add((new Vector3(_px[k], 0, _pz[k]), 0xFF2222));
        SavePng(map.Tex, M, M, Path.Combine(outDir, "map.png"), marks, p => ((p.X - (cx - half)) / (2 * half) * M, (p.Z - (cz - half)) / (2 * half) * M));
        Log(outDir, $"harta: x {cx - half:0.0}..{cx + half:0.0}, z {cz - half:0.0}..{cz + half:0.0} pe {M}px; cam0 {_cam0}, dir {_camDir0}");
        return 0;
    }

    private static void Log(string dir, string line) { File.AppendAllText(Path.Combine(dir, "log.txt"), line + Environment.NewLine); }

    private static void SavePng(ID3D11Texture2D tex, int w, int h, string path, List<(Vector3 p, uint rgb)> marks = null, Func<Vector3, (float x, float y)> proj = null)
    {
        using var staging = _dev.CreateTexture2D(new Texture2DDescription
        {
            Width = (uint)w, Height = (uint)h, MipLevels = 1, ArraySize = 1, Format = Format.B8G8R8A8_UNorm,
            SampleDescription = new SampleDescription(1, 0), Usage = ResourceUsage.Staging, CPUAccessFlags = CpuAccessFlags.Read,
        });
        _ctx.CopyResource(staging, tex);
        var m = _ctx.Map(staging, 0, MapMode.Read, Vortice.Direct3D11.MapFlags.None);
        var raw = new byte[h * (w * 3 + 1)];
        for (int y = 0; y < h; y++)
        {
            byte* row = (byte*)m.DataPointer + y * m.RowPitch;
            int o = y * (w * 3 + 1); raw[o++] = 0;
            for (int x = 0; x < w; x++) { raw[o++] = row[x * 4 + 2]; raw[o++] = row[x * 4 + 1]; raw[o++] = row[x * 4]; }
        }
        _ctx.Unmap(staging, 0);
        if (marks != null)
            foreach (var (mp, rgb) in marks)
            {
                var (mx, my) = proj(mp);
                for (int dy = -4; dy <= 4; dy++) for (int dx = -4; dx <= 4; dx++)
                {
                    int x = (int)mx + dx, y = (int)my + dy;
                    if (x < 0 || y < 0 || x >= w || y >= h) continue;
                    int o = y * (w * 3 + 1) + 1 + x * 3;
                    raw[o] = (byte)(rgb >> 16); raw[o + 1] = (byte)(rgb >> 8); raw[o + 2] = (byte)rgb;
                }
            }
        using var fs = File.Create(path);
        void Chunk(string type, byte[] data)
        {
            var len = BitConverter.GetBytes(data.Length); Array.Reverse(len); fs.Write(len);
            var td = System.Text.Encoding.ASCII.GetBytes(type).Concat(data).ToArray();
            fs.Write(td);
            var crc = BitConverter.GetBytes(Crc(td)); Array.Reverse(crc); fs.Write(crc);
        }
        fs.Write(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 });
        var ihdr = new byte[13];
        var bw = BitConverter.GetBytes(w); Array.Reverse(bw); bw.CopyTo(ihdr, 0);
        var bh = BitConverter.GetBytes(h); Array.Reverse(bh); bh.CopyTo(ihdr, 4);
        ihdr[8] = 8; ihdr[9] = 2;
        Chunk("IHDR", ihdr);
        using (var ms = new MemoryStream())
        {
            using (var z = new ZLibStream(ms, CompressionLevel.Fastest, true)) z.Write(raw);
            Chunk("IDAT", ms.ToArray());
        }
        Chunk("IEND", Array.Empty<byte>());
    }

    private static uint[] _crcTable;
    private static uint Crc(byte[] data)
    {
        if (_crcTable == null)
        {
            _crcTable = new uint[256];
            for (uint n = 0; n < 256; n++) { uint c = n; for (int k = 0; k < 8; k++) c = (c & 1) != 0 ? 0xEDB88320 ^ (c >> 1) : c >> 1; _crcTable[n] = c; }
        }
        uint crc = 0xFFFFFFFF;
        foreach (byte b in data) crc = _crcTable[(crc ^ b) & 0xFF] ^ (crc >> 8);
        return crc ^ 0xFFFFFFFF;
    }
}
