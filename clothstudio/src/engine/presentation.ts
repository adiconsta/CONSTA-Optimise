// Prezentarea hainelor: afiș cu față / spate / stânga / dreapta și video 360°.
import type { Viewport } from './viewport';

export interface PresentOptions {
  title: string;
  subtitle: string;
  withBody: boolean;
  theme: 'navy' | 'black' | 'light';
}

const THEMES = {
  navy: { bg0: '#132338', bg1: '#070d16', glow: 'rgba(62,142,154,0.28)', text: '#eae3d2', accent: '#c8a15a', muted: '#8a97a6', floor: 'rgba(0,0,0,0.45)' },
  black: { bg0: '#1c1c1e', bg1: '#050505', glow: 'rgba(200,161,90,0.16)', text: '#f2efe6', accent: '#c8a15a', muted: '#8c8c8c', floor: 'rgba(0,0,0,0.6)' },
  light: { bg0: '#f4f1ea', bg1: '#d9d3c6', glow: 'rgba(200,161,90,0.25)', text: '#1a1a1a', accent: '#8a6a2e', muted: '#6b665c', floor: 'rgba(0,0,0,0.18)' },
};

async function ensureFonts() {
  try { await Promise.all([document.fonts.load('700 40px "Cinzel"'), document.fonts.load('600 20px "Segoe UI"')]); } catch { /* fonturile de sistem */ }
}

function background(ctx: CanvasRenderingContext2D, w: number, h: number, t: typeof THEMES.navy) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, t.bg0); g.addColorStop(1, t.bg1);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const r = ctx.createRadialGradient(w / 2, h * 1.05, 0, w / 2, h * 1.05, w * 0.7);
  r.addColorStop(0, t.glow); r.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = r; ctx.fillRect(0, 0, w, h);
}

/** umbra de sub haină, ca să nu plutească */
function floorShadow(ctx: CanvasRenderingContext2D, cx: number, y: number, rw: number, t: typeof THEMES.navy) {
  const g = ctx.createRadialGradient(cx, y, 0, cx, y, rw);
  g.addColorStop(0, t.floor); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.scale(1, 0.18); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, y / 0.18, rw, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}

/** Afișul: cele 4 laturi una lângă alta, titlu și subtitlu. PNG 3840 x 2160. */
export async function makePoster(vp: Viewport, o: PresentOptions): Promise<Blob> {
  await ensureFonts();
  if (o.withBody) await vp.waitBody(10000);
  const W = 3840, H = 2160;
  const t = THEMES[o.theme];
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!;
  background(ctx, W, H, t);

  // titlul
  ctx.fillStyle = t.text;
  ctx.font = '700 104px "Cinzel", serif';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(o.title, 150, 230);
  ctx.fillStyle = t.accent;
  ctx.fillRect(150, 268, 220, 6);
  if (o.subtitle) { ctx.fillStyle = t.muted; ctx.font = '500 44px "Segoe UI", sans-serif'; ctx.fillText(o.subtitle, 150, 350); }

  const views: [number, string][] = [[0, 'Față'], [180, 'Spate'], [90, 'Stânga'], [270, 'Dreapta']];
  const pw = 880, ph = 1560, gap = (W - 300 - pw * 4) / 3, top = 440;
  views.forEach(([yaw, label], i) => {
    const x = 150 + i * (pw + gap);
    floorShadow(ctx, x + pw / 2, top + ph - 40, pw * 0.42, t);
    const shot = vp.capture(yaw, pw, ph, o.withBody);
    ctx.drawImage(shot, x, top);
    ctx.fillStyle = t.muted;
    ctx.font = '600 40px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + pw / 2, top + ph + 80);
    ctx.textAlign = 'left';
  });

  ctx.fillStyle = t.muted;
  ctx.font = '500 30px "Segoe UI", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('CONSTA Cloth Studio', W - 150, 230);
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('Nu am putut face afișul'))), 'image/png'));
}

/** Video 360°: haina se rotește complet în `seconds` secunde. MP4 dacă se poate, altfel WebM. */
export async function makeTurntable(vp: Viewport, o: PresentOptions, seconds: number, onProgress: (p: number) => void): Promise<{ blob: Blob; ext: string }> {
  await ensureFonts();
  if (o.withBody) await vp.waitBody(10000);
  const W = 1080, H = 1350, fps = 30;
  const t = THEMES[o.theme];
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!;
  const frames = Math.round(seconds * fps);
  const draw = (i: number) => {
    background(ctx, W, H, t);
    floorShadow(ctx, W / 2, H - 170, W * 0.36, t);
    const shot = vp.capture((i / frames) * 360, W, H - 160, o.withBody);
    ctx.drawImage(shot, 0, 20);
    ctx.fillStyle = t.text; ctx.font = '700 52px "Cinzel", serif'; ctx.textAlign = 'center';
    ctx.fillText(o.title, W / 2, H - 70);
    if (o.subtitle) { ctx.fillStyle = t.muted; ctx.font = '500 24px "Segoe UI", sans-serif'; ctx.fillText(o.subtitle, W / 2, H - 32); }
  };

  // MP4 (H.264) cadru cu cadru: viteza e exactă, oricât de repede randează placa video
  if (typeof VideoEncoder !== 'undefined') {
    const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({ target, video: { codec: 'avc', width: W, height: H, frameRate: fps }, fastStart: 'in-memory' });
    let failed: Error | null = null;
    const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { failed = e as Error; } });
    const config: VideoEncoderConfig = { codec: 'avc1.640032', width: W, height: H, bitrate: 14_000_000, framerate: fps };
    const support = await VideoEncoder.isConfigSupported(config);
    if (support.supported) {
      enc.configure(config);
      for (let i = 0; i < frames; i++) {
        draw(i);
        const frame = new VideoFrame(cv, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
        enc.encode(frame, { keyFrame: i % (fps * 2) === 0 });
        frame.close();
        if (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 0));
        if (i % 3 === 0) { onProgress(i / frames); await new Promise((r) => setTimeout(r, 0)); }
        if (failed) throw failed;
      }
      await enc.flush();
      enc.close();
      muxer.finalize();
      onProgress(1);
      return { blob: new Blob([target.buffer], { type: 'video/mp4' }), ext: 'mp4' };
    }
    enc.close();
  }

  // rezervă: înregistrare în timp real (WebM)
  const types = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  const mime = types.find((m) => MediaRecorder.isTypeSupported(m)) ?? 'video/webm';
  const stream = cv.captureStream(0);
  const track = stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void };
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 16_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise<void>((res) => { rec.onstop = () => res(); });
  draw(0);
  rec.start();
  for (let i = 0; i <= frames; i++) {
    draw(i);
    track.requestFrame?.();
    onProgress(i / frames);
    await new Promise((r) => setTimeout(r, 1000 / fps));
  }
  rec.stop();
  await done;
  return { blob: new Blob(chunks, { type: mime.split(';')[0] }), ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' };
}
