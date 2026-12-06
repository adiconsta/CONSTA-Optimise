# Video de prezentare (trailer)

Totul e generat din cod, deci fără drepturi de autor ale altcuiva.

- `promo.html`: scenele, cu animația controlată de `render(t)` (1920x1080, 50 s)
- `music.py`: muzica originală (120 BPM, A minor); scrie `music.wav`
- `render.py <start> <end> <out.mp4>`: randează cadrele (30 fps) cu Playwright + ffmpeg; se poate rula pe bucăți în paralel
- `keyframes.py <t1> <t2> ...`: capturi rapide pentru verificare

Vocea (Artlist, „Suburb Eleven”) e pusă peste muzică cu `sidechaincompress` (muzica coboară când vorbește).
Replicile și secundele la care intră:

| Secunda | Replica |
|---|---|
| 1.75 | This is CONSTA Optimise. |
| 4.05 / 5.05 / 6.05 | Low FPS? / Stutters? / Lag? |
| 7.02 | Not anymore. |
| 8.2 | See every sensor in your PC, live. One score tells you when you're ready to game. |
| 14.2 | One click on FPS Boost tunes Windows for gaming. More frames, less stutter. |
| 20.0 | Playing FiveM? Clean your cache, check your ping, and apply the perfect graphics preset. |
| 26.15 | Going live? Your full OBS setup for Kick and YouTube, built for you in one click. |
| 32.35 | And it's safe. Every change can be undone, anytime. |
| 38.2 | Cleanup, debloat, BIOS tips, benchmarks, and so much more. |
| 44.3 / 45.25 / 46.0 | CONSTA Optimise. / Your PC, at full potential. / Try it free. |

Versiunea pentru site: `server/media/promo.mp4` (720p, cu voce și muzică; pe site pornește fără sunet, cu butonul „Sound on”).
