# CONSTA Bot (Discord)

Tickete (Cumpărare / Bug / Cont / Sugestie / Altceva), giveaway-uri cu coduri de licență automate,
anunțuri și activare de licențe direct din Discord, legat de site.

## Variabile (Railway → serviciul bot → Variables)
| Variabilă | Ce e |
|---|---|
| `DISCORD_TOKEN` | Token-ul botului (Discord Developer Portal → Bot → Reset Token) |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (aceeași bază de date) |
| `SITE_URL` | adresa site-ului |
| `BOT_API_KEY` | aceeași valoare ca `BOT_API_KEY` de pe serviciul `web` |
| `GUILD_ID` | (opțional) ID-ul serverului – comenzile apar instant |

Pe serviciul `web`: `BOT_API_KEY` și (opțional) `DISCORD_RELEASES_WEBHOOK` pentru anunțarea automată a versiunilor noi.

Pe serviciul `web`: `DISCORD_CLIENT_SECRET` (Developer Portal → OAuth2 → Client Secret) pentru butonul „Conectează Discord”.
În Developer Portal → OAuth2 → Redirects adaugă: `<adresa site-ului>/account/discord/callback`.
În Developer Portal → Bot activează **Server Members Intent** și **Message Content Intent**.

## Comenzi
- `/setup-server` – creează gradele, categoriile, canalele, permisiunile și mesajele fixe (reguli, prețuri, FAQ, panou tickete)
- `/conecteaza` · `/sync` – gradul ⭐ Susținător / 💎 Susținător Lifetime după licența de pe site
- `/setup-tickete canal rol_staff canal_loguri` – publică panoul cu meniul de tickete
- `/licenta info email` · `/licenta acorda email plan [client]` · `/licenta cod zile [bucati]`
- `/giveaway start premiu durata [castigatori] [licenta_zile] [canal]` · `/giveaway end` · `/giveaway reroll`
- `/anunt titlu mesaj [canal] [ping] [imagine]`
- `/preturi`
