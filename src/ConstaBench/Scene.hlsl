// CONSTA Bench – scenă procedurală randată integral pe placa video (raymarching):
// canion cu teren fractal, lacuri reflectorizante, sfere de lumină, umbre moi, ocluzie ambientală și ceață volumetrică.
// Nu folosește texturi: tot ce vezi e calculat pe pixel, deci încarcă GPU-ul la maximum și scalează cu rezoluția.

cbuffer Params : register(b0)
{
    float2 Res;
    float  Time;
    float  Quality;   // nivelul de detaliu: 0 = Lejer, 1 = Normal, 2 = Greu, 3 = Extrem (Greu + supersampling); -1 = doar cerul (etapa CPU)
    float  Progress;  // 0..1, bara de progres de jos (etapa curentă)
    float  Fps;       // FPS-ul afișat în colț (mediat pe 0,25 s)
    float  Stage;     // etapa curentă (1..StageCount), 0 = test simplu
    float  Fade;      // 0..1, trecerea între etape (negru)
};

static const int STAGES = 4;

// ---------------- etapa CPU: entități desenate una câte una (multe apeluri de desen, ca un server plin) ----------------
cbuffer Ent : register(b1)
{
    float4 EntPos;    // x, y (NDC), mărime, raport ecran
    float4 EntCol;
};

struct QOut { float4 pos : SV_Position; float2 uv : TEXCOORD0; };

QOut VSQuad(uint id : SV_VertexID)
{
    static const float2 C[6] = { float2(-1,-1), float2(-1,1), float2(1,1), float2(-1,-1), float2(1,1), float2(1,-1) };
    QOut o;
    float2 c = C[id];
    o.pos = float4(EntPos.xy + c * float2(EntPos.z / EntPos.w, EntPos.z), 0, 1);
    o.uv = c;
    return o;
}

float4 PSQuad(QOut i) : SV_Target
{
    float d = length(i.uv);
    float a = saturate(1.0 - d);
    clip(a - 0.01);
    return float4(EntCol.rgb * (0.4 + a * 1.4), 1);
}

struct VSOut { float4 pos : SV_Position; float2 uv : TEXCOORD0; };

VSOut VS(uint id : SV_VertexID)
{
    VSOut o;
    float2 uv = float2((id << 1) & 2, id & 2);
    o.pos = float4(uv * float2(2, -2) + float2(-1, 1), 0, 1);
    o.uv = uv;
    return o;
}

float hash12(float2 p) { float3 p3 = frac(float3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return frac((p3.x + p3.y) * p3.z); }

float noise(float2 p)
{
    float2 i = floor(p), f = frac(p);
    float2 u = f * f * (3.0 - 2.0 * f);
    return lerp(lerp(hash12(i), hash12(i + float2(1, 0)), u.x), lerp(hash12(i + float2(0, 1)), hash12(i + float2(1, 1)), u.x), u.y);
}

static const float2x2 ROT = float2x2(1.6, 1.2, -1.2, 1.6);

float fbm(float2 p, int oct)
{
    float v = 0, a = 0.5;
    [loop] for (int i = 0; i < oct; i++) { v += a * noise(p); p = mul(ROT, p); a *= 0.5; }
    return v;
}

int Oct() { return Quality < 0.5 ? 6 : Quality < 1.5 ? 8 : 11; }

float terrainH(float2 xz, int oct)
{
    float h = fbm(xz * 0.045, oct);
    float ridge = 1.0 - abs(noise(xz * 0.02) * 2.0 - 1.0);
    // canionul: o vale care șerpuiește pe traseul camerei
    float valley = smoothstep(0.0, 18.0, abs(xz.y - sin(xz.x * 0.025) * 22.0));
    return (h * 26.0 + ridge * 10.0) * (0.25 + 0.75 * valley) - 6.0;
}

static const float WATER = -2.6;

// x = distanța, y = materialul (1 teren, 2 sferă de lumină, 3 apă)
float2 map(float3 p, int oct)
{
    float t = (p.y - terrainH(p.xz, oct)) * 0.45;
    float2 res = float2(t, 1);
    float w = p.y - WATER;
    if (w < res.x) res = float2(w, 3);
    // sfere de lumină care plutesc deasupra canionului (repetate în spațiu)
    float3 q = p;
    q.xz = p.xz - 36.0 * round(p.xz / 36.0);
    q.y -= 7.0 + sin(Time * 0.9 + round(p.x / 36.0) * 1.7) * 2.0;
    float s = length(q) - 1.3;
    if (s < res.x) res = float2(s, 2);
    return res;
}

float3 normalAt(float3 p, float t)
{
    float e = 0.002 * t + 0.01;
    int oct = Oct();
    float2 k = float2(1, -1);
    return normalize(k.xyy * map(p + k.xyy * e, oct).x + k.yyx * map(p + k.yyx * e, oct).x +
                     k.yxy * map(p + k.yxy * e, oct).x + k.xxx * map(p + k.xxx * e, oct).x);
}

float softShadow(float3 ro, float3 rd)
{
    int steps = Quality < 1.5 ? 48 : 96;
    float res = 1.0, t = 0.2;
    [loop] for (int i = 0; i < steps; i++)
    {
        float h = map(ro + rd * t, 6).x;
        res = min(res, 10.0 * h / t);
        t += clamp(h, 0.15, 3.0);
        if (res < 0.002 || t > 120.0) break;
    }
    return saturate(res);
}

float ambientOcc(float3 p, float3 n)
{
    int steps = Quality < 0.5 ? 3 : Quality < 1.5 ? 5 : 8;
    float occ = 0, sca = 1;
    [loop] for (int i = 0; i < steps; i++)
    {
        float h = 0.1 + 0.6 * i / (float)steps;
        occ += (h - map(p + n * h, 6).x) * sca;
        sca *= 0.85;
    }
    return saturate(1.0 - 1.6 * occ);
}

float3 sky(float3 rd, float3 sunDir, float night)
{
    float3 day = lerp(float3(0.55, 0.68, 0.9), float3(0.12, 0.25, 0.6), saturate(rd.y * 1.6));
    float3 dusk = lerp(float3(0.95, 0.45, 0.25), float3(0.15, 0.1, 0.3), saturate(rd.y * 2.0));
    float3 col = lerp(day, dusk, saturate(night * 1.5));
    col = lerp(col, float3(0.01, 0.015, 0.04), saturate(night * 1.4 - 0.4));
    float sd = saturate(dot(rd, sunDir));
    col += float3(1.0, 0.75, 0.45) * pow(sd, 400.0) * 6.0 * (1.0 - night);
    col += float3(1.0, 0.55, 0.3) * pow(sd, 8.0) * 0.35;
    // stele noaptea
    float st = step(0.9985, hash12(floor(rd.xz / (rd.y + 0.2) * 300.0)));
    col += st * saturate(night - 0.4) * saturate(rd.y * 4.0);
    return col;
}

float3 render(float3 ro, float3 rd)
{
    float cycle = frac(Time / 60.0);
    float night = smoothstep(0.3, 0.85, cycle);                 // ziua trece în noapte pe parcursul testului
    float3 sunDir = normalize(float3(0.6, lerp(0.55, -0.05, night), -0.4));
    int steps = Quality < 0.5 ? 110 : Quality < 1.5 ? 180 : 320;
    int oct = Oct();

    float t = 0.5; float2 h = 0; float glow = 0;
    [loop] for (int i = 0; i < steps; i++)
    {
        float3 p = ro + rd * t;
        h = map(p, oct);
        if (h.y == 2) glow += 0.015 / (0.02 + h.x * h.x);
        if (abs(h.x) < 0.0015 * t || t > 260.0) break;
        t += h.x;
    }

    float3 col = sky(rd, sunDir, night);
    float3 orb = float3(1.0, 0.45, 0.15) * lerp(0.6, 1.0, night);
    if (t < 260.0)
    {
        float3 p = ro + rd * t;
        float3 n = normalAt(p, t);
        float3 albedo;
        if (h.y == 2) return orb * 6.0;
        if (h.y == 3)
        {
            // apă: reflexie ieftină a cerului + valuri
            n = normalize(float3(noise(p.xz * 2.0 + Time) - 0.5, 6.0, noise(p.zx * 2.0 - Time) - 0.5));
            float3 rr = reflect(rd, n);
            float fres = pow(1.0 - saturate(dot(-rd, n)), 4.0);
            albedo = lerp(float3(0.02, 0.05, 0.07), sky(rr, sunDir, night), 0.25 + 0.75 * fres);
            col = albedo;
        }
        else
        {
            float slope = n.y;
            float3 rock = lerp(float3(0.32, 0.22, 0.16), float3(0.5, 0.42, 0.36), noise(p.xz * 0.6));
            float3 grass = float3(0.18, 0.26, 0.09);
            float3 snow = float3(0.92, 0.94, 1.0);
            albedo = lerp(rock, grass, smoothstep(0.7, 0.9, slope) * (1.0 - smoothstep(6.0, 14.0, p.y)));
            albedo = lerp(albedo, snow, smoothstep(14.0, 20.0, p.y + noise(p.xz) * 4.0) * smoothstep(0.55, 0.8, slope));

            float dif = saturate(dot(n, sunDir));
            // Lejer: fără umbre moi (ca setările „Low”)
            float sha = dif > 0.001 ? (Quality < 0.5 ? 1.0 : softShadow(p + n * 0.05, sunDir)) : 0.0;
            float occ = ambientOcc(p, n);
            float3 sun = float3(1.3, 1.0, 0.75) * dif * sha * (1.0 - night);
            float3 amb = lerp(float3(0.35, 0.45, 0.65), float3(0.04, 0.05, 0.12), night) * occ * (0.5 + 0.5 * n.y);
            // lumina sferelor (aproape de ele terenul se încălzește noaptea)
            float3 q = p; q.xz = p.xz - 36.0 * round(p.xz / 36.0); q.y -= 7.0;
            float3 orbL = orb * 18.0 / (1.0 + dot(q, q)) * night;
            col = albedo * (sun + amb + orbL);
        }
        // ceață atmosferică
        float fog = 1.0 - exp(-0.00012 * t * t);
        col = lerp(col, sky(rd, sunDir, night) * 0.9, fog);
    }
    col += orb * glow * 0.02;
    return col;
}

float3 camPath(float tm)
{
    float x = tm * 9.0;
    return float3(x, 0, sin(x * 0.025) * 22.0);
}

// ---------------- FPS în colț (cifre cu 7 segmente, fără texturi) ----------------
float segDist(float2 p, float2 a, float2 b) { float2 pa = p - a, ba = b - a; float h = saturate(dot(pa, ba) / dot(ba, ba)); return length(pa - ba * h); }

// biții segmentelor: a=1 b=2 c=4 d=8 e=16 f=32 g=64
static const int DIG[10] = { 63, 6, 91, 79, 102, 109, 125, 7, 127, 111 };

float sevenSeg(float2 p, int m)
{
    float d = 1e3;
    float2 A = float2(0.06, 0.06), B = float2(0.54, 0.06), C = float2(0.54, 0.5), D = float2(0.54, 0.94), E = float2(0.06, 0.94), F = float2(0.06, 0.5);
    if (m & 1)  d = min(d, segDist(p, A, B));
    if (m & 2)  d = min(d, segDist(p, B, C));
    if (m & 4)  d = min(d, segDist(p, C, D));
    if (m & 8)  d = min(d, segDist(p, E, D));
    if (m & 16) d = min(d, segDist(p, F, E));
    if (m & 32) d = min(d, segDist(p, A, F));
    if (m & 64) d = min(d, segDist(p, F, C));
    return d;
}

float3 hud(float2 px, float3 col)
{
    float sz = max(22.0, Res.y * 0.03);
    float2 org = float2(sz * 1.1, sz * 1.0);
    float2 bmin = org - sz * 0.5, bmax = org + float2(sz * 0.75 * 8.0, sz) + sz * 0.5;
    if (all(px > bmin) && all(px < bmax)) col = lerp(col, float3(0.02, 0.025, 0.04), 0.7);
    float2 q = (px - org) / sz;
    if (q.y < 0 || q.y > 1 || q.x < 0 || q.x > 6.0) return col;
    int idx = (int)floor(q.x / 0.75);
    float2 c = float2(q.x - idx * 0.75, q.y);
    int fps = (int)round(Fps);
    int m = 0;
    if (idx == 0) m = 113;       // F
    else if (idx == 1) m = 115;  // P
    else if (idx == 2) m = 109;  // S
    else if (idx >= 4 && fps > 0)
    {
        int digits = fps >= 1000 ? 4 : fps >= 100 ? 3 : fps >= 10 ? 2 : 1;
        int n = idx - 4;
        if (n < digits)
        {
            int dv = fps;
            int pw = digits - 1 - n;
            [unroll] for (int k = 0; k < 3; k++) if (k < pw) dv /= 10;
            m = DIG[dv % 10];
        }
    }
    if (m == 0) return col;
    float d = sevenSeg(c, m);
    float a = 1.0 - smoothstep(0.05, 0.085, d);
    float3 tc = idx < 3 ? float3(0.45, 0.72, 1.0) : float3(1.0, 1.0, 1.0);
    return lerp(col, tc, a);
}

// pătrățelele din dreapta sus: etapa curentă
float3 stageHud(float2 px, float3 col)
{
    if (Stage < 0.5) return col;
    float sz = max(14.0, Res.y * 0.016), gap = sz * 0.6;
    float2 org = float2(Res.x - (sz + gap) * STAGES - sz, sz * 1.4);
    [unroll] for (int k = 0; k < STAGES; k++)
    {
        float2 a = org + float2(k * (sz + gap), 0), b = a + sz;
        if (all(px >= a) && all(px <= b))
        {
            float done = k + 1 < Stage ? 1.0 : k + 1 == Stage ? 0.85 : 0.0;
            float3 on = k + 1 == Stage ? float3(0.04, 0.52, 1.0) : float3(0.75, 0.82, 0.95);
            col = lerp(float3(0.06, 0.07, 0.1), on, done > 0 ? 1.0 : 0.25);
        }
    }
    return col;
}

float4 PS(VSOut i) : SV_Target
{
    // etapa CPU: fundal simplu, ca placa video să nu limiteze; greul îl duce procesorul
    if (Quality < -0.5)
    {
        float2 q = i.uv - 0.5;
        float3 bg = lerp(float3(0.02, 0.03, 0.06), float3(0.05, 0.08, 0.16), 1.0 - i.uv.y);
        // grila orașului
        float2 g = abs(frac(i.uv * float2(Res.x / Res.y, 1.0) * 14.0) - 0.5);
        bg += float3(0.03, 0.05, 0.1) * step(0.47, max(g.x, g.y));
        bg *= 1.0 - dot(q, q) * 0.8;
        bg = hud(i.uv * Res, bg);
        bg = stageHud(i.uv * Res, bg);
        if (i.uv.y > 0.994 && i.uv.x < Progress) bg = lerp(bg, float3(0.04, 0.52, 1.0), 0.9);
        return float4(bg * (1.0 - Fade), 1);
    }

    float tm = Time;
    float3 ro = camPath(tm);
    ro.y = max(terrainH(ro.xz, 5), WATER) + 5.5 + sin(tm * 0.35) * 2.0;
    float3 ta = camPath(tm + 2.5); ta.y = ro.y - 1.2;
    float3 fw = normalize(ta - ro);
    float3 rt = normalize(cross(float3(0, 1, 0), fw));
    float3 up = cross(fw, rt);

    float3 col = 0;
    // Extrem: 4 eșantioane pe pixel (supersampling) → de 4 ori mai greu
    int ss = Quality > 2.5 ? 2 : 1;
    [loop] for (int y = 0; y < ss; y++)
    [loop] for (int x = 0; x < ss; x++)
    {
        float2 off = (float2(x, y) + 0.5) / ss - 0.5;
        float2 p = ((i.uv * Res + off) * 2.0 - Res) / Res.y;
        p.y = -p.y;
        float3 rd = normalize(p.x * rt + p.y * up + 1.7 * fw);
        col += render(ro, rd);
    }
    col /= (float)(ss * ss);

    // ton cinematic + vinietă
    col = col / (1.0 + col);
    col = pow(saturate(col), 0.4545);
    float2 v = i.uv - 0.5;
    col *= 1.0 - dot(v, v) * 0.7;

    col = hud(i.uv * Res, col);
    col = stageHud(i.uv * Res, col);

    // bara de progres
    if (i.uv.y > 0.994 && i.uv.x < Progress) col = lerp(col, float3(0.04, 0.52, 1.0), 0.9);
    return float4(col * (1.0 - Fade), 1);
}
