// CONSTA-Optimise — site + API licențe + update-uri. Bun, un singur fișier (Railway Function).
import { SQL, S3Client } from "bun";

const E = Bun.env;
const DB_URL = E.DATABASE_URL || "sqlite://consta-dev.db";
const PG = !DB_URL.startsWith("sqlite");
const db = new SQL(DB_URL);
const DISCORD = E.DISCORD_CONTACT || "";
const DISCORD_URL = E.DISCORD_INVITE || "";
const TOKEN_DAYS = 14;
const DAY = 86400000;

// ---------------- DB ----------------
const BIG = PG ? "BIGINT" : "INTEGER";
for (const q of [
  `CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, pass TEXT NOT NULL, name TEXT, role TEXT NOT NULL DEFAULT 'user', created ${BIG} NOT NULL, last_login ${BIG})`,
  `CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires ${BIG} NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS licenses(user_id TEXT PRIMARY KEY, lid TEXT NOT NULL, expires ${BIG} NOT NULL, max_devices INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0, note TEXT, created ${BIG} NOT NULL, updated ${BIG} NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS devices(id TEXT PRIMARY KEY, user_id TEXT NOT NULL, machine TEXT NOT NULL, name TEXT, refresh TEXT NOT NULL, version TEXT, first_seen ${BIG} NOT NULL, last_seen ${BIG} NOT NULL, UNIQUE(user_id, machine))`,
  `CREATE TABLE IF NOT EXISTS releases(id TEXT PRIMARY KEY, version TEXT NOT NULL, notes TEXT, file_key TEXT NOT NULL, size ${BIG} NOT NULL, sha256 TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0, created ${BIG} NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY, at ${BIG} NOT NULL, actor TEXT, action TEXT NOT NULL, detail TEXT)`,
]) await db.unsafe(q);

const num = (v: any) => Number(v ?? 0);
const now = () => Date.now();
const rid = (n = 16) => Buffer.from(crypto.getRandomValues(new Uint8Array(n))).toString("hex");
const sha = (s: string) => new Bun.CryptoHasher("sha256").update(s).digest("hex");
const audit = (actor: string, action: string, detail = "") =>
  db`INSERT INTO audit ${db({ id: rid(8), at: now(), actor, action, detail: detail.slice(0, 500) })}`.catch(() => {});

// ---------------- Cont administrator (fără email) ----------------
const ADMIN_USER = (E.ADMIN_USER || "").toLowerCase().trim();
if (ADMIN_USER && E.ADMIN_PASSWORD) {
  const [ex] = await db`SELECT id FROM users WHERE email = ${ADMIN_USER}`;
  if (!ex) await db`INSERT INTO users ${db({ id: "adm" + rid(5), email: ADMIN_USER, pass: await Bun.password.hash(E.ADMIN_PASSWORD), name: "Administrator", role: "admin", created: now(), last_login: 0 })}`;
  await db`UPDATE users SET role = 'user' WHERE role = 'admin' AND email <> ${ADMIN_USER}`;
}

// ---------------- Storage (bucket Railway / local) ----------------
const s3 = E.S3_BUCKET ? new S3Client({
  accessKeyId: E.S3_ACCESS_KEY_ID, secretAccessKey: E.S3_SECRET_ACCESS_KEY, bucket: E.S3_BUCKET,
  endpoint: E.S3_ENDPOINT, region: E.S3_REGION || "auto", virtualHostedStyle: E.S3_VIRTUAL_HOSTED === "true",
}) : null;
const store = {
  put: (key: string, data: ArrayBuffer) => s3 ? s3.write(key, data) : Bun.write(`./uploads/${key}`, data),
  del: async (key: string) => { try { s3 ? await s3.delete(key) : await Bun.file(`./uploads/${key}`).delete(); } catch {} },
  url: (key: string) => s3 ? s3.presign(key, { expiresIn: 900 }) : `/_files/${encodeURIComponent(key)}`,
};

// ---------------- Semnare token (ECDSA P-256) ----------------
const b64u = (b: Uint8Array) => Buffer.from(b).toString("base64url");
let PRIV: CryptoKey, PUB_B64: string;
if (E.LICENSE_PRIVATE_KEY) {
  PRIV = await crypto.subtle.importKey("pkcs8", Buffer.from(E.LICENSE_PRIVATE_KEY, "base64"), { name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
  const jwk = await crypto.subtle.exportKey("jwk", PRIV); delete jwk.d; jwk.key_ops = ["verify"];
  const pub = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, true, ["verify"]);
  PUB_B64 = Buffer.from(await crypto.subtle.exportKey("spki", pub)).toString("base64");
} else {
  console.warn("LICENSE_PRIVATE_KEY lipseste: folosesc o cheie temporara (doar pentru test!)");
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  PRIV = k.privateKey; PUB_B64 = Buffer.from(await crypto.subtle.exportKey("spki", k.publicKey)).toString("base64");
}
async function signToken(p: object) {
  const body = b64u(new TextEncoder().encode(JSON.stringify(p)));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, PRIV, new TextEncoder().encode(body)));
  return body + "." + b64u(sig);
}
const SECRET = E.SESSION_SECRET || sha(E.LICENSE_PRIVATE_KEY || "dev-secret");
const csrfOf = (t: string) => sha(SECRET + "|csrf|" + t).slice(0, 32);

// ---------------- Licențe ----------------
type User = { id: string; email: string; name: string; role: string; created: number; last_login: number; pass: string };
type Lic = { user_id: string; lid: string; expires: number; max_devices: number; revoked: number; note: string };
async function getLic(uid: string): Promise<Lic | null> {
  const [l] = await db`SELECT * FROM licenses WHERE user_id = ${uid}`;
  return l ? { ...l, expires: num(l.expires), max_devices: num(l.max_devices), revoked: num(l.revoked) } : null;
}
function licState(u: User, l: Lic | null): "active" | "none" | "expired" | "revoked" {
  if (u.role === "admin") return "active";
  if (!l) return "none";
  if (l.revoked) return "revoked";
  if (l.expires !== 0 && l.expires < now()) return "expired";
  return "active";
}
const fmtDate = (ms: number) => new Date(ms).toLocaleDateString("ro-RO", { day: "2-digit", month: "2-digit", year: "numeric" });
const licLabel = (u: User, l: Lic | null) => u.role === "admin" && !l ? "Admin · nelimitat" : !l ? "Fără licență" : l.expires === 0 ? "Pe viață" : `Până la ${fmtDate(l.expires)}`;
const STATE_MSG: Record<string, string> = {
  none: "Contul nu are încă o licență activă. Intră pe site pentru detalii.",
  expired: "Licența ta a expirat. Contactează-ne pentru prelungire.",
  revoked: "Licența a fost suspendată. Contactează-ne pe Discord.",
};
async function grant(actor: string, uid: string, f: { lifetime: boolean; days: number; devices: number; note: string }) {
  const cur = await getLic(uid);
  const base = cur && cur.expires > now() ? cur.expires : now();
  const expires = f.lifetime ? 0 : base + Math.max(1, f.days) * DAY;
  const row = { lid: cur?.lid || rid(4).toUpperCase(), expires, max_devices: Math.max(1, f.devices || 2), revoked: 0, note: f.note || cur?.note || "", updated: now() };
  if (cur) await db`UPDATE licenses SET ${db(row)} WHERE user_id = ${uid}`;
  else await db`INSERT INTO licenses ${db({ user_id: uid, created: now(), ...row })}`;
  await audit(actor, "grant", `${uid} ${f.lifetime ? "lifetime" : f.days + "z"} dev=${row.max_devices}`);
}
async function setRevoked(actor: string, uid: string, revoked: boolean) {
  await db`UPDATE licenses SET revoked = ${revoked ? 1 : 0}, updated = ${now()} WHERE user_id = ${uid}`;
  if (revoked) await db`DELETE FROM devices WHERE user_id = ${uid}`;
  await audit(actor, revoked ? "revoke" : "unrevoke", uid);
}

// ---------------- Utilitare HTTP ----------------
const esc = (s: any) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const json = (o: any, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });
const redirect = (to: string, headers: Record<string, string> = {}) => new Response(null, { status: 303, headers: { Location: to, ...headers } });
const cookies = (r: Request) => Object.fromEntries((r.headers.get("cookie") || "").split(";").map(c => c.trim().split("=").map(decodeURIComponent)).filter(p => p[0]));
const ipOf = (r: Request, srv: any) => (r.headers.get("x-forwarded-for") || "").split(",")[0].trim() || srv.requestIP(r)?.address || "?";
const hits = new Map<string, { n: number; t: number }>();
function limited(key: string, max = 10, win = 600000) {
  const h = hits.get(key); const t = now();
  if (!h || h.t < t) { hits.set(key, { n: 1, t: t + win }); return false; }
  return ++h.n > max;
}
const validEmail = (e: string) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e);
const verCmp = (a: string, b: string) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };

async function webUser(r: Request): Promise<{ u: User; token: string } | null> {
  const t = cookies(r).cs; if (!t) return null;
  const [row] = await db`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ${sha(t)} AND s.expires > ${now()}`;
  return row ? { u: row as User, token: t } : null;
}
async function login(uid: string) {
  const t = rid(32);
  await db`DELETE FROM sessions WHERE expires < ${now()}`;
  await db`INSERT INTO sessions ${db({ token: sha(t), user_id: uid, expires: now() + 30 * DAY })}`;
  await db`UPDATE users SET last_login = ${now()} WHERE id = ${uid}`;
  return `cs=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}${PG ? "; Secure" : ""}`;
}
async function latest() {
  const rows = await db`SELECT * FROM releases WHERE published = 1`;
  return rows.sort((a: any, b: any) => verCmp(b.version, a.version))[0] || null;
}

// ---------------- HTML ----------------
const I: Record<string, string> = {
  gauge: '<path d="M12 14l3.5-3.5"/><path d="M3.3 17a9 9 0 1 1 17.4 0"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  stack: '<rect x="4" y="4" width="16" height="6" rx="2"/><rect x="4" y="14" width="16" height="6" rx="2"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  pc: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
};
const ic = (n: string, s = 20) => `<svg class="i" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${I[n]}</svg>`;
const LOGO = `<svg viewBox="0 0 64 64" width="30" height="30"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity=".55"/></linearGradient></defs><rect x="3" y="3" width="58" height="58" rx="17" fill="#ffffff14" stroke="#ffffff38"/><path d="M43 21.5a15 15 0 1 0 0 21" fill="none" stroke="url(#lg)" stroke-width="6.5" stroke-linecap="round"/><path d="M34.5 16 26 33h6l-2.5 15L39 30h-6l1.5-14z" fill="#0a84ff"/></svg>`;
const CSS = `
:root{--bg:#05060a;--t:#f5f5f7;--t2:#a1a1aa;--t3:#6e6e78;--ac:#0a84ff;--ok:#30d158;--warn:#ffd60a;--bad:#ff453a;--r:22px}
*{box-sizing:border-box;margin:0}html{scroll-behavior:smooth}
body{font:15px/1.55 Inter,-apple-system,"SF Pro Text","Segoe UI Variable Text",system-ui,sans-serif;background:var(--bg);color:var(--t);min-height:100vh;overflow-x:hidden;-webkit-font-smoothing:antialiased;letter-spacing:-.011em}
.bg{position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none}.bg i{position:absolute;border-radius:50%;filter:blur(90px);opacity:.55;animation:drift 26s ease-in-out infinite alternate}
.bg i:nth-child(1){width:46vw;height:46vw;background:#0a3dff;top:-14vw;left:-8vw}.bg i:nth-child(2){width:40vw;height:40vw;background:#5e2bff;top:10vw;right:-12vw;animation-delay:-8s;opacity:.4}
.bg i:nth-child(3){width:36vw;height:36vw;background:#00b3ff;bottom:-16vw;left:30vw;animation-delay:-15s;opacity:.28}
.bg:after{content:"";position:absolute;inset:0;background:radial-gradient(ellipse at 50% 0%,transparent 0,rgba(5,6,10,.6) 70%)}
@keyframes drift{to{transform:translate(6vw,5vw) scale(1.15)}}
a{color:inherit;text-decoration:none}.wrap{max-width:1120px;margin:0 auto;padding:0 24px}.i{flex:none}
.glass{position:relative;background:linear-gradient(140deg,rgba(255,255,255,.11),rgba(255,255,255,.035) 45%,rgba(255,255,255,.06));backdrop-filter:blur(30px) saturate(170%);-webkit-backdrop-filter:blur(30px) saturate(170%);border:1px solid rgba(255,255,255,.13);border-radius:var(--r);box-shadow:inset 0 1px 0 rgba(255,255,255,.22),inset 0 -1px 0 rgba(255,255,255,.04),0 24px 60px -20px rgba(0,0,0,.6);overflow:hidden}
.glass:before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(420px circle at var(--mx,30%) var(--my,0%),rgba(255,255,255,.13),transparent 45%);opacity:.9;transition:opacity .3s}
.pad{padding:28px}.lift{transition:transform .45s cubic-bezier(.2,.8,.2,1),border-color .3s}.lift:hover{transform:translateY(-4px);border-color:rgba(255,255,255,.22)}
nav{position:sticky;top:14px;z-index:20;margin:14px auto 0;max-width:1120px;padding:0 16px}nav .glass{display:flex;align-items:center;gap:6px;height:58px;padding:0 10px 0 16px;border-radius:20px}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;font-size:15px;letter-spacing:-.02em;margin-right:auto}.brand span{color:var(--t3);font-weight:500}
.nl{padding:8px 14px;border-radius:12px;color:var(--t2);font-size:14px;font-weight:500;transition:.2s}.nl:hover{color:var(--t);background:rgba(255,255,255,.06)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 22px;border-radius:999px;font:600 14px/1 inherit;letter-spacing:-.01em;border:0;cursor:pointer;transition:transform .2s,background .2s,box-shadow .2s;white-space:nowrap}
.btn:active{transform:scale(.97)}.btn.p{background:#f5f5f7;color:#000}.btn.p:hover{background:#fff;box-shadow:0 8px 30px rgba(255,255,255,.18)}
.btn.g{background:rgba(255,255,255,.08);color:var(--t);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14),inset 0 1px 0 rgba(255,255,255,.12)}.btn.g:hover{background:rgba(255,255,255,.13)}
.btn.a{background:var(--ac);color:#fff}.btn.a:hover{box-shadow:0 8px 30px rgba(10,132,255,.45)}.btn.d{background:rgba(255,69,58,.14);color:#ff6961;box-shadow:inset 0 0 0 1px rgba(255,69,58,.3)}
.btn.s{height:34px;padding:0 15px;font-size:13px}.btn.w{width:100%}
h1{font-size:clamp(42px,6.4vw,80px);line-height:1.02;font-weight:700;letter-spacing:-.045em}h2{font-size:clamp(30px,4vw,48px);line-height:1.08;font-weight:700;letter-spacing:-.035em}h3{font-size:18px;font-weight:600;letter-spacing:-.02em}
.sh{background:linear-gradient(180deg,#fff 30%,rgba(255,255,255,.55));-webkit-background-clip:text;background-clip:text;color:transparent}.blue{color:#4da3ff}
.t2{color:var(--t2)}.t3{color:var(--t3)}.eyebrow{font-size:13px;font-weight:600;color:#4da3ff;letter-spacing:.02em;margin-bottom:14px;display:block}
.hero{padding:110px 0 40px;text-align:center}.hero p.lead{font-size:20px;line-height:1.5;color:var(--t2);max-width:640px;margin:22px auto 34px}.cta{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}
.win{max-width:920px;margin:70px auto 0;border-radius:28px;padding:0}.win .bar{display:flex;gap:7px;padding:16px 18px;border-bottom:1px solid rgba(255,255,255,.08)}.win .bar b{width:12px;height:12px;border-radius:50%;background:rgba(255,255,255,.18)}
.wgrid{display:grid;grid-template-columns:200px 1fr;min-height:360px}.side{border-right:1px solid rgba(255,255,255,.08);padding:18px 12px;text-align:left}.side div{padding:9px 12px;border-radius:10px;font-size:13px;color:var(--t2);margin-bottom:2px}.side div.on{background:rgba(255,255,255,.09);color:var(--t)}
.main{padding:24px;display:grid;grid-template-columns:repeat(3,1fr);gap:14px;text-align:left}.tile{border-radius:18px;padding:18px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08)}
.tile small{display:block;font-size:11px;color:var(--t3);font-weight:600;letter-spacing:.04em;text-transform:uppercase}.tile b{font-size:30px;font-weight:700;letter-spacing:-.03em}
.ring{width:110px;height:110px;border-radius:50%;margin:8px auto 4px;background:conic-gradient(var(--c) calc(var(--v)*1%),rgba(255,255,255,.08) 0);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 11px),#000 calc(100% - 10px));mask:radial-gradient(farthest-side,transparent calc(100% - 11px),#000 calc(100% - 10px));transition:--v 1s}
.rw{position:relative;text-align:center}.rw span{position:absolute;top:44px;left:0;right:0;font-size:22px;font-weight:700;letter-spacing:-.03em}
.meter{height:6px;border-radius:9px;background:rgba(255,255,255,.08);overflow:hidden;margin-top:10px}.meter i{display:block;height:100%;border-radius:9px;background:var(--ac)}
section{padding:110px 0}.center{text-align:center;max-width:720px;margin:0 auto 56px}.center p{color:var(--t2);font-size:18px;margin-top:16px}
.bento{display:grid;grid-template-columns:repeat(6,1fr);gap:16px}.bento>div{grid-column:span 2;min-height:230px;display:flex;flex-direction:column}.bento>.w3{grid-column:span 3}.bento>.w4{grid-column:span 4}
.bento p{color:var(--t2);margin-top:8px}.bi{width:44px;height:44px;border-radius:13px;display:grid;place-items:center;background:rgba(255,255,255,.08);box-shadow:inset 0 1px 0 rgba(255,255,255,.15);margin-bottom:auto;color:#fff}
.bento h3{margin-top:26px}.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.num{font-size:13px;font-weight:600;color:var(--t3);margin-bottom:34px;display:block}
details{border-bottom:1px solid rgba(255,255,255,.09);padding:22px 4px}summary{cursor:pointer;font-weight:600;font-size:17px;list-style:none;display:flex;justify-content:space-between}summary:after{content:"+";color:var(--t3);font-weight:400;font-size:22px;line-height:1;transition:.3s}
details[open] summary:after{transform:rotate(45deg)}details p{margin-top:12px;color:var(--t2);max-width:640px}
footer{padding:50px 0 40px;color:var(--t3);font-size:13px}footer .row{justify-content:space-between}
.rv{opacity:0;transform:translateY(28px) scale(.985);filter:blur(6px);transition:opacity .9s cubic-bezier(.2,.8,.2,1),transform .9s cubic-bezier(.2,.8,.2,1),filter .9s}.rv.in{opacity:1;transform:none;filter:none}
.auth{max-width:420px;margin:80px auto}.auth h2{font-size:32px}label{display:block;font-size:13px;font-weight:500;color:var(--t2);margin:18px 0 8px}
input,textarea,select{width:100%;height:46px;padding:0 15px;border-radius:13px;border:0;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);color:var(--t);font:inherit;outline:0;transition:box-shadow .2s,background .2s}
textarea{height:auto;padding:12px 15px}input:focus,textarea:focus,select:focus{background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 1px rgba(10,132,255,.9),0 0 0 4px rgba(10,132,255,.2)}select option{background:#1c1c1e}
.msg{padding:13px 16px;border-radius:14px;margin:18px 0;font-size:14px;font-weight:500}.msg.err{background:rgba(255,69,58,.12);color:#ff8a82;box-shadow:inset 0 0 0 1px rgba(255,69,58,.25)}.msg.ok{background:rgba(48,209,88,.12);color:#6ee391;box-shadow:inset 0 0 0 1px rgba(48,209,88,.25)}
.dash{display:grid;grid-template-columns:1.35fr 1fr;gap:16px;margin:28px 0 16px}.pill{white-space:nowrap;display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 11px;border-radius:999px;font-size:12px;font-weight:600}
.pill:before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}.p-ok{background:rgba(48,209,88,.14);color:#4cd97b}.p-no{background:rgba(255,214,10,.13);color:#ffd60a}.p-bad{background:rgba(255,69,58,.14);color:#ff6961}.p-adm{background:rgba(10,132,255,.16);color:#4da3ff}
table{width:100%;border-collapse:collapse;font-size:14px}th{text-align:left;font-size:12px;color:var(--t3);font-weight:500;padding:12px 10px;border-bottom:1px solid rgba(255,255,255,.08)}td{padding:14px 10px;border-bottom:1px solid rgba(255,255,255,.06);vertical-align:top}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.seg{display:inline-flex;padding:4px;border-radius:14px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);margin:26px 0 18px}
.seg a{padding:8px 18px;border-radius:10px;font-size:14px;font-weight:500;color:var(--t2);transition:.25s}.seg a.on{background:rgba(255,255,255,.14);color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 4px 14px rgba(0,0,0,.3)}
.kpi{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-top:22px}.kpi b{font-size:34px;font-weight:700;letter-spacing:-.04em;display:block}code{font:13px "SF Mono",ui-monospace,Consolas,monospace;background:rgba(255,255,255,.08);padding:3px 8px;border-radius:7px}
.mini{display:grid;grid-template-columns:1fr .7fr .7fr 1.3fr auto;gap:10px;align-items:end;margin-top:6px}.mini label{margin:0 0 6px;font-size:12px}
.big{font-size:40px;font-weight:700;letter-spacing:-.04em;line-height:1.1;margin:10px 0 6px}hr{border:0;border-top:1px solid rgba(255,255,255,.08);margin:22px 0}
td details{border:0;padding:0}td summary{font-size:14px;color:#4da3ff}td summary:after{display:none}
@media(max-width:900px){.dash,.wgrid{grid-template-columns:1fr}.side{display:none}.bento>div,.bento>.w3,.bento>.w4{grid-column:span 6}.steps,.kpi{grid-template-columns:1fr 1fr}.mini{grid-template-columns:1fr 1fr}.main{grid-template-columns:1fr 1fr}}
@media(max-width:600px){.nl{display:none}.steps,.kpi,.main{grid-template-columns:1fr}}`;
const JS = `const io=new IntersectionObserver(e=>e.forEach(x=>{if(x.isIntersecting){x.target.classList.add('in');io.unobserve(x.target)}}),{threshold:.1});document.querySelectorAll('.rv').forEach((el,i)=>{el.style.transitionDelay=(i%3)*90+'ms';io.observe(el)});
document.addEventListener('pointermove',e=>{document.querySelectorAll('.glass').forEach(g=>{const r=g.getBoundingClientRect();g.style.setProperty('--mx',(e.clientX-r.left)+'px');g.style.setProperty('--my',(e.clientY-r.top)+'px')})},{passive:true});
document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>{navigator.clipboard.writeText(b.dataset.copy);const t=b.textContent;b.textContent='Copiat';setTimeout(()=>b.textContent=t,1500)});
document.querySelectorAll('[data-live]').forEach(g=>{const b=+g.dataset.live;setInterval(()=>{const v=b+Math.round(Math.random()*6-3);g.style.setProperty('--v',v);const s=g.parentNode.querySelector('span');if(s)s.textContent=v+'°'},1800)});
document.querySelectorAll('form[data-confirm]').forEach(f=>f.onsubmit=()=>confirm(f.dataset.confirm));`;

function page(title: string, body: string, ctx?: { u: User; token: string } | null) {
  const u = ctx?.u;
  const nav = u
    ? `${u.role === "admin" ? `<a class="nl" href="/admin">Administrare</a>` : `<a class="nl" href="/account">Contul meu</a>`}<form method="post" action="/logout"><input type="hidden" name="csrf" value="${csrfOf(ctx!.token)}"><button class="btn g s">Ieșire</button></form>`
    : `<a class="nl" href="/#functii">Funcții</a><a class="nl" href="/#cum">Cum funcționează</a><a class="nl" href="/#faq">Întrebări</a><a class="nl" href="/login">Autentificare</a><a class="btn p s" href="/register">Creează cont</a>`;
  return new Response(`<!doctype html><html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} — CONSTA Optimise</title>
<meta name="description" content="CONSTA Optimise: monitorizare hardware, optimizare Windows și FPS Boost pentru PC-uri de gaming."><meta name="theme-color" content="#05060a"><link rel="icon" href="data:image/svg+xml,${encodeURIComponent(LOGO)}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet"><style>${CSS}</style></head><body><div class="bg"><i></i><i></i><i></i></div>
<nav><div class="glass"><a class="brand" href="/">${LOGO}CONSTA <span>Optimise</span></a>${nav}</div></nav>${body}
<footer><div class="wrap row"><span>© ${new Date().getFullYear()} CONSTA Optimise</span><span class="row"><a href="/changelog">Noutăți</a><span>·</span><span>Windows 10 și 11</span></span></div></footer><script>${JS}</script></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin" } });
}
const msgBox = (url: URL) => (url.searchParams.get("err") ? `<div class="msg err">${esc(url.searchParams.get("err"))}</div>` : "") + (url.searchParams.get("ok") ? `<div class="msg ok">${esc(url.searchParams.get("ok"))}</div>` : "");
const csrfField = (t: string) => `<input type="hidden" name="csrf" value="${csrfOf(t)}">`;
const discordBlock = () => DISCORD_URL
  ? `<a class="btn a" href="${esc(DISCORD_URL)}" target="_blank" rel="noopener">${ic("chat", 18)}Scrie-mi pe Discord${DISCORD ? ` · ${esc(DISCORD)}` : ""}</a>`
  : DISCORD ? `<div class="row"><span class="btn g">${ic("chat", 18)}Discord: <b>${esc(DISCORD)}</b></span><button class="btn g s" data-copy="${esc(DISCORD)}">Copiază</button></div>` : `<span class="t3">Datele de contact vor fi disponibile în curând.</span>`;
const pillFor = (u: User, l: Lic | null) => { const st = licState(u, l); return st === "active" ? `<span class="pill ${u.role === "admin" ? "p-adm" : "p-ok"}">${esc(licLabel(u, l))}</span>` : st === "none" ? `<span class="pill p-no">Fără licență</span>` : `<span class="pill p-bad">${st === "expired" ? "Expirată" : "Suspendată"}</span>`; };

function landing(ctx: any) {
  const B: [string, string, string, string][] = [
    ["w4", "gauge", "Tot hardware-ul tău, în timp real", "Temperaturi, frecvențe, consum și turații pentru procesor, placa video, memorie și SSD. Peste o sută de senzori, citiți o dată pe secundă, cu istoric și praguri de avertizare."],
    ["", "bolt", "FPS Boost", "Plan de energie Ultimate, Game Mode, prioritate pentru jocuri și eliberarea memoriei. Activezi tot cu un click."],
    ["", "layers", "Debloat fără riscuri", "Copilot, OneDrive, aplicațiile preinstalate și telemetria se pot scoate, iar fiecare opțiune spune clar ce face."],
    ["", "stack", "Profiluri", "Un update de Windows ți-a resetat setările? Reaplici profilul și revii exact unde erai."],
    ["", "spark", "Curățare inteligentă", "Fișiere temporare, cache-uri de browser, Discord, Steam și shadere. Documentele și jocurile nu sunt atinse."],
    ["w3", "wrench", "Întreținere ghidată", "O listă clară cu ce trebuie făcut săptămânal, lunar și după fiecare update de Windows, cu explicații și remindere."],
    ["w3", "shield", "Construit pentru siguranță", "Punct de restaurare înainte de modificări, fiecare setare se poate anula și nu folosim „registry cleaner”. Sistemul tău rămâne stabil."],
  ];
  const faq: [string, string][] = [
    ["Cum cumpăr o licență?", "Îți creezi un cont, apoi îmi scrii pe Discord cu emailul contului. După plată activez licența, iar descărcarea apare imediat în contul tău."],
    ["Pe câte calculatoare o pot folosi?", "Fiecare licență include un număr de calculatoare, de obicei două. Poți elibera oricând un loc din pagina contului."],
    ["Îmi poate afecta sistemul?", "Aplicația creează un punct de restaurare înainte de modificări, iar fiecare optimizare poate fi anulată. Curățarea nu atinge fișierele personale."],
    ["Cum primesc actualizările?", "Aplicația verifică singură dacă există o versiune nouă, îți arată ce s-a schimbat și se actualizează cu un click."],
    ["Funcționează fără internet?", "Da. După autentificare, aplicația funcționează offline până la 14 zile."],
  ];
  return page("Optimizare PC pentru gaming", `<div class="wrap"><div class="hero"><span class="eyebrow rv">Pentru Windows 10 și 11</span>
<h1 class="rv"><span class="sh">PC-ul tău,</span><br><span class="sh">la potențial maxim.</span></h1><p class="lead rv">Monitorizare hardware, optimizare Windows și FPS Boost într-o singură aplicație. Clară, rapidă și sigură.</p>
<div class="cta rv"><a class="btn p" href="${ctx ? "/account" : "/register"}">${ctx ? "Contul meu" : "Creează cont"}</a><a class="btn g" href="#functii">Descoperă funcțiile ${ic("arrow", 16)}</a></div>
<div class="glass win rv"><div class="bar"><b></b><b></b><b></b></div><div class="wgrid"><div class="side"><div class="on">Dashboard</div><div>Senzori</div><div>Optimizare</div><div>Curățare</div><div>Întreținere</div><div>Profiluri</div></div>
<div class="main"><div class="tile"><small>Procesor</small><div class="rw"><div class="ring" data-live="61" style="--v:61;--c:#0a84ff"></div><span>61°</span></div></div><div class="tile"><small>Placă video</small><div class="rw"><div class="ring" data-live="68" style="--v:68;--c:#5e5ce6"></div><span>68°</span></div></div>
<div class="tile"><small>Scor sistem</small><b>94</b><div class="t3" style="font-size:13px">Excelent</div><div class="meter"><i style="width:94%;background:#30d158"></i></div></div>
<div class="tile"><small>Memorie</small><b>9.4 <span class="t3" style="font-size:16px">/ 32 GB</span></b><div class="meter"><i style="width:29%"></i></div></div><div class="tile"><small>Rețea</small><b>212 <span class="t3" style="font-size:16px">Mbps</span></b><div class="meter"><i style="width:62%;background:#64d2ff"></i></div></div>
<div class="tile"><small>Game Boost</small><b style="color:#30d158">Activ</b><div class="t3" style="font-size:13px">6 optimizări aplicate</div></div></div></div></div></div>
<section id="functii"><div class="wrap"><div class="center rv"><span class="eyebrow">Funcții</span><h2 class="sh">Tot ce ai nevoie. Nimic în plus.</h2><p>Fiecare setare vine cu o explicație: ce face, de ce contează și cât de sigură este.</p></div>
<div class="bento">${B.map(([w, i, t, d]) => `<div class="glass pad lift rv ${w}"><div class="bi">${ic(i, 22)}</div><h3>${t}</h3><p>${d}</p></div>`).join("")}</div></div></section>
<section id="cum"><div class="wrap"><div class="center rv"><span class="eyebrow">Cum funcționează</span><h2 class="sh">Trei pași până la primul boost.</h2></div><div class="steps">
<div class="glass pad rv"><span class="num">01</span><h3>Creează-ți contul</h3><p class="t2" style="margin-top:8px">Email și parolă. Durează câteva secunde.</p></div><div class="glass pad rv"><span class="num">02</span><h3>Activează licența</h3><p class="t2" style="margin-top:8px">Îmi scrii pe Discord cu emailul contului și stabilim detaliile.</p></div>
<div class="glass pad rv"><span class="num">03</span><h3>Descarcă și optimizează</h3><p class="t2" style="margin-top:8px">Descarci aplicația din cont și te autentifici cu aceleași date.</p></div></div><div class="center rv" style="margin:44px auto 0">${discordBlock()}</div></div></section>
<section id="faq" style="padding-top:40px"><div class="wrap" style="max-width:800px"><div class="center rv"><h2 class="sh">Întrebări frecvente</h2></div>${faq.map(([q, a]) => `<details class="rv"><summary>${q}</summary><p>${a}</p></details>`).join("")}</div></section>`, ctx);
}

function authPage(kind: "login" | "register" | "admin", url: URL) {
  const reg = kind === "register", adm = kind === "admin";
  const title = adm ? "Consolă de administrare" : reg ? "Creează cont" : "Autentificare";
  return page(title, `<div class="wrap"><div class="auth glass pad rv in" style="padding:36px">${adm ? `<div class="bi" style="margin-bottom:22px">${ic("shield", 22)}</div>` : ""}<h2>${adm ? "Administrare" : reg ? "Creează cont" : "Bine ai revenit"}</h2><p class="t2" style="margin-top:6px">${adm ? "Acces restricționat." : reg ? "Cu acest cont te autentifici și în aplicație." : "Intră în contul tău CONSTA Optimise."}</p>${msgBox(url)}
<form method="post">${reg ? `<label>Nume</label><input name="name" maxlength="40" placeholder="Cum să-ți spunem">` : ""}<label>${adm ? "Utilizator" : "Email"}</label><input name="email" ${adm ? 'autocomplete="username"' : 'type="email" autocomplete="email"'} required>
<label>Parolă</label><input name="password" type="password" required minlength="${reg ? 8 : 1}" autocomplete="${reg ? "new-password" : "current-password"}">${reg ? `<label>Confirmă parola</label><input name="password2" type="password" required minlength="8" autocomplete="new-password">` : ""}
<button class="btn p w" style="margin-top:26px">${reg ? "Creează cont" : "Continuă"}</button></form>${adm ? "" : `<p class="t3" style="margin-top:22px;text-align:center;font-size:14px">${reg ? `Ai deja cont? <a class="blue" href="/login">Autentifică-te</a>` : `Nu ai cont? <a class="blue" href="/register">Creează unul</a><br>Ai uitat parola? Scrie-mi pe Discord.`}</p>`}</div></div>`);
}

async function accountPage(ctx: { u: User; token: string }, url: URL) {
  const { u, token } = ctx;
  const l = await getLic(u.id), st = licState(u, l);
  const devs = await db`SELECT * FROM devices WHERE user_id = ${u.id} ORDER BY last_seen DESC`;
  const rel = await latest();
  const main = st === "active"
    ? `<div class="glass pad rv in"><div class="row" style="justify-content:space-between"><span class="t2">Licența ta</span>${pillFor(u, l)}</div><div class="big sh">${esc(licLabel(u, l))}</div>
<p class="t3">ID <code>${esc(l?.lid || "ADMIN")}</code> · ${devs.length} din ${u.role === "admin" && !l ? "∞" : l!.max_devices} calculatoare</p><hr>
${rel ? `<a class="btn p" href="/download">${ic("down", 18)}Descarcă versiunea ${esc(rel.version)}</a><p class="t3" style="margin-top:12px;font-size:13px">${(num(rel.size) / 1048576).toFixed(1)} MB · După instalare te autentifici cu emailul și parola contului.</p>` : `<p class="t2">Prima versiune va fi disponibilă în curând.</p>`}</div>`
    : `<div class="glass pad rv in"><div class="row" style="justify-content:space-between"><span class="t2">Licența ta</span>${pillFor(u, l)}</div>${st !== "none" ? `<div class="msg err">${STATE_MSG[st]}</div>` : `<div class="big sh" style="font-size:30px">Activează-ți accesul</div>`}
<p class="t2" style="margin:6px 0 20px">Scrie-mi pe Discord și trimite emailul contului. După confirmarea plății, descărcarea apare automat aici.</p>${discordBlock()}<hr><span class="t3" style="font-size:13px">Emailul contului</span><div class="row" style="margin-top:8px"><code>${esc(u.email)}</code><button class="btn g s" data-copy="${esc(u.email)}">Copiază</button></div></div>`;
  const devRows = devs.map((d: any) => `<tr><td><div class="row">${ic("pc", 18)}<b>${esc(d.name || "PC")}</b></div><span class="t3" style="font-size:12px">v${esc(d.version || "?")} · ${fmtDate(num(d.last_seen))}</span></td><td style="text-align:right"><form method="post" action="/account/device/remove" data-confirm="Scoți acest calculator? Va trebui să te autentifici din nou pe el.">${csrfField(token)}<input type="hidden" name="id" value="${esc(d.id)}"><button class="btn d s">Scoate</button></form></td></tr>`).join("");
  return page("Contul meu", `<div class="wrap"><h2 class="sh" style="margin-top:60px">Salut, ${esc(u.name || u.email.split("@")[0])}.</h2>${msgBox(url)}<div class="dash">${main}
<div class="glass pad rv in"><span class="t2">Calculatoare conectate</span>${devs.length ? `<table style="margin-top:10px">${devRows}</table>` : `<p class="t3" style="margin-top:14px">Niciun calculator conectat încă.</p>`}</div></div>
<div class="glass pad rv" style="max-width:520px"><h3>Schimbă parola</h3><form method="post" action="/account/password">${csrfField(token)}<label>Parola actuală</label><input name="old" type="password" required><label>Parola nouă</label><input name="new" type="password" minlength="8" required><button class="btn g" style="margin-top:20px">Salvează</button></form></div></div>`, ctx);
}

async function adminPage(ctx: { u: User; token: string }, url: URL) {
  const tab = url.searchParams.get("tab") || "users", q = (url.searchParams.get("q") || "").toLowerCase().trim(), T = ctx.token;
  const [{ c: users }] = await db`SELECT COUNT(*) AS c FROM users WHERE role <> 'admin'`;
  const lics = (await db`SELECT * FROM licenses`).map((l: any) => ({ ...l, expires: num(l.expires), revoked: num(l.revoked), max_devices: num(l.max_devices) }));
  const active = lics.filter((l: any) => !l.revoked && (l.expires === 0 || l.expires > now())).length;
  const [{ c: devc }] = await db`SELECT COUNT(*) AS c FROM devices`;
  const rel = await latest();
  let body = "";
  if (tab === "users") {
    const list = q ? await db`SELECT * FROM users WHERE role <> 'admin' AND (lower(email) LIKE ${"%" + q + "%"} OR lower(coalesce(name,'')) LIKE ${"%" + q + "%"}) ORDER BY created DESC LIMIT 100` : await db`SELECT * FROM users WHERE role <> 'admin' ORDER BY created DESC LIMIT 100`;
    const lmap = new Map(lics.map((l: any) => [l.user_id, l]));
    const devAll = await db`SELECT * FROM devices`;
    body = `<form class="row" style="margin-bottom:16px"><input type="hidden" name="tab" value="users"><input name="q" value="${esc(q)}" placeholder="Caută după email sau nume" style="max-width:360px"><button class="btn g">Caută</button></form><div class="glass" style="padding:6px 18px"><table><tr><th>Utilizator</th><th>Licență</th><th>Creat</th><th></th></tr>` +
      list.map((u: any) => {
        const l: any = lmap.get(u.id) || null, ud = devAll.filter((d: any) => d.user_id === u.id);
        return `<tr><td><b>${esc(u.email)}</b><br><span class="t3" style="font-size:13px">${esc(u.name || "")}</span></td><td>${pillFor(u, l)}${l ? `<br><span class="t3" style="font-size:12px">ID ${esc(l.lid)} · ${ud.length}/${l.max_devices} PC${l.note ? " · " + esc(l.note) : ""}</span>` : ""}</td><td class="t3">${fmtDate(num(u.created))}</td>
<td>${u.role === "admin" ? "" : `<details><summary>Gestionează</summary>
<form method="post" action="/admin/grant">${csrfField(T)}<input type="hidden" name="uid" value="${esc(u.id)}"><div class="mini"><div><label>Tip</label><select name="mode"><option value="lifetime">Pe viață</option><option value="days">Zile</option></select></div><div><label>Zile</label><input name="days" type="number" value="30" min="1"></div><div><label>PC-uri</label><input name="devices" type="number" value="${l?.max_devices || 2}" min="1"></div><div><label>Notă</label><input name="note" value="${esc(l?.note || "")}" placeholder="ex: plătit Revolut"></div><button class="btn a s">${l ? "Actualizează" : "Activează"}</button></div></form>
<div class="row" style="margin-top:12px">${l ? `<form method="post" action="/admin/revoke">${csrfField(T)}<input type="hidden" name="uid" value="${esc(u.id)}"><input type="hidden" name="revoked" value="${l.revoked ? 0 : 1}"><button class="btn ${l.revoked ? "g" : "d"} s">${l.revoked ? "Reactivează" : "Suspendă"}</button></form>` : ""}
<form method="post" action="/admin/resetpass" data-confirm="Generez o parolă nouă pentru ${esc(u.email)}?">${csrfField(T)}<input type="hidden" name="uid" value="${esc(u.id)}"><button class="btn g s">Resetează parola</button></form></div>
${ud.map((d: any) => `<div class="row" style="margin-top:10px"><span class="t3" style="font-size:13px">${esc(d.name)} · ${esc(d.machine)} · ${fmtDate(num(d.last_seen))}</span><form method="post" action="/admin/device/remove">${csrfField(T)}<input type="hidden" name="id" value="${esc(d.id)}"><button class="btn d s">Scoate</button></form></div>`).join("")}</details>`}</td></tr>`;
      }).join("") + `</table></div>`;
  } else if (tab === "releases") {
    const rels = (await db`SELECT * FROM releases`).sort((a: any, b: any) => verCmp(b.version, a.version));
    body = `<div class="dash" style="margin-top:0"><div class="glass pad"><h3>Publică o versiune</h3><form method="post" action="/admin/release" enctype="multipart/form-data">${csrfField(T)}<label>Versiune</label><input name="version" required pattern="\\d+\\.\\d+\\.\\d+" placeholder="2.1.0"><label>Noutăți (câte una pe rând)</label><textarea name="notes" rows="6"></textarea><label>Installer (.exe)</label><input name="file" type="file" accept=".exe" required style="padding-top:11px"><label style="display:flex;gap:10px;align-items:center"><input type="checkbox" name="publish" checked style="width:18px;height:18px"> Publică imediat</label><button class="btn p" style="margin-top:18px">Încarcă</button></form></div>
<div class="glass pad"><h3>Versiuni</h3><table style="margin-top:8px">${rels.map((r: any) => `<tr><td><b>${esc(r.version)}</b><br><span class="t3" style="font-size:12px">${fmtDate(num(r.created))} · ${(num(r.size) / 1048576).toFixed(1)} MB</span></td><td>${num(r.published) ? '<span class="pill p-ok">Publicată</span>' : '<span class="pill p-no">Ascunsă</span>'}</td><td><div class="row"><form method="post" action="/admin/release/toggle">${csrfField(T)}<input type="hidden" name="id" value="${r.id}"><button class="btn g s">${num(r.published) ? "Ascunde" : "Publică"}</button></form><form method="post" action="/admin/release/delete" data-confirm="Ștergi versiunea ${esc(r.version)}?">${csrfField(T)}<input type="hidden" name="id" value="${r.id}"><button class="btn d s">Șterge</button></form></div></td></tr>`).join("") || `<tr><td class="t3">Nicio versiune încă.</td></tr>`}</table></div></div>`;
  } else if (tab === "account") {
    body = `<div class="glass pad" style="max-width:520px"><h3>Parola de administrator</h3><form method="post" action="/account/password">${csrfField(T)}<label>Parola actuală</label><input name="old" type="password" required><label>Parola nouă</label><input name="new" type="password" minlength="10" required><button class="btn g" style="margin-top:20px">Salvează</button></form></div>`;
  } else {
    const logs = await db`SELECT * FROM audit ORDER BY at DESC LIMIT 150`;
    body = `<div class="glass" style="padding:6px 18px"><table><tr><th>Când</th><th>Cine</th><th>Acțiune</th><th>Detalii</th></tr>${logs.map((a: any) => `<tr><td class="t3">${new Date(num(a.at)).toLocaleString("ro-RO")}</td><td>${esc(a.actor)}</td><td><code>${esc(a.action)}</code></td><td class="t3">${esc(a.detail)}</td></tr>`).join("")}</table></div>`;
  }
  return page("Administrare", `<div class="wrap"><h2 class="sh" style="margin-top:60px">Administrare</h2>${msgBox(url)}
<div class="kpi"><div class="glass pad"><span class="t2">Conturi</span><b>${num(users)}</b></div><div class="glass pad"><span class="t2">Licențe active</span><b style="color:#30d158">${active}</b></div><div class="glass pad"><span class="t2">Calculatoare</span><b>${num(devc)}</b></div><div class="glass pad"><span class="t2">Versiune publică</span><b>${esc(rel?.version || "—")}</b></div></div>
<div class="seg">${[["users", "Utilizatori"], ["releases", "Versiuni"], ["audit", "Jurnal"], ["account", "Securitate"]].map(([k, n]) => `<a href="/admin?tab=${k}" class="${tab === k ? "on" : ""}">${n}</a>`).join("")}</div>${body}</div>`, ctx);
}

async function changelogPage(ctx: any) {
  const rels = (await db`SELECT * FROM releases WHERE published = 1`).sort((a: any, b: any) => verCmp(b.version, a.version));
  return page("Noutăți", `<div class="wrap" style="max-width:800px"><h2 class="sh" style="margin:60px 0 26px">Noutăți</h2>${rels.length ? rels.map((r: any) => `<div class="glass pad rv" style="margin-bottom:16px"><div class="row" style="justify-content:space-between"><h3>Versiunea ${esc(r.version)}</h3><span class="t3">${fmtDate(num(r.created))}</span></div><ul style="margin:12px 0 0 18px;color:var(--t2)">${String(r.notes || "").split("\n").filter(s => s.trim()).map(s => `<li>${esc(s.replace(/^[-•*]\s*/, ""))}</li>`).join("")}</ul></div>`).join("") : `<p class="t2">În curând.</p>`}</div>`, ctx);
}

// ---------------- API aplicație ----------------
async function appToken(u: User, l: Lic | null, machine: string) {
  const t = now();
  return signToken({ v: 1, uid: u.id, email: u.email, name: u.name || "", role: u.role, lid: l?.lid || "ADMIN", lexp: u.role === "admin" && !l ? 0 : l!.expires, mid: machine, iat: t, exp: t + TOKEN_DAYS * DAY });
}
async function bearerDevice(r: Request, body?: any) {
  const tok = body?.refreshToken || (r.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!tok) return null;
  const [d] = await db`SELECT * FROM devices WHERE refresh = ${sha(tok)}`;
  if (!d) return null;
  const [u] = await db`SELECT * FROM users WHERE id = ${d.user_id}`;
  return u ? { d, u: u as User } : null;
}
async function api(r: Request, url: URL, srv: any): Promise<Response> {
  const p = url.pathname;
  if (p === "/api/app/latest") {
    const rel = await latest();
    return json(rel ? { version: rel.version, notes: rel.notes || "", size: num(rel.size), sha256: rel.sha256, date: num(rel.created) } : { version: null });
  }
  if (p === "/api/app/public-key") return json({ key: PUB_B64 });
  if (r.method !== "POST") return json({ error: "method" }, 405);
  let b: any = {}; try { b = await r.json(); } catch {}
  const machine = String(b.machineId || "").slice(0, 40), mname = String(b.machineName || "PC").slice(0, 60), ver = String(b.version || "").slice(0, 20);

  if (p === "/api/app/login") {
    const ip = ipOf(r, srv);
    if (limited("app:" + ip, 15)) return json({ error: "rate", message: "Prea multe încercări. Așteaptă câteva minute." }, 429);
    const email = String(b.email || "").toLowerCase().trim();
    const [u] = await db`SELECT * FROM users WHERE email = ${email}`;
    if (!u || !(await Bun.password.verify(String(b.password || ""), u.pass))) return json({ error: "credentials", message: "Email sau parolă greșită." }, 401);
    if (!machine) return json({ error: "machine", message: "ID PC lipsă." }, 400);
    const l = await getLic(u.id), st = licState(u, l);
    if (st !== "active") return json({ error: st, message: STATE_MSG[st] }, 403);
    const refresh = rid(32);
    const [ex] = await db`SELECT id FROM devices WHERE user_id = ${u.id} AND machine = ${machine}`;
    if (ex) await db`UPDATE devices SET refresh = ${sha(refresh)}, name = ${mname}, version = ${ver}, last_seen = ${now()} WHERE id = ${ex.id}`;
    else {
      const [{ c }] = await db`SELECT COUNT(*) AS c FROM devices WHERE user_id = ${u.id}`;
      if (u.role !== "admin" && num(c) >= (l?.max_devices || 1)) return json({ error: "devices", message: `Ai atins limita de ${l!.max_devices} PC-uri. Scoate un PC vechi din contul tău de pe site.` }, 403);
      await db`INSERT INTO devices ${db({ id: rid(8), user_id: u.id, machine, name: mname, refresh: sha(refresh), version: ver, first_seen: now(), last_seen: now() })}`;
      await audit(u.email, "device-add", `${mname} ${machine}`);
    }
    await db`UPDATE users SET last_login = ${now()} WHERE id = ${u.id}`;
    return json({ refreshToken: refresh, token: await appToken(u, l, machine), user: { email: u.email, name: u.name, role: u.role }, license: { label: licLabel(u, l), expires: l?.expires ?? 0 } });
  }
  const dv = await bearerDevice(r, b);
  if (!dv) return json({ error: "auth", message: "Sesiune expirată. Autentifică-te din nou." }, 401);
  const { d, u } = dv;

  if (p === "/api/app/refresh") {
    if (machine && machine !== d.machine) return json({ error: "auth", message: "Sesiune invalidă pe acest PC." }, 401);
    const l = await getLic(u.id), st = licState(u, l);
    if (st !== "active") return json({ error: st, message: STATE_MSG[st] }, 403);
    await db`UPDATE devices SET last_seen = ${now()}, version = ${ver || d.version} WHERE id = ${d.id}`;
    return json({ token: await appToken(u, l, d.machine), user: { email: u.email, name: u.name, role: u.role }, license: { label: licLabel(u, l), expires: l?.expires ?? 0 } });
  }
  if (p === "/api/app/logout") { await db`DELETE FROM devices WHERE id = ${d.id}`; return json({ ok: true }); }
  if (p === "/api/app/download") {
    if (licState(u, await getLic(u.id)) !== "active") return json({ error: "license" }, 403);
    const rel = await latest(); if (!rel) return json({ error: "none" }, 404);
    return json({ url: store.url(rel.file_key), version: rel.version, sha256: rel.sha256, size: num(rel.size) });
  }
  // ---- admin din aplicație ----
  if (p.startsWith("/api/admin/")) {
    if (u.role !== "admin") return json({ error: "forbidden" }, 403);
    if (p === "/api/admin/users") {
      const q = String(b.q || "").toLowerCase().trim();
      const list = await db`SELECT id, email, name, role, created FROM users WHERE lower(email) LIKE ${"%" + q + "%"} ORDER BY created DESC LIMIT 100`;
      const out = [];
      for (const x of list) {
        const l = await getLic(x.id), st = licState(x as User, l);
        const [{ c }] = await db`SELECT COUNT(*) AS c FROM devices WHERE user_id = ${x.id}`;
        out.push({ id: x.id, email: x.email, name: x.name || "", role: x.role, created: num(x.created), state: st, label: licLabel(x as User, l), lid: l?.lid || "", devices: num(c), maxDevices: l?.max_devices || 0, note: l?.note || "" });
      }
      return json({ users: out });
    }
    if (p === "/api/admin/grant") {
      await grant(u.email, String(b.userId), { lifetime: !!b.lifetime, days: num(b.days) || 30, devices: num(b.devices) || 2, note: String(b.note || "") });
      return json({ ok: true });
    }
    if (p === "/api/admin/revoke") { await setRevoked(u.email, String(b.userId), !!b.revoked); return json({ ok: true }); }
    if (p === "/api/admin/stats") {
      const [{ c: uc }] = await db`SELECT COUNT(*) AS c FROM users`;
      const ls = (await db`SELECT expires, revoked FROM licenses`).filter((l: any) => !num(l.revoked) && (num(l.expires) === 0 || num(l.expires) > now())).length;
      const [{ c: dc }] = await db`SELECT COUNT(*) AS c FROM devices`;
      return json({ users: num(uc), activeLicenses: ls, devices: num(dc), latest: (await latest())?.version || null });
    }
  }
  return json({ error: "not_found" }, 404);
}

// ---------------- Router web ----------------
async function web(r: Request, url: URL, srv: any): Promise<Response> {
  const p = url.pathname, ctx = await webUser(r);
  const form = r.method === "POST" ? await r.formData() : null;
  const f = (k: string) => String(form?.get(k) ?? "").trim();
  if (form && ctx && p !== "/login" && p !== "/register" && p !== "/admin/login" && f("csrf") !== csrfOf(ctx.token)) return redirect("/account?err=" + encodeURIComponent("Sesiune expirată, încearcă din nou."));

  if (p === "/") return landing(ctx);
  if (p === "/changelog") return changelogPage(ctx);
  if (p === "/login" || p === "/register") {
    if (r.method === "GET") return ctx ? redirect("/account") : authPage(p.slice(1) as any, url);
    const ip = ipOf(r, srv), back = (m: string) => redirect(`${p}?err=${encodeURIComponent(m)}`);
    if (limited(p + ip, p === "/login" ? 10 : 5)) return back("Prea multe încercări. Așteaptă câteva minute.");
    const email = f("email").toLowerCase(), pass = String(form!.get("password") || "");
    if (p === "/register") {
      if (!validEmail(email)) return back("Email invalid.");
      if (pass.length < 8) return back("Parola trebuie să aibă minim 8 caractere.");
      if (pass !== String(form!.get("password2") || "")) return back("Parolele nu coincid.");
      const [ex] = await db`SELECT id FROM users WHERE email = ${email}`;
      if (ex) return back("Există deja un cont cu acest email.");
      const id = rid(8);
      await db`INSERT INTO users ${db({ id, email, pass: await Bun.password.hash(pass), name: f("name").slice(0, 40), role: "user", created: now(), last_login: now() })}`;
      await audit(email, "register");
      return redirect("/account?ok=" + encodeURIComponent("Cont creat! Bine ai venit."), { "Set-Cookie": await login(id) });
    }
    const [u] = await db`SELECT * FROM users WHERE email = ${email}`;
    if (!u || u.role === "admin" || !(await Bun.password.verify(pass, u.pass))) return back("Email sau parolă greșită.");
    return redirect("/account", { "Set-Cookie": await login(u.id) });
  }
  if (p === "/admin/login") {
    if (r.method === "GET") return ctx?.u.role === "admin" ? redirect("/admin") : authPage("admin", url);
    const ip = ipOf(r, srv);
    if (limited("adm" + ip, 5, 900000)) return redirect("/admin/login?err=" + encodeURIComponent("Prea multe încercări. Încearcă mai târziu."));
    const [u] = await db`SELECT * FROM users WHERE email = ${f("email").toLowerCase()} AND role = 'admin'`;
    if (!u || !(await Bun.password.verify(String(form!.get("password") || ""), u.pass))) { await audit(f("email").slice(0, 40), "admin-login-fail", ip); return redirect("/admin/login?err=" + encodeURIComponent("Date de autentificare incorecte.")); }
    await audit(u.email, "admin-login", ip);
    return redirect("/admin", { "Set-Cookie": await login(u.id) });
  }
  if (!ctx) return redirect(p.startsWith("/admin") ? "/admin/login" : "/login");
  const { u } = ctx;
  if (p === "/logout" && form) { await db`DELETE FROM sessions WHERE token = ${sha(ctx.token)}`; return redirect("/", { "Set-Cookie": "cs=; Path=/; Max-Age=0" }); }
  if (p === "/account") return u.role === "admin" ? redirect("/admin") : accountPage(ctx, url);
  if (p === "/account/device/remove" && form) { await db`DELETE FROM devices WHERE id = ${f("id")} AND user_id = ${u.id}`; return redirect("/account?ok=" + encodeURIComponent("PC scos.")); }
  if (p === "/account/password" && form) {
    const bk = u.role === "admin" ? "/admin?tab=account&" : "/account?", min = u.role === "admin" ? 10 : 8;
    if (!(await Bun.password.verify(f("old"), u.pass))) return redirect(bk + "err=" + encodeURIComponent("Parola actuală e greșită."));
    if (f("new").length < min) return redirect(bk + "err=" + encodeURIComponent(`Parola nouă: minim ${min} caractere.`));
    await db`UPDATE users SET pass = ${await Bun.password.hash(f("new"))} WHERE id = ${u.id}`;
    await db`DELETE FROM sessions WHERE user_id = ${u.id} AND token <> ${sha(ctx.token)}`;
    return redirect(bk + "ok=" + encodeURIComponent("Parola a fost schimbată."));
  }
  if (p === "/download") {
    if (licState(u, await getLic(u.id)) !== "active") return redirect("/account?err=" + encodeURIComponent("Ai nevoie de o licență activă."));
    const rel = await latest(); if (!rel) return redirect("/account?err=" + encodeURIComponent("Nicio versiune publicată încă."));
    await audit(u.email, "download", rel.version);
    return redirect(store.url(rel.file_key));
  }
  if (p.startsWith("/admin")) {
    if (u.role !== "admin") return redirect("/account");
    const back = (tab: string, k: "ok" | "err", m: string) => redirect(`/admin?tab=${tab}&${k}=${encodeURIComponent(m)}`);
    if (p === "/admin") return adminPage(ctx, url);
    if (!form) return redirect("/admin");
    if (p === "/admin/grant") { await grant(u.email, f("uid"), { lifetime: f("mode") === "lifetime", days: num(f("days")), devices: num(f("devices")), note: f("note") }); return back("users", "ok", "Licență salvată."); }
    if (p === "/admin/revoke") { await setRevoked(u.email, f("uid"), f("revoked") === "1"); return back("users", "ok", f("revoked") === "1" ? "Licență suspendată." : "Licență reactivată."); }
    if (p === "/admin/device/remove") { await db`DELETE FROM devices WHERE id = ${f("id")}`; await audit(u.email, "device-remove", f("id")); return back("users", "ok", "PC scos."); }
    if (p === "/admin/resetpass") {
      const pw = rid(5);
      await db`UPDATE users SET pass = ${await Bun.password.hash(pw)} WHERE id = ${f("uid")}`;
      await db`DELETE FROM sessions WHERE user_id = ${f("uid")}`;
      await audit(u.email, "resetpass", f("uid"));
      return back("users", "ok", `Parola nouă: ${pw}  (trimite-o utilizatorului; o poate schimba din cont)`);
    }
    if (p === "/admin/release") {
      const ver = f("version"), file = form.get("file") as File | null;
      if (!/^\d+\.\d+\.\d+$/.test(ver)) return back("releases", "err", "Versiune invalidă (ex: 1.1.0).");
      if (!file || !file.size) return back("releases", "err", "Alege fișierul installerului.");
      const buf = await file.arrayBuffer(), key = `CONSTA-Optimise-Setup-${ver}.exe`;
      await store.put(key, buf);
      const [ex] = await db`SELECT id FROM releases WHERE version = ${ver}`;
      const row = { version: ver, notes: f("notes"), file_key: key, size: buf.byteLength, sha256: new Bun.CryptoHasher("sha256").update(buf).digest("hex"), published: form.get("publish") ? 1 : 0, created: now() };
      if (ex) await db`UPDATE releases SET ${db(row)} WHERE id = ${ex.id}`; else await db`INSERT INTO releases ${db({ id: rid(6), ...row })}`;
      await audit(u.email, "release", ver);
      return back("releases", "ok", `Versiunea ${ver} a fost încărcată.`);
    }
    if (p === "/admin/release/toggle") { await db`UPDATE releases SET published = 1 - published WHERE id = ${f("id")}`; return back("releases", "ok", "Actualizat."); }
    if (p === "/admin/release/delete") {
      const [rel] = await db`SELECT * FROM releases WHERE id = ${f("id")}`;
      if (rel) { await store.del(rel.file_key); await db`DELETE FROM releases WHERE id = ${rel.id}`; await audit(u.email, "release-delete", rel.version); }
      return back("releases", "ok", "Versiune ștearsă.");
    }
  }
  return page("Pagina nu există", `<div class="wrap"><div class="auth glass pad"><h2>404</h2><p class="t2" style="margin:8px 0 22px">Pagina nu există.</p><a class="btn p" href="/">Acasă</a></div></div>`, ctx);
}

Bun.serve({
  port: Number(E.PORT || 3000),
  maxRequestBodySize: 1024 * 1024 * 1024,
  async fetch(r, srv) {
    const url = new URL(r.url);
    try {
      if (url.pathname === "/health") return new Response("ok");
      if (url.pathname.startsWith("/_files/") && !s3) return new Response(Bun.file(`./uploads/${decodeURIComponent(url.pathname.slice(8))}`));
      if (url.pathname.startsWith("/api/")) return await api(r, url, srv);
      return await web(r, url, srv);
    } catch (e: any) {
      console.error(e);
      return url.pathname.startsWith("/api/") ? json({ error: "server", message: "Eroare de server." }, 500) : new Response("Eroare de server", { status: 500 });
    }
  },
});
console.log("CONSTA-Optimise server pornit", PG ? "(Postgres)" : "(SQLite dev)", s3 ? "+ bucket" : "");
