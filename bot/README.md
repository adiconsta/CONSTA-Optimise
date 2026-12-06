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

## Comenzi
- `/setup-tickete canal rol_staff canal_loguri` – publică panoul cu meniul de tickete
- `/licenta info email` · `/licenta acorda email plan [client]` · `/licenta cod zile [bucati]`
- `/giveaway start premiu durata [castigatori] [licenta_zile] [canal]` · `/giveaway end` · `/giveaway reroll`
- `/anunt titlu mesaj [canal] [ping] [imagine]`
- `/preturi`
