// Ghiduri noi (decembrie 2026): optimizare PC, setări în jocuri, hardware.
// Se adaugă în baza de date la pornirea serverului dacă slug-ul nu există încă (vezi SEED_POSTS în server.ts).
// published: 0 = ciornă (o vede doar administratorul, se publică din Administrare → Ghiduri).
export const GHIDURI = [
  {
    slug: "xmp-expo-ram-viteza", category: "hw", featured: 1, published: 0, cover_key: "guides/cover-xmp.jpg",
    title: "XMP / EXPO: memoria RAM merge mai încet decât ai plătit",
    excerpt: "Majoritatea PC-urilor pornesc RAM-ul la viteza de bază, nu la cea de pe cutie. Cum verifici în 10 secunde și cum pornești profilul din BIOS (ASUS, MSI, Gigabyte, ASRock).",
    title_en: "XMP / EXPO: your RAM runs slower than what you paid for",
    excerpt_en: "Most PCs start RAM at base speed, not the speed on the box. How to check in 10 seconds and turn on the profile in BIOS (ASUS, MSI, Gigabyte, ASRock).",
    body: `Ai cumpărat memorie DDR4 la 3200 sau 3600 MHz ori DDR5 la 6000 MHz, dar în Windows apare mai puțin. Nu e defect: **plăcile de bază pornesc memoria la viteza standard** (de exemplu DDR4 la 2133 sau 2400, DDR5 la 4800), ca să meargă sigur cu orice modul. Viteza de pe cutie e salvată în memorie ca **profil**: **XMP** (Intel) sau **EXPO** (AMD). Trebuie doar pornit, o singură dată, din BIOS.

## De ce contează
Procesorul așteaptă după memorie tot timpul. În jocurile care depind mult de procesor (FiveM, CS2, Valorant, jocurile de strategie), o memorie mai rapidă înseamnă **mai multe FPS și mai ales mai puține sacadări** (1% low mai bun). Cu cât diferența e mai mare (de exemplu 2133 față de 3200), cu atât câștigul se simte mai mult. Dacă diferența e mică (2933 față de 3200), câștigul e mic, de câteva procente.

## 1. Verifică în 10 secunde
1. Apasă **Ctrl + Shift + Esc** (Task Manager).
2. Mergi la **Performanță → Memorie**.
3. Uită-te la **Viteză**. Compar-o cu ce scrie pe memorie sau în specificațiile ei.

> În CONSTA Optimise: **Întreținere → Verificări automate** îți spune direct dacă memoria rulează sub viteza ei și cât ai de câștigat, iar **Asistentul BIOS** îți arată pașii pentru placa ta.

## 2. Intră în BIOS
Repornește PC-ul și apasă repetat **Delete** (sau **F2**) imediat după pornire. Din CONSTA Optimise poți folosi **Întreținere → Asistent BIOS → Repornește în BIOS**, fără să mai prinzi tasta.

## 3. Pornește profilul
![ASUS, modul EZ: X.M.P. trece din Disabled în Enabled, iar lângă el apare viteza din profil](/guides/xmp-asus-bios.jpg)

- **ASUS:** în **EZ Mode**, la **X.M.P.** (sau **EXPO**) alegi profilul. În Advanced (F7): **Ai Tweaker → Ai Overclock Tuner → XMP I / XMP II / EXPO**.
- **MSI:** butonul **XMP** (sau **A-XMP / EXPO**) din partea de sus a ecranului BIOS, apoi alegi **Profile 1**.
- **Gigabyte:** **Tweaker → Extreme Memory Profile (X.M.P.)** sau **EXPO**, alegi **Profile 1**.
- **ASRock:** **OC Tweaker → DRAM Configuration → Load XMP Setting** (sau **Load EXPO Profile**).

Apoi **F10 → Save & Exit**.

## 4. Prima pornire durează mai mult
Mai ales la DDR5, placa „antrenează” memoria la prima pornire după schimbare. Ecranul poate rămâne negru **1–3 minute**. Nu opri PC-ul în timpul ăsta.

## Dacă nu merge
- **Nu mai pornește sau dă erori (ecran albastru, jocuri care se închid):** placa revine de obicei singură la setările sigure după câteva încercări. Dacă nu, scoate bateria de pe placa de bază câteva minute sau folosește jumperul **Clear CMOS**.
- **Încearcă al doilea profil** sau o viteză puțin mai mică.
- **Actualizează BIOS-ul**: versiunile noi au compatibilitate mai bună cu memoriile.
- Unele **plăci de bază și procesoare mai vechi limitează** viteza memoriei (de exemplu la 2666 sau 2933). Acolo nu ai ce porni: e limita platformei.

## Bonus: dual channel
Două module merg mai repede decât unul singur de aceeași capacitate. Dacă ai două module, pune-le în sloturile recomandate de manual (de obicei **A2 și B2**, al doilea și al patrulea de la procesor). CONSTA Optimise îți arată în **Verificări automate** dacă memoria rulează în dual channel.`,
  },
  {
    slug: "monitor-144-240hz-ruleaza-la-60", category: "opt", featured: 0, published: 0, cover_key: "guides/cover-hz.jpg",
    title: "Monitorul de 144 / 240 Hz rulează la 60 Hz? Verifică asta",
    excerpt: "Un monitor rapid nu ajută dacă Windows, cablul sau portul îl țin la 60 Hz. Cele 4 locuri unde se pierde frecvența și cum o readuci.",
    title_en: "Your 144 / 240 Hz monitor running at 60 Hz? Check this",
    excerpt_en: "A fast monitor doesn't help if Windows, the cable or the port keeps it at 60 Hz. The 4 places refresh rate gets lost and how to get it back.",
    body: `Ai dat bani pe un monitor de 144, 165 sau 240 Hz, dar jocurile tot par „de 60”. Se întâmplă des și aproape mereu are o cauză simplă. **Hz** înseamnă de câte ori pe secundă se schimbă imaginea pe ecran: la 240 Hz vezi de 4 ori mai multe imagini decât la 60 Hz, deci mișcarea e mult mai clară, iar inamicii apar mai repede.

## 1. Setarea din Windows
1. **Setări → Sistem → Ecran → Ecran avansat**.
2. Dacă ai mai multe monitoare, alege-l pe cel corect sus.
3. La **Alegeți o rată de reîmprospătare** pune valoarea cea mai mare.

Windows pornește uneori monitorul la 60 Hz după o instalare nouă sau după un driver nou.

## 2. Cablul e în placa video, nu în placa de bază
Cea mai frecventă greșeală: cablul monitorului e băgat în mufele de pe spatele plăcii de bază (sus, lângă USB), nu în **placa video** (jos, orizontal). Așa jocul rulează pe placa grafică integrată, FPS-ul e mic, iar frecvența poate fi limitată. Mută cablul în placa video.

## 3. Cablul și portul
Nu orice cablu duce orice frecvență:
- **DisplayPort** e alegerea cea mai sigură pentru monitoarele de gaming.
- **HDMI vechi (1.4)** se oprește de obicei la **1080p / 120 Hz** sau **1440p / 75 Hz**. Dacă monitorul tău de 144 Hz sau 240 Hz rămâne blocat la 75 sau 120 Hz, cablul ori portul HDMI e primul suspect.
- Pentru frecvențe mari prin HDMI ai nevoie de **HDMI 2.0 sau 2.1** atât la monitor, cât și la placa video și la cablu.

Folosește cablul primit în cutia monitorului, de obicei e cel bun.

## 4. Meniul monitorului și panoul plăcii video
- Unele monitoare au în meniul lor (butoanele de pe monitor) o opțiune de **overclock** sau modul **DisplayPort 1.2 / 1.4**. Fără ea, frecvența maximă nu apare în Windows.
- **NVIDIA:** Panou de control NVIDIA → **Modificare rezoluție** → alege frecvența maximă.
- **AMD:** Adrenalin → **Afișaj**: verifică frecvența și pornește **FreeSync**.

## 5. În joc
Multe jocuri au propria setare de frecvență sau rulează în fereastră. Pune jocul pe **Fullscreen**, la frecvența maximă, și oprește V-Sync dacă ai G-Sync / FreeSync. Verifică pe **testufo.com**: sus scrie la câți Hz rulează browserul.

> CONSTA Optimise verifică **fiecare monitor** conectat, și la 2 sau mai multe monitoare. În **Întreținere → Verificări automate** vezi dacă monitorul rulează sub frecvența maximă, pe ce cablu e conectat (HDMI sau DisplayPort) și o poți corecta dintr-un click. Dacă imaginea nu apare, setarea revine singură după 15 secunde.`,
  },
  {
    slug: "memory-integrity-vbs-fps", category: "opt", featured: 0, published: 0, cover_key: "guides/vbs-memory-integrity.jpg",
    title: "Memory Integrity (VBS): îl oprești pentru FPS sau nu?",
    excerpt: "O protecție din Windows care costă, de obicei, câteva procente din FPS. Cât pierzi, ce riscuri ai dacă o oprești și cum decizi.",
    title_en: "Memory Integrity (VBS): turn it off for FPS or not?",
    excerpt_en: "A Windows protection that usually costs a few percent of FPS. How much you lose, the risks of turning it off and how to decide.",
    body: `**Memory Integrity** (în română: **Integritatea memoriei**, numită tehnic HVCI) e o protecție din Windows 11 bazată pe virtualizare (**VBS**). Verifică driverele înainte să ruleze, ca un program rău intenționat să nu poată intra în nucleul Windows. Pe multe PC-uri noi e pornită din fabrică.

## Cât FPS costă
Depinde de joc și de procesor, pentru că lovește procesorul, nu placa video:
- Testele publicate de Tom's Hardware au arătat **în medie în jur de 5%**, cu jocuri care au pierdut **până la 10%**, chiar și pe un RTX 4090.
- ComputerBase a măsurat cu Ryzen 7 5800X și RX 7900 XTX **6% din FPS** și **8% din frametime-uri**.
- În unele jocuri diferența e practic zero.

Pe scurt: câștigi câteva procente, mai mult în jocurile limitate de procesor (FiveM, CS2, Valorant) și la rezoluții mici.

## Ce pierzi dacă o oprești
O protecție în plus împotriva driverelor și programelor rău intenționate. Pe un PC pe care descarci des moduri, cheat-uri „gratuite”, programe crăpate sau fișiere din surse dubioase, **las-o pornită**: siguranța contului și a datelor tale contează mai mult decât 5% FPS.

## Cum o oprești sau o pornești
1. Deschide **Securitate Windows** (caută în Start).
2. **Securitatea dispozitivului → Detalii izolare nucleu**.
3. Comută **Integritatea memoriei** pe **Dezactivat** (sau Activat).
4. **Repornește** PC-ul.

> Atenție: unele actualizări mari de Windows o pornesc la loc. Dacă FPS-ul scade după un update, verifică din nou.

## Cum decizi
- **PC doar pentru jocuri, descarci din surse sigure:** o poți opri pentru câteva procente în plus.
- **PC folosit și pentru muncă, bancă, moduri din surse necunoscute:** las-o pornită.
- **Laptop de firmă:** nu o atinge, e setată de administratorul firmei.

> În CONSTA Optimise: **Optimizare → FPS Boost → Verificare PC** îți arată dacă e pornită. Opțiunea de oprire e în **Optimizare → Optimizare Windows**, marcată cu risc ridicat, și se poate anula oricând din **Istoric modificări**.`,
  },
  {
    slug: "fps-boost-explicat-sincer", category: "app", featured: 0, published: 0, cover_key: "guides/cover-fpsboost.jpg",
    title: "FPS Boost, explicat sincer: ce face și cât ajută",
    excerpt: "Fără promisiuni de +50% FPS. Ce schimbă exact FPS Boost, când ajută mult, când aproape deloc și unde e de fapt câștigul mare.",
    title_en: "FPS Boost, honestly explained: what it does and how much it helps",
    excerpt_en: "No +50% FPS promises. What FPS Boost changes, when it helps a lot, when barely at all, and where the big gains really are.",
    body: `Multe programe de „boost” promit FPS dublu. Testele independente arată altceva: pe un PC deja bine setat, astfel de programe aduc **de la 0 la câteva procente**. Noi preferăm să-ți spunem exact ce face FPS Boost și cât te poți aștepta, și să-ți arătăm cu un test măsurat.

## Ce face FPS Boost
- **Planul de energie potrivit procesorului tău:** High Performance pe Intel desktop, Balanced cu modul „Cea mai bună performanță” pe AMD și pe laptopuri (acolo e varianta corectă, nu una mai „agresivă”).
- **Oprește înregistrarea Xbox din fundal** (Game DVR) și aplicațiile care rulează degeaba în fundal.
- **Prioritate „Peste normal” pentru joc**, iar programele din fundal care mănâncă procesor (browser, launchere, updatere) sunt temperate cât joci.
- **Eliberează memoria RAM doar când chiar e nevoie** (când rămâi cu mai puțin de 1 GB liber), nu la fiecare câteva secunde.
- **Rezoluția cronometrului Windows** pentru cadre mai constante.

La ieșirea din joc, totul revine cum era.

## Când ajută mult
- PC pe **plan de energie economic** sau laptop pe modul **baterie / echilibrat**.
- **Multe programe în fundal**: Chrome cu zeci de taburi, Discord, launchere, actualizări.
- **Puțină memorie RAM** (8–16 GB) și jocuri grele ca FiveM.

Aici câștigul se vede mai ales la **1% low**, adică la sacadări.

## Când ajută puțin sau deloc
Pe un PC curat, cu placa video la 100% (de exemplu 4K sau setări Ultra), FPS-ul e limitat de placa video. Nimic din Windows nu o face mai rapidă. Rezultatul corect atunci e **„≈ în marjă”**, nu un plus inventat.

## Cum măsori corect
În **Benchmark → Test FPS Boost** aplicația rulează scena o dată normal și o dată cu FPS Boost, după o încălzire nemăsurată (cum fac și recenziile). Calculează și **marja de eroare** comparând cele două rulări secundă cu secundă. O diferență mai mică decât marja nu e câștig sau pierdere, ci variație normală.

> Sfat: închide Discord, browserul și Steam înainte de test. Programele deschise pot face marja de ±6% sau mai mare, iar atunci testul nu mai vede diferențe mici.

## Unde e câștigul mare
1. **Setările din joc** (Jocuri → **Setări în joc**): de la Ultra la un profil potrivit plăcii tale poți câștiga **zeci de procente**.
2. **DLSS / FSR** pe placa ta (vezi ghidul despre upscaling).
3. **XMP / EXPO** pornit, dacă memoria rulează sub viteza ei.
4. **Monitorul la frecvența maximă** și **driverul plăcii video** la zi.

FPS Boost face ca Windows să nu-ți fure performanță. Restul îl dau setările bune.`,
  },
  {
    slug: "setari-gta-v-fivem", category: "fivem", featured: 1, published: 0, cover_key: "guides/cover-gta-setari.jpg",
    title: "Cele mai bune setări pentru GTA V și FiveM, pe placa ta",
    excerpt: "Ce setări costă cel mai mult în GTA V și FiveM (Legacy și Enhanced), ce poți lăsa sus fără grijă și ce profil să alegi după placa video.",
    title_en: "The best GTA V and FiveM settings for your graphics card",
    excerpt_en: "Which settings cost the most in GTA V and FiveM (Legacy and Enhanced), what you can leave high and which profile to pick for your card.",
    body: `GTA V are zeci de setări grafice, dar doar câteva fac diferența mare de FPS. FiveM e și mai greu decât GTA Online: serverele au hărți, mașini și haine custom, deci **procesorul și memoria video** lucrează mult mai mult.

## Setările care costă cel mai mult
- **MSAA** (doar Legacy): cea mai scumpă setare din joc. MSAA x4 poate tăia o treime din FPS. Folosește **FXAA**, aproape gratuit.
- **Calitatea ierbii:** pe Ultra taie mult în afara orașului. **Normal** sau **Ridicat** e diferența cea mai mare de FPS.
- **Distanță extinsă (Extended Distance Scaling):** foarte scumpă pentru detalii pe care abia le vezi. Ține-o la **0**.
- **Umbre moi AMD CHS / NVIDIA PCSS:** cele mai scumpe tipuri de umbre. **Soft** sau **Softer** arată aproape la fel.
- **MSAA pe reflexii:** costă mult pentru o diferență abia vizibilă. **Oprit.**
- **Ray tracing** (doar Enhanced): varianta completă ia în jur de **40% din FPS**, iar iluminarea globală RT e partea cea mai grea.

## Setări care încarcă procesorul (contează mult în FiveM)
- **Densitatea și varietatea populației:** câte mașini și câți oameni sunt pe stradă.
- **Distanța detaliilor (Distance Scaling).**

Pe un procesor mai vechi, scăderea lor ajută mai mult decât orice setare grafică.

## Ce poți lăsa sus
**Texturile** (dacă ai memorie video destulă: 6 GB sau mai mult pentru Foarte ridicat), **filtrarea anizotropă x16**, **particulele**. Costă foarte puțin.

## Ce profil să alegi
| Profil | Pentru cine |
|---|---|
| Competitiv | FPS maxim pe servere aglomerate, orice placă |
| Echilibrat | 1080p, de la GTX 1060 / RX 580 în sus |
| Calitate | 1080p cu RTX 2060 / RX 5700 sau mai bună, 1440p cu plăci mai puternice |
| Ultra | Plăci de top, dacă vrei totul pornit |

La **1440p** și **4K** ai nevoie de o placă mult mai puternică pentru același profil. În **GTA V Enhanced** pornește **DLSS** (RTX) sau **FSR** (restul plăcilor) din meniul jocului.

> În CONSTA Optimise: **Jocuri → Setări în joc** citește setările tale reale din GTA V și FiveM, îți arată fiecare setare cu cât costă și profilul **Recomandat** pentru placa ta și rezoluția la care joci. Poți schimba orice setare de mână. Aplicația scrie în joc doar la **Aplică**, cu jocul închis, și păstrează originalul pentru **Restaurează**.

## Atenție la FiveM
FiveM Legacy își ține **propria copie** a setărilor GTA (în CitizenFX), separată de cea din Documente. Dacă schimbi setările în GTA single player, ele nu ajung automat în FiveM. Închide jocul înainte să modifici fișierul, altfel jocul îl rescrie la ieșire.

Pentru restul (cache, memorie, Windows) vezi și ghidul [FPS mic sau sacadat în FiveM](/ghiduri/fivem-fps-mic-sacadat).`,
  },
  {
    slug: "setari-cs2-fps", category: "games", featured: 0, published: 0, cover_key: "guides/cover-cs2.jpg",
    title: "CS2: setări pentru FPS maxim fără să pierzi vizibilitate",
    excerpt: "Setările folosite de jucătorii competitivi în Counter-Strike 2: ce oprești pentru FPS și ce nu cobori niciodată, ca să vezi adversarii.",
    title_en: "CS2: settings for maximum FPS without losing visibility",
    excerpt_en: "The settings competitive players use in Counter-Strike 2: what to turn off for FPS and what never to lower, so you can still see enemies.",
    body: `În CS2 contează două lucruri: **FPS mare și constant** (mai puține sacadări în luptele aglomerate) și **vizibilitatea**. Unele setări „de FPS” te fac să vezi mai prost adversarii. Iată cum le echilibrezi.

## Video
- **Mod afișare:** Fullscreen.
- **Rata de reîmprospătare:** maximul monitorului (vezi ghidul despre monitorul care rulează la 60 Hz).
- **V-Sync:** oprit, pentru mai puțină întârziere.
- **NVIDIA Reflex:** **Pornit** (sau Pornit + Boost). Scade întârzierea dintre click și imagine.
- **AMD FSR:** **Oprit**. Face imaginea neclară. Folosește-l doar pe plăci foarte slabe.

## Grafică avansată
| Setare | Recomandat | De ce |
|---|---|---|
| Anti-aliasing | **x4 MSAA** | Margini curate, cost rezonabil. x8 costă mult. |
| Calitatea umbrelor | **Ridicat** | Nu o pune pe Scăzut: vezi adversarii după umbră. |
| Umbre dinamice | **Toate** | Arată umbrele jucătorilor de la toate luminile. |
| Detaliul texturilor | Mediu / Ridicat | Depinde de memoria video, aproape deloc de FPS. |
| Filtrarea texturilor | Anizotrop x4–x16 | Costă foarte puțin. |
| Detaliul shaderelor | **Scăzut** | Câștig de FPS în luptele cu multe efecte. |
| Detaliul particulelor | **Scăzut** | Fum, molotov, scântei. Costă în rundele cu multe grenade. |
| Ocluzie ambientală | **Oprit** | Umbre fine, FPS în plus. |
| High Dynamic Range | **Performanță** | Mai ieftin. |

## FPS maxim sau plafon?
**Nelimitat** dă cea mai mică întârziere dacă placa nu e mereu la 100%. Dacă FPS-ul sare mult (de exemplu între 200 și 400), un **plafon** puțin peste valoarea pe care o ține constant face jocul mai fluid. Cu G-Sync / FreeSync, Reflex pornit pune singur un plafon potrivit.

## Restul PC-ului
CS2 depinde mult de procesor și de memorie: **XMP / EXPO** pornit și Windows curat (fără zeci de programe în fundal) contează la fel de mult ca setările.

> În CONSTA Optimise: **Jocuri → Setări în joc** citește fișierul tău de setări din CS2 (cs2_video.txt) și îți arată fiecare setare de mai sus, cu profilul potrivit plăcii tale. Aplică doar cu jocul închis: Steam Cloud și jocul pot rescrie fișierul la ieșire.`,
  },
  {
    slug: "dlss-fsr-frame-generation", category: "opt", featured: 0, published: 0, cover_key: "guides/cover-upscaling.jpg",
    title: "DLSS, FSR și Frame Generation pe înțelesul tuturor",
    excerpt: "Ce sunt upscaling-ul și Frame Generation, de ce dau atâtea FPS, când merită și ce să alegi pe placa ta: NVIDIA, AMD sau Intel.",
    title_en: "DLSS, FSR and Frame Generation in plain words",
    excerpt_en: "What upscaling and Frame Generation are, why they add so many FPS, when they're worth it and what to pick on NVIDIA, AMD or Intel.",
    body: `Cel mai mare câștig de FPS din jocurile noi nu vine din Windows, ci din **upscaling** și **Frame Generation**. Pe scurt: placa video desenează mai puțin, iar inteligența artificială completează restul.

## Upscaling: DLSS, FSR, XeSS
Jocul desenează imaginea la o rezoluție mai mică (de exemplu 1080p în loc de 1440p), apoi o reconstruiește la rezoluția ecranului, folosind informații din cadrele anterioare. Rezultatul arată aproape ca rezoluția nativă, cu **mult mai multe FPS**.

Modurile, de la cea mai bună imagine la cele mai multe FPS:
- **Quality (Calitate):** diferență foarte mică față de nativ. **Alegerea implicită.**
- **Balanced (Echilibrat).**
- **Performance (Performanță):** bun la 4K, unde pierderea se vede puțin.
- **Ultra Performance:** doar pentru 8K sau plăci foarte slabe.
- **DLAA / Native AA:** fără creștere de FPS, doar imagine mai curată.

## Frame Generation: cadre generate
Placa video creează **cadre în plus între cele reale**. FPS-ul afișat crește mult și mișcarea pare mai fluidă, **dar întârzierea nu scade**: jocul răspunde tot după cadrele reale.
- Merită când ai deja **cel puțin 50–60 FPS** reali. Sub asta apar artefacte și întârziere vizibilă.
- **Nu e pentru jocurile competitive** (CS2, Valorant), unde contează reacția, nu FPS-ul afișat.
- E excelent pentru jocurile single player grele, cu ray tracing.

## Ce ai pe placa ta
**NVIDIA**
- **Orice RTX** (seria 20 și mai nouă): DLSS upscaling, inclusiv modelul transformer nou.
- **RTX 40 și 50:** Frame Generation.
- **RTX 50:** Multi Frame Generation (până la 3 cadre generate pentru fiecare cadru real), iar cu **DLSS 4.5** până la 5 cadre, cu modul **dinamic**, care generează doar câte cadre trebuie pentru frecvența monitorului.
- Din **aplicația NVIDIA** poți forța versiunea nouă de DLSS în jocurile mai vechi.

**AMD**
- **FSR 3** (upscaling clasic) merge pe aproape orice placă, iar Frame Generation FSR 3 merge de la **RX 5000** în sus.
- **FSR cu AI (FSR 4 / „Redstone”):** imagine mult mai bună. A pornit pe **RX 9000**, iar în 2026 AMD a adus upscaling-ul FSR 4.1 și pe **RX 7000** și **RX 6000**.
- Frame Generation cu AI: doar **RX 9000**.

**Intel**
- **XeSS** merge și pe plăcile NVIDIA și AMD, dar pe **Intel Arc** are varianta cea mai bună.

## Ce să alegi
| Placa ta | Alege |
|---|---|
| NVIDIA RTX | **DLSS Quality**; Frame Generation doar în jocurile single player |
| AMD RX 9000 | **FSR 4** (AI) Quality |
| AMD RX 6000 / 7000 | FSR 4.1 dacă jocul și driverul îl au, altfel **FSR 3 Quality** |
| GTX, RX mai vechi | **FSR 3** sau **XeSS** Quality |
| Intel Arc | **XeSS** |

> În CONSTA Optimise: **Jocuri → Verificare jocuri** îți arată ce suportă placa ta (DLSS, Frame Generation, FSR, Reflex), iar după ce aplici o presetare în GTA V Enhanced îți spune exact ce să alegi în meniul jocului.`,
  },
  {
    slug: "sacadari-in-jocuri-stutter", category: "opt", featured: 0, published: 0, cover_key: "guides/cover-sacadari.jpg",
    title: "Sacadări în jocuri: de ce ai FPS mare și tot se mișcă prost",
    excerpt: "FPS-ul mediu arată bine, dar jocul „se agață”. Cauzele cele mai des întâlnite (shadere, memorie video, căldură, programe în fundal) și cum o găsești pe a ta.",
    title_en: "Game stutter: why high FPS still feels choppy",
    excerpt_en: "Average FPS looks fine but the game hitches. The most common causes (shaders, video memory, heat, background apps) and how to find yours.",
    body: `Ai 120 FPS, dar jocul tot dă din când în când „agățări”. FPS-ul mediu nu spune toată povestea: contează **cât de constant** vin cadrele. Un singur cadru care durează 80 ms în loc de 8 ms se simte ca o sacadare, chiar dacă media e mare.

## Ce să urmărești: 1% low
**1% low** e media celor mai lente 1% dintre cadre. Dacă ai 140 FPS medie și 35 FPS la 1% low, ai sacadări. Benchmark-ul din CONSTA Optimise și raportul de sesiune îți arată 1% low și 0.1% low, nu doar media.

## Cauzele cele mai des întâlnite
### 1. Compilarea shaderelor
La prima rulare a unui joc, după un update al jocului sau **după un driver nou**, jocul pregătește efectele grafice (shaderele) din mers. Primele minute sau primele sesiuni sacadează. Dacă jocul are un ecran de „compilare shadere” la pornire, lasă-l să termine. Sacadările de felul ăsta dispar singure după ce ai jucat puțin.

### 2. Memoria video plină
Când texturile nu mai încap în memoria plăcii video, jocul le mută în RAM și apar sacadări mari. Scade **calitatea texturilor** cu o treaptă. Pe plăcile de 6–8 GB e cauza numărul 1 în jocurile noi și în FiveM, pe serverele cu multe mașini custom.

### 3. Memoria RAM plină
Cu 16 GB, un joc greu plus Chrome și Discord umplu memoria. Închide browserul cât joci sau treci la 32 GB.

### 4. Căldura
Când procesorul sau placa video se încălzesc prea tare, își scad singure frecvența. Rezultat: FPS care scade după 10–20 de minute de joc. Vezi ghidul despre temperaturi.

### 5. Programe în fundal
Actualizări Windows, scanări antivirus, launchere care descarcă jocuri, overlay-uri (Discord, Steam, NVIDIA, Xbox Game Bar). Fiecare poate opri jocul pentru o clipă.

### 6. V-Sync și plafonul de FPS
FPS care sare mult între valori dă senzație de neuniformitate. Cu G-Sync / FreeSync, un plafon puțin sub frecvența monitorului (de exemplu 138 la un monitor de 144 Hz) face mișcarea mult mai uniformă.

### 7. Jocul de pe HDD
Jocurile moderne pe un hard disk clasic sacadează la încărcarea zonelor noi. Mută-le pe SSD.

> Pe procesoarele AMD Ryzen mai vechi, cu TPM-ul din procesor (fTPM) pornit, au existat sacadări rare de câteva secunde, rezolvate prin **actualizarea BIOS-ului**.

## Cum găsești cauza
> În CONSTA Optimise:
> - **Overlay-ul din joc** (Ctrl + Shift + O) îți arată FPS-ul, temperaturile și încărcarea în timp real.
> - **Raportul de după sesiune** îți arată cum a mers jocul.
> - **Alertele inteligente** te anunță dacă procesorul sau placa video stau prea calde sau dacă se umple memoria RAM în joc.
> - **FPS Boost** temperează programele din fundal cât joci.`,
  },
  {
    slug: "temperaturi-normale-procesor-placa-video", category: "hw", featured: 0, published: 0, cover_key: "guides/temperaturi-consta.jpg",
    title: "Temperaturi normale pentru procesor și placa video",
    excerpt: "Câte grade sunt normale în repaus și în joc, de la ce temperatură să te îngrijorezi și ce faci dacă PC-ul se încălzește prea tare.",
    title_en: "Normal CPU and GPU temperatures",
    excerpt_en: "How many degrees are normal at idle and in games, when to worry and what to do if your PC runs too hot.",
    body: `Procesoarele și plăcile video moderne sunt făcute să meargă cald. Contează mai mult **cât de des** ajung la limită decât un vârf scurt.

## Procesorul
| Situație | Normal |
|---|---|
| Repaus (desktop, browser) | 30–50 °C |
| În joc | 60–85 °C |
| Test de stres | poate atinge limita câteva momente |

- **Intel:** limita (TjMax) e de **100 °C** la majoritatea procesoarelor recente. Acolo procesorul își scade singur frecvența ca să nu se strice. Vârfuri scurte sunt normale. **Ore întregi la 100 °C în jocuri nu sunt normale**: ai o problemă de răcire sau setări prea agresive pe placa de bază.
- **AMD Ryzen 7000 și 9000:** sunt făcute să urce până la **95 °C** sub sarcină mare, ca să scoată frecvența maximă. Nu e un defect.
- **Laptopuri:** 85–95 °C în joc sunt des întâlnite. Un suport cu ventilatoare și curățarea prafului ajută mult.

## Placa video
- **Temperatura principală:** 60–80 °C în joc e normal.
- **Hot spot (punctul cel mai cald):** de obicei cu 10–20 °C peste temperatura principală.
- **Memoria video:** la memoriile GDDR6X și GDDR7 valori de 90–100 °C sub sarcină sunt întâlnite. Peste ce spune producătorul plăcii, verifică răcirea.

## Când să te îngrijorezi
- FPS-ul **scade după 10–20 de minute** de joc.
- Ventilatoarele urlă permanent.
- PC-ul se oprește singur sau dă ecran albastru doar în jocuri.
- Diferența dintre temperatura principală a plăcii video și hot spot depășește **25–30 °C** (pasta termică s-a uscat sau s-a deplasat).

## Ce faci
1. **Curăță praful** din filtre, radiatoare și ventilatoare (aer comprimat, cu ventilatoarele ținute să nu se învârtă).
2. **Fluxul de aer:** față și jos trag aer, spate și sus îl scot. Nu ține PC-ul închis într-un dulap.
3. **Curba ventilatoarelor** din BIOS: mai agresivă peste 70 °C.
4. **Pasta termică:** după 3–5 ani merită schimbată, la procesor și la placa video.
5. **Intel 13 / 14:** pornește profilul **Intel Default Settings** din BIOS. Reduce temperatura și protejează procesorul (vezi ghidul despre instabilitatea Intel).

> În CONSTA Optimise: **Monitorizare → Senzori live** îți arată toate temperaturile, inclusiv hot spot și memoria video, cu istoric. **Alertele inteligente** (Setări) te anunță dacă procesorul sau placa video stau prea calde, cel mult o dată la 30 de minute.`,
  },
  {
    slug: "driver-placa-video-actualizare-curata", category: "hw", featured: 0, published: 0, cover_key: "guides/cover-driver.jpg",
    title: "Driverul plăcii video: când și cum îl actualizezi curat",
    excerpt: "Driverul greșit sau prea vechi îți poate lua FPS și stabilitate. Cum îl actualizezi corect, ce e o instalare curată și când ai nevoie de DDU.",
    title_en: "Graphics driver: when and how to update it cleanly",
    excerpt_en: "An old or broken driver can cost FPS and stability. How to update properly, what a clean install is and when you need DDU.",
    body: `Driverul e programul prin care Windows și jocurile vorbesc cu placa video. Driverele noi aduc **optimizări pentru jocurile noi**, reparații de bug-uri și funcții noi (de exemplu versiuni noi de DLSS sau FSR).

## Când îl actualizezi
- Când apare un **joc nou** pe care îl joci (driverele „Game Ready” sunt făcute pentru el).
- Când ai **crash-uri** sau probleme grafice.
- O dată la **1–3 luni**, dacă totul merge bine.

**Nu** e nevoie să instalezi fiecare driver în ziua apariției. Și nu actualiza chiar înainte de un turneu sau de o sesiune importantă: driverele noi recompilează shaderele, iar primele sesiuni pot avea sacadări.

## De unde
- **NVIDIA:** aplicația **NVIDIA** (a înlocuit GeForce Experience) sau nvidia.com. Alege **Game Ready**. Studio e pentru editare video, cu actualizări mai rare.
- **AMD:** **AMD Software: Adrenalin Edition** sau amd.com.
- **Intel Arc:** **Intel Graphics Software** sau intel.com.

Windows Update instalează uneori un driver mai vechi peste al tău. Ia driverul mereu de la producător.

## Instalare normală sau curată
1. **Actualizare normală:** instalezi peste driverul vechi. E suficientă în 90% din cazuri.
2. **Instalare curată:** NVIDIA → instalator → **Personalizat (Avansat)** → bifează **Efectuare instalare curată**. Șterge setările vechi ale driverului. Bună când ai probleme mici.
3. **DDU (Display Driver Uninstaller):** curăță tot ce a rămas de la driverele vechi. Folosește-l **doar** dacă ai crash-uri care nu dispar, ecran negru după actualizare sau când **schimbi marca plăcii** (de exemplu de la AMD la NVIDIA).

## Pașii cu DDU
1. Descarcă **mai întâi** driverul nou și DDU (de la wagnardsoft.com sau guru3d.com).
2. Deconectează internetul, ca Windows să nu instaleze singur alt driver.
3. Pornește în **Safe Mode**.
4. În DDU alege tipul (GPU) și marca, apoi **Clean and restart**.
5. Instalează driverul nou și reconectează internetul.

> Dacă un driver nou îți strică un joc, întoarce-te la cel anterior: pe NVIDIA și AMD găsești driverele vechi pe site-ul producătorului.

> În CONSTA Optimise: **Întreținere → Verificări automate** îți spune dacă driverul plăcii video e vechi și de când e.`,
  },
  {
    slug: "intel-13-14-instabilitate-microcod", category: "hw", featured: 0, published: 0, cover_key: "guides/cover-intel.jpg",
    title: "Intel 13 / 14 instabil: microcodul și Intel Default Settings",
    excerpt: "Ai un i5, i7 sau i9 din generația 13 sau 14 și jocuri care se închid fără motiv? Ce e problema Vmin Shift, cum o previi și ce faci dacă procesorul e deja afectat.",
    title_en: "Unstable Intel 13th / 14th gen: microcode and Intel Default Settings",
    excerpt_en: "Got a 13th or 14th gen i5, i7 or i9 and games crashing for no reason? What Vmin Shift is, how to prevent it and what to do if your CPU is already affected.",
    body: `Procesoarele Intel Core desktop din **generația 13 și 14** (mai ales i7 și i9, modelele K și cele de 65 W în sus) au avut o problemă cunoscută: **Vmin Shift Instability**. Pe scurt, procesorul primea **tensiuni prea mari**, iar în timp a început să aibă nevoie de mai multă tensiune ca să fie stabil. Rezultatul: crash-uri care apar din ce în ce mai des.

## Semne că ești afectat
- Jocuri care se închid fără mesaj, mai ales la încărcare sau la compilarea shaderelor.
- Erori de tipul „out of video memory” în jocurile pe Unreal Engine, deși placa video are memorie destulă.
- Ecran albastru, PC care repornește singur.
- Probleme la dezarhivare sau la instalarea jocurilor (fișiere „corupte”).

## Ce a reparat Intel
Intel a lansat mai multe actualizări de **microcod** (codul intern al procesorului), livrate prin **actualizarea BIOS-ului** plăcii de bază:
- **0x129:** limitează cererile de tensiune peste 1,55 V.
- **0x12B:** repară tensiunile prea mari în repaus și la sarcini ușoare.
- **0x12F** (mai 2025): îmbunătățiri suplimentare pentru PC-urile care stau pornite mult timp.

Intel spune că actualizările nu scad performanța. A extins și **garanția** pentru procesoarele afectate.

## Ce faci
1. **Actualizează BIOS-ul** plăcii de bază la ultima versiune, care are microcodul **0x12F sau mai nou**. Ia BIOS-ul de pe site-ul producătorului plăcii (ASUS, MSI, Gigabyte, ASRock), pentru modelul tău exact.
2. În BIOS pornește profilul **Intel Default Settings** (poate apărea ca „Intel Baseline Profile” sau „Intel Default”), în loc de limitele „nelimitate” puse din fabrică de unele plăci.
3. Pornește din nou **XMP**, dacă s-a resetat după actualizare (vezi ghidul despre XMP / EXPO).

> Microcodul **previne** problema, dar **nu repară** un procesor deja degradat. Dacă ai crash-uri și după BIOS nou cu Intel Default Settings, cere înlocuirea procesorului în garanție (prin magazin sau direct la Intel).

## Cine NU e afectat
Procesoarele **Core Ultra 200S** (Arrow Lake), laptopurile cu procesoare mobile și procesoarele AMD.

> În CONSTA Optimise: **Întreținere → Asistent BIOS** îți arată versiunea de microcod și cât de vechi e BIOS-ul și te avertizează dacă procesorul tău e din generațiile afectate și microcodul e vechi. Tot de acolo poți reporni direct în BIOS.`,
  },
];
