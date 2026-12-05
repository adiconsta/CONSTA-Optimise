# Server CONSTA-Optimise

Site + conturi + licențe + update-uri. Un singur fișier: `server.ts` (Bun), PostgreSQL și bucket S3 pe Railway.

## Variabile (Railway → serviciul `web` → Variables)
| Variabilă | Ce face |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `LICENSE_PRIVATE_KEY` | cheia privată ECDSA (PKCS8, base64) care semnează token-urile aplicației. **Nu o schimba**: aplicația are cheia publică pereche încorporată. |
| `SESSION_SECRET` | secret pentru CSRF |
| `ADMIN_USER` / `ADMIN_PASSWORD` | contul de administrator, creat la prima pornire. Parola se schimbă apoi din Administrare → Securitate. |
| `DISCORD_CONTACT` | numele tău de Discord, afișat pe site |
| `DISCORD_INVITE` | (opțional) link de invitație pe serverul tău de Discord |
| `S3_*` | referințe către bucket-ul `releases` (`S3_VIRTUAL_HOSTED=false`) |

## Test local
```bash
cd server
ADMIN_USER=admin ADMIN_PASSWORD=parola123 bun server.ts   # folosește SQLite local
```
Deschide http://localhost:3000. Consola de admin: http://localhost:3000/admin/login

## Deploy
Orice `git push` pe `main` care schimbă `server/` publică automat site-ul pe Railway.
