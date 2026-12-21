// CONSTA-Optimise — site + API licențe + update-uri. Bun, un singur fișier (Railway Function).
import { SQL, S3Client } from "bun";
import { AsyncLocalStorage } from "node:async_hooks";
import { GHIDURI } from "./ghiduri";

const E = Bun.env;
const DB_URL = E.DATABASE_URL || "sqlite://consta-dev.db";
const PG = !DB_URL.startsWith("sqlite");
const db = new SQL(DB_URL);
const DISCORD = E.DISCORD_CONTACT || "";
const DISCORD_ENV = E.DISCORD_INVITE || "";
/** Invitația permanentă pe serverul de Discord, creată de bot (tabela bot_config, aceeași bază de date). */
let SERVER_INVITE = "";
const inviteUrl = () => SERVER_INVITE || DISCORD_ENV;
const TOKEN_DAYS = 14;

// ---------------- Limbă (RO / EN) ----------------
const EN: Record<string, string> = {"Livestream automat în OBS": "Automatic livestream in OBS","Kick sau YouTube: scenele, 6 teme animate, camera, microfonul și scurtăturile de taste se construiesc singure în OBS. Le vezi pe site înainte.": "Kick or YouTube: scenes, 6 animated themes, camera, mic and hotkeys are built in OBS for you. Preview them on the website first.","Înregistrare inteligentă": "Smart recording","FiveM direct pe YouTube ca video nelistat, fără să-ți umpli discul. Calitatea se alege singură după placa video și internet.": "FiveM straight to YouTube as an unlisted video, without filling your drive. Quality is picked for your graphics card and connection.","Ghiduri, tips & tricks": "Guides, tips & tricks","Pași clari, cu imagini: OBS, primul live pe Kick, FPS mai mare în FiveM. Gratuit pentru cei cu cont.": "Clear steps with pictures: OBS, your first Kick stream, more FPS in FiveM. Free with an account.","Livestream pe Kick și YouTube: scene, teme și overlay-uri animate, construite automat în OBS": "Livestreaming on Kick and YouTube: scenes, themes and animated overlays, built automatically in OBS","Înregistrare FiveM pe YouTube fără să-ți umpli discul, plus ghiduri și tips & tricks": "FiveM recording to YouTube without filling your drive, plus guides and tips & tricks","Overlay-uri pentru live": "Live overlays","Previzualizare live": "Live preview","Cum arată scenele tale în OBS": "How your scenes look in OBS","Alege tema, scena, numele canalului și platforma. Ce vezi aici e exact overlay-ul pe care aplicația îl pune în OBS, cu animații în timp real.": "Pick the theme, scene, channel name and platform. What you see here is exactly the overlay the app puts into OBS, animated in real time.","Previzualizare overlay": "Overlay preview","Ecran complet": "Full screen","Tema": "Theme","Scena": "Scene","Numele canalului": "Channel name","ex: consta": "e.g. consta","Platforma": "Platform","Elemente animate (insigna LIVE, cardul „Dă follow”)": "Animated elements (LIVE badge, “Follow” card)","Am cameră web": "I have a webcam","În aplicație: LIVESTREAM → Live → alegi aceleași lucruri și apeși „Construiește live-ul în OBS”. Textele se pot schimba din „Textele mele”.": "In the app: LIVESTREAM → Live → pick the same options and press “Build the live in OBS”. You can change the text under “My own text”.","Ghidul complet al temelor și scenelor": "Full guide to themes and scenes","Previzualizează overlay-urile animate de live din CONSTA Optimise.": "Preview the animated live overlays from CONSTA Optimise.","Previzualizare live a overlay-urilor": "Live overlay preview","Vezi cum arată fiecare temă și scenă în OBS, cu animații, cu numele canalului tău.": "See how every theme and scene looks in OBS, animated, with your channel name.","OBS Studio, FiveM, GTA V, Kick și YouTube sunt mărci ale proprietarilor lor. CONSTA Optimise nu este afiliat cu ei; logo-urile apar doar ca să arate despre ce e ghidul.": "OBS Studio, FiveM, GTA V, Kick and YouTube are trademarks of their owners. CONSTA Optimise is not affiliated with them; logos are shown only to say what each guide is about.","Restul ghidului e pentru cei cu cont": "The rest of this guide is for members","Contul e gratuit și durează câteva secunde. Primești acces la toate ghidurile, cu toți pașii și imaginile.": "Your account is free and takes a few seconds. You get every guide in full, with all the steps and pictures.","Am deja cont": "I already have an account","cu cont gratuit": "free account","Prezentarea aplicației CONSTA Optimise": "CONSTA Optimise app trailer","Pornește sunetul": "Sound on","Oprește sunetul": "Sound off","Despre noi": "About us","Confidențialitate": "Privacy","Cookie-uri": "Cookies","și": "and","Politica de confidențialitate": "Privacy Policy","Cine suntem și cum lucrăm: siguranță, transparență și datele tale rămân ale tale.": "Who we are and how we work: safety, transparency, and your data stays yours.","Bifează confirmarea ca să poți descărca.": "Tick the confirmation to download.","Vreau ca furnizarea aplicației să înceapă imediat și înțeleg că, odată începută, îmi pierd dreptul de retragere de 14 zile.": "I want supply of the app to start immediately and I understand that, once it has started, I lose my 14-day right to cancel.","Confirm și descarc": "Confirm and download","Ai confirmat livrarea imediată și renunțarea la dreptul de retragere pe {0}.": "You confirmed immediate supply and waived your right to cancel on {0}.","Ghiduri": "Guides","Toate": "All","Ghiduri și tutoriale": "Guides and tutorials","Pas cu pas, cu imagini: cum îți configurezi PC-ul, OBS-ul și FiveM-ul ca să scoți maximum din ele.": "Step by step, with pictures: how to set up your PC, OBS and FiveM to get the most out of them.","Primele ghiduri apar în curând.": "The first guides are coming soon.","Ghiduri pas cu pas pentru optimizare PC, FiveM și OBS.": "Step-by-step guides for PC optimization, FiveM and OBS.","Citește ghidul": "Read the guide","{0} min de citit": "{0} min read","Ciornă: doar administratorii văd această pagină.": "Draft: only admins can see this page.","Editează": "Edit","Toate ghidurile": "All guides","Vrei să faci totul automat?": "Want it all done automatically?","CONSTA Optimise aplică singur pașii din ghiduri, cu un click și cu anulare oricând.": "CONSTA Optimise applies the steps from these guides for you, in one click, and you can undo anytime.","Vezi pachetele": "See plans","Cuprins": "Contents","Alte ghiduri": "More guides","/ 32 GB": "/ 32 GB","6 optimizări aplicate": "6 tweaks applied","Acasă": "Home","Acces restricționat.": "Restricted access.","Activ": "Active","Activează": "Activate","Activează licența": "Activate your license","Activează-ți accesul": "Activate your access","Actualizat.": "Updated.","Actualizează": "Update","Acțiune": "Action","Admin · nelimitat": "Admin · unlimited","Administrare": "Admin","Ai atins limita de {0} PC-uri. Scoate un PC vechi din contul tău de pe site.": "You've reached the limit of {0} PCs. Remove an old PC from your account on the website.","Ai nevoie de o licență activă.": "You need an active license.","Alege fișierul installerului.": "Choose the installer file.","Am citit și accept": "I have read and accept the","Ascunde": "Hide","Ascunsă": "Hidden","Autentificare": "Sign in","Autentifică-te": "Sign in","Bine ai revenit": "Welcome back","CONSTA Optimise: monitorizare hardware, optimizare Windows și FPS Boost pentru PC-uri de gaming.": "CONSTA Optimise: hardware monitoring, Windows tuning and FPS Boost for gaming PCs.","Calculatoare": "PCs","Calculatoare conectate": "Connected PCs","Caută": "Search","Caută după email sau nume": "Search by email or name","Cine": "Who","Confirmă parola": "Confirm password","Consolă de administrare": "Admin console","Cont creat! Bine ai venit.": "Account created. Welcome!","Contul meu": "My account","Contul nu are încă o licență activă. Intră pe site pentru detalii.": "This account doesn't have an active license yet. Visit the website for details.","Conturi": "Accounts","Copiază": "Copy","Creat": "Created","Creează cont": "Create account","Creează unul": "Create one","Creează-ți contul": "Create your account","Cu acest cont te autentifici și în aplicație.": "You'll use this account to sign in to the app too.","Cum funcționează": "How it works","Cum să-ți spunem": "What should we call you","Curățare": "Cleanup","Când": "When","Dashboard": "Dashboard","Date de autentificare incorecte.": "Incorrect sign-in details.","Datele de contact vor fi disponibile în curând.": "Contact details will be available soon.","Descarci aplicația din cont și te autentifici cu aceleași date.": "Download the app from your account and sign in with the same details.","Descarcă și optimizează": "Download and optimize","Detalii": "Details","Email": "Email","Email invalid.": "Invalid email.","Email sau parolă greșită.": "Wrong email or password.","Email și parolă. Durează câteva secunde.": "Email and password. It takes a few seconds.","Emailul contului": "Account email","Eroare de server.": "Server error.","Excelent": "Excellent","Există deja un cont cu acest email.": "An account with this email already exists.","Expirată": "Expired","Fiecare setare vine cu o explicație: ce face, de ce contează și cât de sigură este.": "Every setting comes with an explanation: what it does, why it matters and how safe it is.","Funcții": "Features","Fără licență": "No license","Game Boost": "Game Boost","Generez o parolă nouă pentru {0}?": "Generate a new password for {0}?","Gestionează": "Manage","ID": "ID","ID PC lipsă.": "Missing PC ID.","Ieșire": "Sign out","Installer (.exe)": "Installer (.exe)","Intră în contul tău CONSTA Optimise.": "Sign in to your CONSTA Optimise account.","Licența a fost suspendată. Contactează-ne pe Discord.": "Your license has been suspended. Contact us on Discord.","Licența ta": "Your license","Licența ta a expirat. Contactează-ne pentru prelungire.": "Your license has expired. Contact us to renew it.","Licențe active": "Active licenses","Licență": "License","Licență reactivată.": "License restored.","Licență salvată.": "License saved.","Licență suspendată.": "License suspended.","Mbps": "Mbps","Memorie": "Memory","Monitorizare hardware, optimizare Windows și FPS Boost într-o singură aplicație. Clară, rapidă și sigură.": "Hardware monitoring, Windows tuning and FPS Boost in one app. Clear, fast and safe.","Nicio versiune publicată încă.": "No version published yet.","Nicio versiune încă.": "No versions yet.","Niciun calculator conectat încă.": "No PCs connected yet.","Notă": "Note","Noutăți": "What's new","Noutăți (câte una pe rând)": "Release notes (one per line)","Nume": "Name","Optimizare": "Tuning","PC scos.": "PC removed.","PC-ul tău,": "Your PC,","PC-uri": "PCs","Pagina nu există.": "This page doesn't exist.","Pagina nu există": "Page not found","Parola a fost schimbată.": "Password changed.","Parola actuală": "Current password","Parola actuală e greșită.": "Your current password is wrong.","Parola de administrator": "Administrator password","Parola nouă": "New password","Parola nouă: minim {0} caractere.": "New password: at least {0} characters.","Parola nouă: {0}  (trimite-o utilizatorului; o poate schimba din cont)": "New password: {0}  (send it to the user; they can change it from their account)","Parola trebuie să aibă minim 8 caractere.": "Password must be at least 8 characters.","Parolele nu coincid.": "Passwords don't match.","Parolă": "Password","Pe viață": "Lifetime","Pentru Windows 10 și 11": "For Windows 10 and 11","Placă video": "Graphics card","Prea multe încercări. Așteaptă câteva minute.": "Too many attempts. Wait a few minutes.","Prea multe încercări. Încearcă mai târziu.": "Too many attempts. Try again later.","Prima versiune va fi disponibilă în curând.": "The first version will be available soon.","Procesor": "Processor","Profiluri": "Profiles","Publicată": "Published","Publică": "Publish","Publică imediat": "Publish now","Publică o versiune": "Publish a version","Până la {0}": "Until {0}","Reactivează": "Restore","Resetează parola": "Reset password","Rețea": "Network","Salut, {0}.": "Hi, {0}.","Salvează": "Save","Schimbă parola": "Change password","Scoate": "Remove","Scor sistem": "System score","Scoți acest calculator? Va trebui să te autentifici din nou pe el.": "Remove this PC? You'll need to sign in on it again.","Scrie-mi pe Discord și trimite emailul contului. După confirmarea plății, descărcarea apare automat aici.": "Message me on Discord with your account email. Once payment is confirmed, the download appears here automatically.","Senzori": "Sensors","Sesiune expirată, încearcă din nou.": "Session expired, please try again.","Sesiune expirată. Autentifică-te din nou.": "Session expired. Please sign in again.","Sesiune invalidă pe acest PC.": "Invalid session on this PC.","Suspendată": "Suspended","Suspendă": "Suspend","Termeni și condiții": "Terms and conditions","Dă acces la Shaders": "Give Shaders access","Scoți accesul la CONSTA Shaders pentru {0}?": "Remove CONSTA Shaders access for {0}?","Acces CONSTA Shaders dat. Apare în aplicație în câteva minute.": "CONSTA Shaders access given. It shows up in the app within minutes.","Acces CONSTA Shaders scos.": "CONSTA Shaders access removed.","Termenii și condițiile": "Terms and Conditions","Tip": "Type","Tot ce ai nevoie. Nimic în plus.": "Everything you need. Nothing you don't.","Trebuie să accepți termenii și condițiile.": "You need to accept the terms and conditions.","Trei pași până la primul boost.": "Three steps to your first boost.","Utilizator": "Username","Versiune": "Version","Versiune invalidă (ex: 1.1.0).": "Invalid version (e.g. 1.1.0).","Versiune publică": "Public version","Versiune ștearsă.": "Version deleted.","Versiunea {0}": "Version {0}","Versiunea {0} a fost încărcată.": "Version {0} uploaded.","Versiuni": "Versions","Windows 10 și 11": "Windows 10 and 11","Zile": "Days","ex: plătit Revolut": "e.g. paid via Revolut","la potențial maxim.": "at full potential.","Îmi scrii pe Discord cu emailul contului și stabilim detaliile.": "Message me on Discord with your account email and we'll sort out the details.","În curând.": "Coming soon.","Încarcă": "Upload","Întrebări": "FAQ","Întrebări frecvente": "Frequently asked questions","Întreținere": "Maintenance","Șterge": "Delete","Ștergi versiunea {0}?": "Delete version {0}?","Continuă": "Continue","Ai deja cont?": "Already have an account?","Nu ai cont?": "No account?","Ai uitat parola? Scrie-mi pe Discord.": "Forgot your password? Message me on Discord.","Descarcă versiunea {0}": "Download version {0}","După instalare te autentifici cu emailul și parola contului.": "After installing, sign in with your account email and password.","Scrie-mi pe Discord": "Message me on Discord","Descoperă funcțiile": "Explore features","Optimizare PC pentru gaming": "PC optimization for gaming","Senzori live": "Live sensors","Tot hardware-ul tău, în timp real": "All your hardware, in real time","Temperaturi, frecvențe, consum și turații pentru procesor, placa video, memorie și SSD. Peste o sută de senzori, citiți o dată pe secundă, cu istoric și praguri de avertizare.": "Temperatures, clocks, power and fan speeds for your CPU, GPU, memory and SSD. Over a hundred sensors read every second, with history and warning thresholds.","FPS Boost": "FPS Boost","Plan de energie Ultimate, Game Mode, prioritate pentru jocuri și eliberarea memoriei. Activezi tot cu un click.": "Ultimate power plan, Game Mode, game priority and memory cleanup. Turn it all on with one click.","Debloat fără riscuri": "Risk-free debloat","Copilot, OneDrive, aplicațiile preinstalate și telemetria se pot scoate, iar fiecare opțiune spune clar ce face.": "Remove Copilot, OneDrive, preinstalled apps and telemetry, with every option clearly explained.","Un update de Windows ți-a resetat setările? Reaplici profilul și revii exact unde erai.": "A Windows update reset your settings? Reapply your profile and you're right back where you were.","Curățare inteligentă": "Smart cleanup","Fișiere temporare, cache-uri de browser, Discord, Steam și shadere. Documentele și jocurile nu sunt atinse.": "Temporary files, browser caches, Discord, Steam and shaders. Your documents and games are never touched.","Întreținere ghidată": "Guided maintenance","O listă clară cu ce trebuie făcut săptămânal, lunar și după fiecare update de Windows, cu explicații și remindere.": "A clear list of what to do weekly, monthly and after every Windows update, with explanations and reminders.","Construit pentru siguranță": "Built for safety","Punct de restaurare înainte de modificări, fiecare setare se poate anula și nu folosim „registry cleaner”. Sistemul tău rămâne stabil.": "A restore point before any change, every setting can be undone, and no \"registry cleaner\". Your system stays stable.","Cum cumpăr o licență?": "How do I buy a license?","Îți creezi un cont, apoi îmi scrii pe Discord cu emailul contului. După plată activez licența, iar descărcarea apare imediat în contul tău.": "Create an account, then message me on Discord with your account email. After payment I activate your license and the download appears in your account right away.","Pe câte calculatoare o pot folosi?": "How many PCs can I use it on?","Fiecare licență include un număr de calculatoare, de obicei două. Poți elibera oricând un loc din pagina contului.": "Each license includes a number of PCs, usually two. You can free up a seat any time from your account page.","Îmi poate afecta sistemul?": "Can it harm my system?","Aplicația creează un punct de restaurare înainte de modificări, iar fiecare optimizare poate fi anulată. Curățarea nu atinge fișierele personale.": "The app creates a restore point before making changes, and every tweak can be undone. Cleanup never touches your personal files.","Cum primesc actualizările?": "How do I get updates?","Aplicația verifică singură dacă există o versiune nouă, îți arată ce s-a schimbat și se actualizează cu un click.": "The app checks for new versions on its own, shows you what changed and updates in one click.","Funcționează fără internet?": "Does it work offline?","Da. După autentificare, aplicația funcționează offline până la 14 zile.": "Yes. After you sign in, the app works offline for up to 14 days.","Securitate": "Security","Utilizatori": "Users","Jurnal": "Log","Backup-ul e prea mare.": "The backup is too large.","Încearcă gratuit {0} zile": "Try it free for {0} days","Optimizare, FPS Boost și senzori, pe un calculator. LIVESTREAM și înregistrarea OBS vin cu licența. O singură dată per cont.": "Tuning, FPS Boost and sensors, on one PC. LIVESTREAM and OBS recording come with a licence. Once per account.","Pornește perioada de probă": "Start free trial","Ai un cod?": "Have a code?","Coduri de invitație, cadou sau promoții. Se adaugă la licența ta.": "Invite, gift or promo codes. Added to your license.","Folosește": "Redeem","Perioada de probă a fost deja folosită.": "The free trial has already been used.","Perioada de probă de {0} zile a pornit. Descarcă aplicația și autentifică-te.": "Your {0}-day trial has started. Download the app and sign in.","Cod invalid sau deja folosit.": "Invalid or already used code.","Ai folosit deja acest cod.": "You've already used this code.","Cod activat: licență pe viață.": "Code redeemed: lifetime license.","Cod activat: {0} zile adăugate.": "Code redeemed: {0} days added.","Generează coduri": "Generate codes","Câte": "How many","Zile (0 = pe viață)": "Days (0 = lifetime)","Utilizări / cod": "Uses per code","ex: giveaway Discord": "e.g. Discord giveaway","Generează": "Generate","Coduri": "Codes","Niciun cod încă.": "No codes yet.","Coduri generate: {0}": "Codes generated: {0}","Cod șters.": "Code deleted.","Clasament": "Leaderboard","Clasament CONSTA Bench": "CONSTA Bench leaderboard","Scorurile reale ale utilizatorilor, măsurate cu scena noastră DirectX 11. Fiecare utilizator apare cu cel mai bun scor.": "Real user scores, measured with our DirectX 11 scene. Each user appears with their best score.","Normal": "Normal","Extrem": "Extreme","Plăci video": "Graphics cards","rezultate": "results","Încă nu există rezultate pentru această combinație.": "No results for this combination yet.","Top utilizatori": "Top users","Tema de Crăciun în aplicație": "Christmas theme in the app","Zăpadă, beculețe și culori de sărbători pentru toți utilizatorii. Se aplică în câteva minute, fără update.": "Snow, lights and holiday colours for every user. Applies within minutes, no update needed.","Oprește tema": "Turn theme off","Pornește tema": "Turn theme on","Tema de Crăciun e activă pentru toți.": "The Christmas theme is on for everyone.","Tema de Crăciun a fost oprită.": "The Christmas theme was turned off.","Cumpără": "Buy","Intri pe Discord-ul CONSTA și deschizi un ticket 🛒": "You'll join the CONSTA Discord and open a 🛒 ticket","Intră pe Discord-ul CONSTA": "Join the CONSTA Discord","Conectat ca {0}": "Connected as {0}","Neconectat": "Not connected","Deconectează": "Disconnect","Conectează Discord": "Connect Discord","Gradul de pe serverul de Discord (Supporter) se actualizează automat în câteva minute, în funcție de licența ta.": "Your Discord server role (Supporter) updates automatically within a few minutes, based on your license.","Conectează-ți contul de Discord ca să primești automat rolul Supporter pe serverul nostru cât timp ai licență activă.": "Connect your Discord account to automatically get the Supporter role on our server while your license is active.","Conectarea cu Discord nu e configurată încă.": "Discord sign-in isn't configured yet.","Conectarea a fost anulată.": "Connection was cancelled.","Discord a refuzat conectarea.": "Discord refused the connection.","Discord conectat: {0}. Gradul apare pe server în câteva minute.": "Discord connected: {0}. The role shows up on the server within a few minutes.","Discord deconectat.": "Discord disconnected.","Prețuri": "Pricing","Cel mai ales": "Most popular","Ofertă de lansare": "Launch offer","1 lună": "1 month","3 luni": "3 months","Ideal ca să încerci": "Great for trying it out","Doar 3,66 € pe lună": "Just €3.66 a month","Toate actualizările viitoare incluse": "All future updates included","/ lună": "/ month","/ 3 luni": "/ 3 months","o singură plată": "one-time payment","Preț special pentru primii 50 de clienți": "Special price for the first 50 customers","Toate funcțiile, fără limitări": "Every feature, no limits","2 calculatoare incluse": "2 PCs included","1 calculator inclus": "1 PC included","Actualizări automate": "Automatic updates","Suport pe Discord": "Support on Discord","Cumpără pe Discord": "Buy on Discord","Optimizarea completă, fără card. LIVESTREAM și înregistrarea vin cu licența. O singură dată per cont.": "Full tuning, no card. LIVESTREAM and recording come with a licence. Once per account.","Pornește din cont": "Start from your account","Creează cont gratuit": "Create a free account","Al doilea calculator: +50% din prețul pachetului. Prețurile includ toate funcțiile actuale și viitoare.": "Second PC: +50% of the plan price. Prices include all current and future features.","Toate pachetele includ": "Every plan includes","Pe acest site, cu email și parolă.": "On this website, with email and password.","Spune-mi pachetul ales și emailul contului. Stabilim plata.": "Tell me the plan you picked and your account email. We'll sort out payment.","Descarcă și joacă": "Download and play","Licența se activează pe cont, iar descărcarea apare imediat.": "The license is activated on your account and the download appears right away.","Contact": "Contact","Vânzări, suport și bug-uri: totul pe Discord": "Sales, support and bug reports: all on Discord","Răspund de obicei în aceeași zi. Pentru bug-uri, trimite o captură de ecran și versiunea aplicației.": "I usually reply the same day. For bugs, send a screenshot and your app version.","Un singur pachet. Toate funcțiile.": "One plan. Every feature.","Fără versiuni tăiate și fără costuri ascunse. Alegi doar pentru cât timp.": "No cut-down versions and no hidden costs. You only choose for how long.","FPS Boost și Game Mode automat, cu profil pentru fiecare joc": "FPS Boost and automatic Game Mode, with a profile for every game","FiveM / GTA V: presetări grafice, cache, ping la server": "FiveM / GTA V: graphics presets, cache, server ping","Benchmark FPS înainte/după și scena CONSTA Bench": "Before/after FPS benchmark and the CONSTA Bench scene","Raport după fiecare sesiune și overlay în joc": "Post-session report and in-game overlay","Optimizare Windows, debloat și confidențialitate": "Windows tuning, debloat and privacy","Asistent BIOS: XMP/EXPO, Resizable BAR, microcod": "BIOS assistant: XMP/EXPO, Resizable BAR, microcode","Senzori live, monitor de stabilitate și alerte": "Live sensors, stability monitor and alerts","Actualizări automate și suport pe Discord": "Automatic updates and Discord support"};

const ALS = new AsyncLocalStorage<string>();
const PATHS = new AsyncLocalStorage<string>();
const curPath = () => PATHS.getStore() || "/";
const lang = () => ALS.getStore() || "ro";
const t = (ro: string) => (lang() === "en" ? EN[ro] ?? ro : ro);
const tf = (ro: string, ...a: any[]) => t(ro).replace(/\{(\d)\}/g, (_, i) => String(a[+i]));
function pickLang(r: Request, url: URL) {
  const q = url.searchParams.get("lang"); if (q === "ro" || q === "en") return q;
  const c = (r.headers.get("cookie") || "").match(/(?:^|;\s*)lang=(ro|en)/)?.[1]; if (c) return c;
  const al = (r.headers.get("accept-language") || "").toLowerCase();
  return al.startsWith("ro") || !al ? "ro" : al.includes("ro") && !al.startsWith("en") ? "ro" : "en";
}
const DAY = 86400000;

// ---------------- DB ----------------
const BIG = PG ? "BIGINT" : "INTEGER";
for (const q of [
  `CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, pass TEXT NOT NULL, name TEXT, role TEXT NOT NULL DEFAULT 'user', created ${BIG} NOT NULL, last_login ${BIG})`,
  `CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires ${BIG} NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS licenses(user_id TEXT PRIMARY KEY, lid TEXT NOT NULL, expires ${BIG} NOT NULL, max_devices INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0, note TEXT, created ${BIG} NOT NULL, updated ${BIG} NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS devices(id TEXT PRIMARY KEY, user_id TEXT NOT NULL, machine TEXT NOT NULL, name TEXT, refresh TEXT NOT NULL, version TEXT, first_seen ${BIG} NOT NULL, last_seen ${BIG} NOT NULL, UNIQUE(user_id, machine))`,
  `CREATE TABLE IF NOT EXISTS releases(id TEXT PRIMARY KEY, version TEXT NOT NULL, notes TEXT, file_key TEXT NOT NULL, size ${BIG} NOT NULL, sha256 TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0, created ${BIG} NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS backups(user_id TEXT PRIMARY KEY, data TEXT NOT NULL, size INTEGER NOT NULL, machine TEXT, updated ${BIG} NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS bench_scores(id TEXT PRIMARY KEY, user_id TEXT NOT NULL, gpu TEXT NOT NULL, cpu TEXT, quality TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, score INTEGER NOT NULL, avg_fps REAL NOT NULL, low1 REAL NOT NULL, version TEXT, created ${BIG} NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS trials(user_id TEXT PRIMARY KEY, at ${BIG} NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS codes(code TEXT PRIMARY KEY, days INTEGER NOT NULL, devices INTEGER NOT NULL, max_uses INTEGER NOT NULL, uses INTEGER NOT NULL DEFAULT 0, note TEXT, created ${BIG} NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS code_uses(code TEXT NOT NULL, user_id TEXT NOT NULL, at ${BIG} NOT NULL, UNIQUE(code, user_id))`,
  `CREATE TABLE IF NOT EXISTS discord_links(user_id TEXT PRIMARY KEY, discord_id TEXT UNIQUE NOT NULL, username TEXT, avatar TEXT, linked ${BIG} NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS app_settings(k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS posts(id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, title_en TEXT, excerpt TEXT, excerpt_en TEXT, body TEXT NOT NULL, body_en TEXT, category TEXT, cover_key TEXT, published INTEGER NOT NULL DEFAULT 0, featured INTEGER NOT NULL DEFAULT 0, created ${BIG} NOT NULL, updated ${BIG}, author TEXT)`,
  `CREATE TABLE IF NOT EXISTS consents(id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, lic_updated ${BIG}, at ${BIG} NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS post_images(key TEXT PRIMARY KEY, post_id TEXT NOT NULL, created ${BIG} NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY, at ${BIG} NOT NULL, actor TEXT, action TEXT NOT NULL, detail TEXT)`,
]) await db.unsafe(q);

const num = (v: any) => Number(v ?? 0);
const now = () => Date.now();
const rid = (n = 16) => Buffer.from(crypto.getRandomValues(new Uint8Array(n))).toString("hex");
const sha = (s: string) => new Bun.CryptoHasher("sha256").update(s).digest("hex");
const audit = (actor: string, action: string, detail = "") =>
  db`INSERT INTO audit ${db({ id: rid(8), at: now(), actor, action, detail: detail.slice(0, 500) })}`.catch(() => {});

// ---------------- Cloth Studio: acces dat de administrator, pe utilizator ----------------
/** Administratorii au mereu acces; ceilalți doar dacă le-a dat adminul (app_settings „cloth:<id>”). */
async function clothAllowed(u: { id: string; role: string }) {
  if (u.role === "admin") return true;
  const [x] = await db`SELECT v FROM app_settings WHERE k = ${"cloth:" + u.id}`;
  return !!x;
}
async function setCloth(actor: string, userId: string, on: boolean) {
  await db`DELETE FROM app_settings WHERE k = ${"cloth:" + userId}`;
  if (on) await db`INSERT INTO app_settings ${db({ k: "cloth:" + userId, v: String(now()) })}`;
  const [x] = await db`SELECT email FROM users WHERE id = ${userId}`;
  await audit(actor, on ? "cloth-grant" : "cloth-revoke", x?.email || userId);
}
async function clothUsers(): Promise<Set<string>> {
  const rows = await db`SELECT k FROM app_settings WHERE k LIKE 'cloth:%'`;
  return new Set(rows.map((r: any) => String(r.k).slice(6)));
}

// ---------------- CONSTA Shaders: acces dat de administrator, pe utilizator ----------------
/** Administratorii au mereu acces; ceilalți doar dacă le-a dat adminul (app_settings „shaders:<id>”). */
async function shadersAllowed(u: { id: string; role: string }) {
  if (u.role === "admin") return true;
  const [x] = await db`SELECT v FROM app_settings WHERE k = ${"shaders:" + u.id}`;
  return !!x;
}
async function setShaders(actor: string, userId: string, on: boolean) {
  await db`DELETE FROM app_settings WHERE k = ${"shaders:" + userId}`;
  if (on) await db`INSERT INTO app_settings ${db({ k: "shaders:" + userId, v: String(now()) })}`;
  const [x] = await db`SELECT email FROM users WHERE id = ${userId}`;
  await audit(actor, on ? "shaders-grant" : "shaders-revoke", x?.email || userId);
}
async function shadersUsers(): Promise<Set<string>> {
  const rows = await db`SELECT k FROM app_settings WHERE k LIKE 'shaders:%'`;
  return new Set(rows.map((r: any) => String(r.k).slice(8)));
}

// ---------------- Cont administrator (fără email) ----------------
const ADMIN_USER = (E.ADMIN_USER || "").toLowerCase().trim();
// fondatorul: contul lui normal primește automat drepturi complete de administrator (site, aplicație, bot)
const OWNERS = (E.OWNER_EMAILS || "adiconstantinb@gmail.com").toLowerCase().split(",").map(s => s.trim()).filter(Boolean);
const isOwner = (email: string) => OWNERS.includes(String(email || "").toLowerCase());
if (ADMIN_USER && E.ADMIN_PASSWORD) {
  const [ex] = await db`SELECT id FROM users WHERE email = ${ADMIN_USER}`;
  if (!ex) await db`INSERT INTO users ${db({ id: "adm" + rid(5), email: ADMIN_USER, pass: await Bun.password.hash(E.ADMIN_PASSWORD), name: "Administrator", role: "admin", created: now(), last_login: 0 })}`;
  for (const u of await db`SELECT id, email FROM users WHERE role = 'admin' AND email <> ${ADMIN_USER}`) if (!isOwner(u.email)) await db`UPDATE users SET role = 'user' WHERE id = ${u.id}`;
}
for (const o of OWNERS) await db`UPDATE users SET role = 'admin' WHERE email = ${o}`;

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
const fmtDate = (ms: number) => new Date(ms).toLocaleDateString(lang() === "en" ? "en-GB" : "ro-RO", { day: "2-digit", month: "2-digit", year: "numeric" });
const licLabel = (u: User, l: Lic | null) => u.role === "admin" && !l ? t("Admin · nelimitat") : !l ? t("Fără licență") : l.expires === 0 ? t("Pe viață") : tf("Până la {0}", fmtDate(l.expires));
const STATE_RO: Record<string, string> = {
  none: "Contul nu are încă o licență activă. Intră pe site pentru detalii.",
  expired: "Licența ta a expirat. Contactează-ne pentru prelungire.",
  revoked: "Licența a fost suspendată. Contactează-ne pe Discord.",
};
const STATE_MSG = new Proxy(STATE_RO, { get: (o, k: string) => t(o[k]) });
async function grant(actor: string, uid: string, f: { lifetime: boolean; days: number; devices: number; note: string }) {
  const cur = await getLic(uid);
  const base = cur && cur.expires > now() ? cur.expires : now();
  const expires = f.lifetime ? 0 : base + Math.max(1, f.days) * DAY;
  const row = { lid: cur?.lid || rid(4).toUpperCase(), expires, max_devices: Math.max(1, f.devices || 2), revoked: 0, note: f.note || (actor !== "trial" && cur?.note === "trial" ? "" : cur?.note) || "", updated: now() };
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
const PUBLIC_URL = (E.PUBLIC_URL || (E.RAILWAY_PUBLIC_DOMAIN ? "https://" + E.RAILWAY_PUBLIC_DOMAIN : "https://web-production-be439002.up.railway.app")).replace(/\/$/, "");
const OG_IMAGE = await Bun.file(import.meta.dir + "/og.png").arrayBuffer().catch(() => null);
const LOGO_IMAGE = await Bun.file(import.meta.dir + "/logo.png").arrayBuffer().catch(() => null);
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
/** Verifică un token OIDC emis de GitHub Actions pentru repo-ul aplicației (ramura main). Fără secrete partajate. */
let jwks: { at: number; keys: any[] } | null = null;
async function githubOidcOk(tok: string, ref = "refs/heads/main"): Promise<boolean> {
  try {
    const [h64, p64, s64] = tok.split(".");
    if (!s64) return false;
    const dec = (x: string) => JSON.parse(Buffer.from(x, "base64url").toString());
    const head = dec(h64), pl = dec(p64);
    if (head.alg !== "RS256") return false;
    if (!jwks || Date.now() - jwks.at > 3600_000) jwks = { at: Date.now(), keys: (await (await fetch("https://token.actions.githubusercontent.com/.well-known/jwks")).json() as any).keys };
    const jwk = jwks.keys.find((k: any) => k.kid === head.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, Buffer.from(s64, "base64url"), new TextEncoder().encode(h64 + "." + p64));
    const repo = (E.CI_REPO || "adiconsta/CONSTA-Optimise").toLowerCase();
    return valid && pl.iss === "https://token.actions.githubusercontent.com" && pl.aud === "consta-optimise"
      && String(pl.repository).toLowerCase() === repo && pl.ref === ref && pl.exp * 1000 > Date.now();
  } catch { return false; }
}

/**
 * Pachetele mari ale aplicației (ex. scena 3D a benchmark-ului) sunt construite de GitHub Actions dintr-o ramură dedicată
 * (asset-*), nu din main: acceptăm tokenul OIDC al repo-ului și din ramurile acelea, doar pentru încărcarea pachetelor.
 */
async function githubOidcAssetOk(tok: string): Promise<boolean> {
  try {
    const pl = JSON.parse(Buffer.from(tok.split(".")[1] || "", "base64url").toString());
    if (!/^refs\/heads\/(main|asset-[a-z0-9-]+)$/.test(String(pl.ref))) return false;
    // aceeași verificare de semnătură ca la release, cu ramura acceptată
    return await githubOidcOk(tok, String(pl.ref));
  } catch { return false; }
}

/** Salvează o versiune (din consola admin sau din GitHub Actions). */
async function saveRelease(ver: string, notes: string, buf: ArrayBuffer, publish: boolean, actor: string, silent = false) {
  const key = `CONSTA-Optimise-Setup-${ver}.exe`;
  await store.put(key, buf);
  const [ex] = await db`SELECT id FROM releases WHERE version = ${ver}`;
  const row = { version: ver, notes, file_key: key, size: buf.byteLength, sha256: new Bun.CryptoHasher("sha256").update(buf).digest("hex"), published: publish ? 1 : 0, created: now() };
  if (ex) await db`UPDATE releases SET ${db(row)} WHERE id = ${ex.id}`; else await db`INSERT INTO releases ${db({ id: rid(6), ...row })}`;
  await audit(actor, "release", ver);
  if (publish && !silent) announceRelease(ver, notes).catch(() => {});
}

/** Anunță versiunea nouă pe canalul de Discord (webhook), dacă e configurat. */
async function announceRelease(ver: string, notes: string) {
  const hook = E.DISCORD_RELEASES_WEBHOOK;
  if (!hook) return;
  const lines = String(notes || "").split("\n").map(l => l.trim()).filter(Boolean).map(l => "• " + l.replace(/^[-•*]\s*/, "")).join("\n").slice(0, 3500);
  await fetch(hook, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({
      username: "CONSTA Optimise", avatar_url: PUBLIC_URL + "/og.png",
      embeds: [{ title: `Versiunea ${ver} e disponibilă`, url: PUBLIC_URL + "/changelog", color: 0x0a84ff,
        description: (lines || "Îmbunătățiri și remedieri.") + "\n\nAplicația se actualizează singură la următoarea pornire.",
        footer: { text: "CONSTA Optimise" }, timestamp: new Date().toISOString() }],
    }),
  });
}

/** Planurile vândute pe Discord → zile + calculatoare (0 zile = pe viață). */
const BOT_PLANS: Record<string, { days: number; devices: number; label: string }> = {
  m1: { days: 30, devices: 1, label: "1 lună" }, m3: { days: 90, devices: 1, label: "3 luni" }, life: { days: 0, devices: 2, label: "Pe viață" },
};

// ---------------- clasament CONSTA Bench ----------------
const TRIAL_DAYS = num(E.TRIAL_DAYS) || 3;
const DC_ID = E.DISCORD_CLIENT_ID || "1578948264089096292";
const DC_REDIRECT = () => PUBLIC_URL + "/account/discord/callback";
const normGpu = (g: string) => String(g || "").replace(/\(R\)|\(TM\)|NVIDIA|AMD|Intel\(R\)|GeForce|Radeon|Graphics|Laptop GPU/gi, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "?";
const maskName = (u: any) => { const n = String(u?.name || String(u?.email || "?").split("@")[0]); return n.length <= 2 ? n + "***" : n.slice(0, 2) + "***" + n.slice(-1); };
/** Cel mai bun scor al fiecărui utilizator, pentru o combinație calitate + rezoluție (+ opțional GPU). */
async function bestScores(quality: string, w: number, h: number, gpu?: string) {
  const rows = gpu
    ? await db`SELECT b.*, u.name, u.email FROM bench_scores b JOIN users u ON u.id = b.user_id WHERE b.quality = ${quality} AND b.width = ${w} AND b.height = ${h} AND b.gpu = ${gpu}`
    : await db`SELECT b.*, u.name, u.email FROM bench_scores b JOIN users u ON u.id = b.user_id WHERE b.quality = ${quality} AND b.width = ${w} AND b.height = ${h}`;
  const best = new Map<string, any>();
  for (const r of rows) { const k = r.user_id + "|" + r.gpu; if (!best.has(k) || num(r.score) > num(best.get(k).score)) best.set(k, r); }
  return [...best.values()].sort((a, b) => num(b.score) - num(a.score));
}
function gpuMedians(list: any[]) {
  const by = new Map<string, number[]>();
  for (const r of list) { if (!by.has(r.gpu)) by.set(r.gpu, []); by.get(r.gpu)!.push(num(r.score)); }
  return [...by.entries()].map(([gpu, v]) => { v.sort((a, b) => a - b); return { gpu, median: v[Math.floor(v.length / 2)], count: v.length }; }).sort((a, b) => b.median - a.median);
}

// ---------------- tema de sezon (activată de admin pentru toată lumea) ----------------
const THEMES = ["off", "christmas"];
async function getTheme(): Promise<string> { try { const [r] = await db`SELECT v FROM app_settings WHERE k = 'theme'`; return r?.v || "off"; } catch { return "off"; } }
async function setTheme(v: string, actor: string) {
  if (!THEMES.includes(v)) return;
  await db`DELETE FROM app_settings WHERE k = 'theme'`; await db`INSERT INTO app_settings ${db({ k: "theme", v })}`;
  await audit(actor, "theme", v);
}

async function refreshInvite() {
  try { const [r] = await db`SELECT v FROM bot_config WHERE k = 'invite'`; if (r?.v) SERVER_INVITE = String(r.v); } catch { /* tabela botului nu există încă */ }
}
setTimeout(refreshInvite, 2000); setInterval(refreshInvite, 300000);

async function latest() {
  const rows = await db`SELECT * FROM releases WHERE published = 1`;
  return rows.sort((a: any, b: any) => verCmp(b.version, a.version))[0] || null;
}

/**
 * Canalul de update doar pentru administratori (build-urile de test, ex. Cloth Studio de pe ramura cloth-studio).
 * Nu stă în tabela releases: nu apare pe site, la „Noutăți”, în /api/app/latest și nu se anunță pe Discord.
 */
async function adminRelease(): Promise<{ version: string; notes: string; file_key: string; size: number; sha256: string; created: number } | null> {
  try { const [r] = await db`SELECT v FROM app_settings WHERE k = 'admin_release'`; return r?.v ? JSON.parse(String(r.v)) : null; } catch { return null; }
}

// ---------------- HTML ----------------
const I: Record<string, string> = {
  video: '<rect x="2" y="6" width="14" height="12" rx="3"/><path d="m16 10 6-3v10l-6-3"/>',
  rec: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4" fill="currentColor"/>',
  book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 19.5V4.5M8 7h8M8 11h6"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  play: '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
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
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  pulse: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
  chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  bolt: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
  star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  gift: '<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8c-2-3.5-6-3.5-6-1s4 1 6 1zm0 0c2-3.5 6-3.5 6-1s-4 1-6 1z"/>',
  bug: '<rect x="7" y="8" width="10" height="12" rx="5"/><path d="M9 8a3 3 0 0 1 6 0M3 13h4M17 13h4M4 7l3 2M20 7l-3 2M4 19l3-2M20 19l-3-2"/>',
};
const ic = (n: string, s = 20) => `<svg class="i" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${I[n]}</svg>`;
const LOGO = `<svg viewBox="0 0 64 64" width="30" height="30"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity=".55"/></linearGradient></defs><rect x="3" y="3" width="58" height="58" rx="17" fill="#ffffff14" stroke="#ffffff38"/><path d="M43 21.5a15 15 0 1 0 0 21" fill="none" stroke="url(#lg)" stroke-width="6.5" stroke-linecap="round"/><path d="M34.5 16 26 33h6l-2.5 15L39 30h-6l1.5-14z" fill="#0a84ff"/></svg>`;
const CSS = `
.plans{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:18px;align-items:stretch}
.plan{padding:30px 26px 26px;display:flex;flex-direction:column;transition:transform .45s cubic-bezier(.2,.8,.2,1),border-color .3s}.plan:hover{transform:translateY(-5px)}
.plan h3{font-size:22px}.plan .hint{font-size:14px;margin-top:4px;min-height:22px}
.plan .price{display:flex;align-items:baseline;gap:4px 10px;margin:22px 0 4px;flex-wrap:wrap}.plan .price span{flex-basis:100%}.plan .price b{font-size:46px;font-weight:700;letter-spacing:-.045em}.plan .price span{color:var(--t3);font-size:14px}.plan .price s{color:var(--t3);font-size:20px}
.plan .launch{font-size:13px;color:#ffd60a;min-height:20px}
.plan ul{list-style:none;padding:0;margin:20px 0 26px;display:grid;gap:11px;flex:1}.plan li{display:flex;gap:10px;align-items:center;color:var(--t2);font-size:14.5px}.plan li svg{color:#30d158}
.plan.feat{border-color:rgba(10,132,255,.6);background:linear-gradient(160deg,rgba(10,132,255,.22),rgba(94,92,230,.1) 55%,rgba(255,255,255,.04));box-shadow:0 30px 80px -24px rgba(10,132,255,.55),inset 0 1px 0 rgba(255,255,255,.25)}
.badge{position:absolute;top:18px;right:18px;display:inline-flex;gap:6px;align-items:center;padding:5px 11px;border-radius:999px;font-size:12px;font-weight:600;background:var(--ac);color:#fff}.badge.alt{background:rgba(255,214,10,.16);color:#ffd60a;box-shadow:inset 0 0 0 1px rgba(255,214,10,.35)}
.trial{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:20px 24px}
.inc{display:grid;grid-template-columns:1fr 1fr;gap:14px 28px}.inc div{display:flex;gap:12px;align-items:flex-start;color:var(--t2)}.inc svg{color:#4da3ff;margin-top:2px}
.contact{margin-top:28px;padding:30px;display:flex;justify-content:space-between;align-items:center;gap:24px;flex-wrap:wrap;background:linear-gradient(140deg,rgba(88,101,242,.22),rgba(255,255,255,.04) 60%)}.contact .cbtns{flex:none}
@media(max-width:860px){.plans,.inc{grid-template-columns:1fr}}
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
.hv{position:relative;max-width:1040px;margin:64px auto 0;border-radius:28px;padding:8px;overflow:hidden;box-shadow:0 40px 120px rgba(0,0,0,.6),0 0 90px rgba(10,132,255,.22)}.hv video{display:block;width:100%;aspect-ratio:16/9;border-radius:22px;background:#05060a;object-fit:cover}.hvs{position:absolute;right:24px;bottom:24px;display:flex;align-items:center;gap:8px;padding:10px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.22);background:rgba(10,12,20,.6);backdrop-filter:blur(12px);color:#fff;font:600 14px/1 inherit;cursor:pointer}.hvs:hover{background:rgba(10,132,255,.5)}@media(max-width:700px){.hv{margin-top:40px;padding:5px;border-radius:18px}.hv video{border-radius:14px}.hvs{right:14px;bottom:14px;padding:8px 12px;font-size:13px}}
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
nav .links{display:flex;align-items:center;gap:2px;margin:0 auto 0 18px}nav .acts{display:flex;align-items:center;gap:4px}
.nl.on{color:var(--t);background:rgba(255,255,255,.1);box-shadow:inset 0 1px 0 rgba(255,255,255,.12)}.nl.dc{display:inline-flex;align-items:center;gap:7px}.nl.dc:hover{color:#8b95ff}.brand{margin-right:0}
.mnav{display:none;margin-left:auto}.mnav summary{list-style:none;cursor:pointer;width:42px;height:42px;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;background:rgba(255,255,255,.06)}.mnav summary::-webkit-details-marker{display:none}.mnav summary:after{display:none}
.mnav summary i{display:block;width:18px;height:2px;border-radius:2px;background:var(--t);transition:.25s}.mnav[open] summary i:nth-child(1){transform:translateY(6px) rotate(45deg)}.mnav[open] summary i:nth-child(2){opacity:0}.mnav[open] summary i:nth-child(3){transform:translateY(-6px) rotate(-45deg)}
.mpanel{position:absolute;right:16px;top:70px;width:240px;padding:10px;display:flex;flex-direction:column;border-radius:18px}.mpanel a{padding:11px 14px;border-radius:10px;color:var(--t2);font-weight:500}.mpanel a:hover,.mpanel a.on{background:rgba(255,255,255,.08);color:var(--t)}.mpanel hr{margin:8px 4px}
@media(max-width:980px){nav .links .nl{padding:8px 10px}nav .links .dc span{display:none}}
nav>.glass{overflow:visible}nav .mpanel{background:rgba(16,18,28,.97);backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:0 30px 70px -10px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,255,255,.12);height:auto;flex-direction:column;align-items:stretch;padding:10px;gap:0;border-radius:18px}
@media(max-width:860px){nav .links,nav .acts .nl,nav .acts .btn.p{display:none}.mnav{display:block}nav .acts{margin-left:auto;margin-right:8px}}
@media(max-width:420px){.brand span{display:none}}
@media(max-width:600px){.steps,.kpi,.main{grid-template-columns:1fr}}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin:22px 0}.chips a{padding:8px 15px;border-radius:999px;font-size:13.5px;font-weight:500;color:var(--t2);background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);transition:.2s}.chips a:hover{color:var(--t)}.chips a.on{background:#fff;color:#000}
.chip{display:inline-flex;align-items:center;gap:6px;padding:4px 11px;border-radius:999px;font-size:12px;font-weight:600;background:rgba(255,255,255,.1);color:var(--t)}
.cov{position:relative;aspect-ratio:16/9;border-radius:16px;overflow:hidden;background:#111}.cov img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .6s cubic-bezier(.2,.8,.2,1)}
.cov.gen{background:linear-gradient(135deg,var(--c1),var(--c2));display:grid;place-items:center}.cov.gen:after{content:"";position:absolute;inset:0;background:radial-gradient(circle at 30% 20%,rgba(255,255,255,.35),transparent 50%),repeating-linear-gradient(45deg,rgba(255,255,255,.04) 0 2px,transparent 2px 14px)}.cov.gen span{font-size:64px;filter:drop-shadow(0 10px 30px rgba(0,0,0,.35));position:relative;z-index:1}
.cov.thumb{width:84px;border-radius:10px}.cov.thumb span{font-size:24px}
.posts{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin:18px 0 60px}.post{display:flex;flex-direction:column;padding:10px;overflow:hidden}.post:hover .cov img{transform:scale(1.04)}
.post .pb{padding:14px 10px 10px;display:flex;flex-direction:column;gap:8px;flex:1}.post h3{font-size:18px;line-height:1.3}.post p{font-size:14px;flex:1}.meta{font-size:12.5px}
.hero-post{display:grid;grid-template-columns:1.25fr 1fr;gap:10px;padding:10px;margin-bottom:8px}.hero-post .pb{padding:22px 20px;display:flex;flex-direction:column;gap:12px;justify-content:center}.hero-post h2{font-size:30px;line-height:1.15;letter-spacing:-.03em}.hero-post .cov.big span{font-size:96px}
.art-wrap{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:36px;align-items:start;margin-top:40px}.art h1{font-size:42px;line-height:1.1;letter-spacing:-.04em;margin:16px 0 12px}.art .lead{font-size:18px;color:var(--t2)}.art .meta{margin:12px 0 22px}.art .back:hover{color:var(--t)}
.art-cov{margin-bottom:30px}.prose.locked{position:relative;max-height:260px;overflow:hidden;-webkit-mask-image:linear-gradient(#000 45%,transparent);mask-image:linear-gradient(#000 45%,transparent)}.lockbox{text-align:center;padding:34px 28px;margin:6px 0 50px}.lockbox .bi{margin:0 auto 14px}.lockbox p{max-width:520px;margin:8px auto 0}.lockc{display:inline-flex;align-items:center;gap:6px}.ovbanner{display:flex;align-items:center;gap:18px;padding:18px 22px;border-radius:20px;margin:18px 0 6px}.ovbanner b{display:block;font-size:16px}.ovbanner .t2{display:block;font-size:14px;margin-top:2px}.ovbanner>.t3{margin-left:auto;font-size:13px;white-space:nowrap}.tmk{font-size:12.5px;margin:34px 0 0;max-width:760px}.art-cov.gen span{font-size:110px}
.prose{font-size:16.5px;line-height:1.75;color:#d6d6dc}.prose h2{font-size:26px;letter-spacing:-.03em;margin:38px 0 12px;color:var(--t);scroll-margin-top:90px}.prose h3{font-size:20px;margin:28px 0 10px;color:var(--t)}.prose h4{margin:22px 0 8px;color:var(--t)}
.prose p{margin:0 0 16px}.prose ul,.prose ol{margin:0 0 18px 22px;display:grid;gap:8px}.prose li::marker{color:#4da3ff;font-weight:600}.prose b{color:var(--t)}.prose a{color:#4da3ff;text-decoration:underline;text-underline-offset:3px}
.prose img{width:100%;border-radius:14px;margin:8px 0 20px;border:1px solid rgba(255,255,255,.1);box-shadow:0 20px 50px -20px rgba(0,0,0,.7)}.prose pre{background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:16px;overflow:auto;margin:0 0 18px}.prose pre code{background:none;padding:0}
.prose .tbl{overflow-x:auto;margin:6px 0 22px;border:1px solid rgba(255,255,255,.1);border-radius:14px;background:rgba(255,255,255,.03)}.prose table{font-size:14.5px;line-height:1.5}.prose th{color:var(--t);font-weight:600;background:rgba(255,255,255,.05)}.prose th,.prose td{padding:12px 14px}.prose tr:last-child td{border-bottom:0}
.prose figure{margin:8px 0 26px}.prose figure img{margin:0}.prose figcaption{font-size:13.5px;color:var(--t3);text-align:center;margin-top:10px}
.tip{margin:6px 0 22px;padding:16px 18px 16px 50px;border-radius:14px;background:linear-gradient(135deg,rgba(10,132,255,.16),rgba(94,92,230,.08));border:1px solid rgba(10,132,255,.35);position:relative;color:var(--t)}.tip:before{content:"💡";position:absolute;left:17px;top:14px;font-size:18px}
.gcta{margin:44px 0 60px;padding:26px 28px;display:flex;justify-content:space-between;align-items:center;gap:20px;flex-wrap:wrap;background:linear-gradient(140deg,rgba(10,132,255,.22),rgba(255,255,255,.04) 60%)}
.art-side{position:sticky;top:96px;display:grid;gap:14px}.toc{display:flex;flex-direction:column;gap:2px;padding:20px}.toc span{font-size:12px;text-transform:uppercase;letter-spacing:.06em;margin-bottom:8px}.toc a{padding:7px 10px;border-radius:9px;font-size:14px;color:var(--t2)}.toc a:hover{background:rgba(255,255,255,.07);color:var(--t)}
select{width:100%;height:46px;border-radius:12px;background:rgba(255,255,255,.06);color:var(--t);border:1px solid rgba(255,255,255,.12);padding:0 12px;font:inherit}select option{background:#111}
@media(max-width:960px){.posts{grid-template-columns:1fr 1fr}.hero-post,.art-wrap{grid-template-columns:1fr}.art-side{position:static}.art h1{font-size:32px}}
@media(max-width:640px){.posts{grid-template-columns:1fr}}`;
const JS = `const io=new IntersectionObserver(e=>e.forEach(x=>{if(x.isIntersecting){x.target.classList.add('in');io.unobserve(x.target)}}),{threshold:.1});document.querySelectorAll('.rv').forEach((el,i)=>{el.style.transitionDelay=(i%3)*90+'ms';io.observe(el)});
document.addEventListener('pointermove',e=>{document.querySelectorAll('.glass').forEach(g=>{const r=g.getBoundingClientRect();g.style.setProperty('--mx',(e.clientX-r.left)+'px');g.style.setProperty('--my',(e.clientY-r.top)+'px')})},{passive:true});
document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>{navigator.clipboard.writeText(b.dataset.copy);const t=b.textContent;b.textContent='Copiat';setTimeout(()=>b.textContent=t,1500)});
document.querySelectorAll('[data-live]').forEach(g=>{const b=+g.dataset.live;setInterval(()=>{const v=b+Math.round(Math.random()*6-3);g.style.setProperty('--v',v);const s=g.parentNode.querySelector('span');if(s)s.textContent=v+'°'},1800)});
document.querySelectorAll('form[data-confirm]').forEach(f=>f.onsubmit=()=>confirm(f.dataset.confirm));`;

const DC_ICON = `<svg class="i" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M19.3 5.3A17 17 0 0 0 15 4l-.5 1a15.7 15.7 0 0 0-5 0L9 4a17 17 0 0 0-4.3 1.3C2 9.3 1.3 13.2 1.6 17a17 17 0 0 0 5.2 2.6l1.1-1.8a11 11 0 0 1-1.7-.8l.4-.3a12.2 12.2 0 0 0 10.8 0l.4.3c-.5.3-1.1.6-1.7.8l1.1 1.8a17 17 0 0 0 5.2-2.6c.4-4.4-.7-8.3-3.1-11.7ZM8.7 14.7c-1 0-1.9-.9-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1Zm6.6 0c-1 0-1.9-.9-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1Z"/></svg>`;
type Meta = { desc?: string; image?: string; type?: string };
function page(title: string, body: string, ctx?: { u: User; token: string } | null, meta: Meta = {}) {
  const u = ctx?.u, here = curPath();
  const on = (href: string) => (href === "/" ? here === "/" : here === href || here.startsWith(href + "/")) ? " on" : "";
  // linkuri publice, aceleași pentru toată lumea
  const links: [string, string][] = [["/ghiduri", "Ghiduri"], ["/clasament", "Clasament"], ["/preturi", "Prețuri"], ["/changelog", "Noutăți"], ["/about", "Despre noi"]];
  const pub = links.map(([h, n]) => `<a class="nl${on(h)}" href="${h}">${t(n)}</a>`).join("") + (inviteUrl() ? `<a class="nl dc" href="${esc(inviteUrl())}" target="_blank" rel="noopener" title="Discord">${DC_ICON}<span>Discord</span></a>` : "");
  const auth = u
    ? `${u.role === "admin" ? `<a class="nl${on("/admin")}" href="/admin">${t("Administrare")}</a>` : ""}${u.role !== "admin" || isOwner(u.email) ? `<a class="nl${on("/account")}" href="/account">${t("Contul meu")}</a>` : ""}<form method="post" action="/logout"><input type="hidden" name="csrf" value="${csrfOf(ctx!.token)}"><button class="btn g s">${t("Ieșire")}</button></form>`
    : `<a class="nl${on("/login")}" href="/login">${t("Autentificare")}</a><a class="btn p s" href="/register">${t("Creează cont")}</a>`;
  const langLink = `<a class="nl lg" href="?lang=${lang() === "en" ? "ro" : "en"}" title="Limba / Language">${lang() === "en" ? "RO" : "EN"}</a>`;
  const nav = `<div class="links">${pub}</div><div class="acts">${auth}${langLink}</div>
<details class="mnav"><summary aria-label="Meniu"><i></i><i></i><i></i></summary><div class="glass mpanel">${links.map(([h, n]) => `<a class="${on(h).trim()}" href="${h}">${t(n)}</a>`).join("")}${inviteUrl() ? `<a href="${esc(inviteUrl())}" target="_blank" rel="noopener">Discord</a>` : ""}<hr>${u ? `${u.role === "admin" ? `<a href="/admin">${t("Administrare")}</a>` : ""}<a href="/account">${t("Contul meu")}</a>` : `<a href="/login">${t("Autentificare")}</a><a href="/register">${t("Creează cont")}</a>`}<a href="?lang=${lang() === "en" ? "ro" : "en"}">${lang() === "en" ? "Română" : "English"}</a></div></details>`;
  const desc = meta.desc || t("Monitorizare hardware, optimizare Windows și FPS Boost într-o singură aplicație. Clară, rapidă și sigură.");
  const img = meta.image || `${PUBLIC_URL}/og.png`;
  return new Response(`<!doctype html><html lang="${lang()}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(t(title))} — CONSTA Optimise</title>
<meta name="description" content="${esc(meta.desc || t("CONSTA Optimise: monitorizare hardware, optimizare Windows și FPS Boost pentru PC-uri de gaming."))}">
<meta property="og:type" content="${meta.type || "website"}"><meta property="og:site_name" content="CONSTA Optimise"><meta property="og:title" content="${esc(t(title))} — CONSTA Optimise">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(img)}">${meta.image ? "" : `<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`}
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${esc(img)}"><meta name="theme-color" content="#05060a"><link rel="icon" href="data:image/svg+xml,${encodeURIComponent(LOGO)}">
<style>${CSS}</style></head><body><div class="bg"><i></i><i></i><i></i></div>
<nav><div class="glass"><a class="brand" href="/">${LOGO}CONSTA <span>Optimise</span></a>${nav}</div></nav>${body}
<footer><div class="wrap row"><span>© ${new Date().getFullYear()} CONSTA Optimise</span><span class="row"><a href="/about">${t("Despre noi")}</a><span>·</span><a href="/ghiduri">${t("Ghiduri")}</a><span>·</span><a href="/preturi">${t("Prețuri")}</a><span>·</span><a href="/terms">${t("Termeni și condiții")}</a><span>·</span><a href="/privacy">${t("Confidențialitate")}</a><span>·</span><a href="/cookies">${t("Cookie-uri")}</a><span>·</span><span>${t("Windows 10 și 11")}</span></span></div></footer><script>${JS}</script></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin" } });
}
const msgBox = (url: URL) => (url.searchParams.get("err") ? `<div class="msg err">${esc(url.searchParams.get("err"))}</div>` : "") + (url.searchParams.get("ok") ? `<div class="msg ok">${esc(url.searchParams.get("ok"))}</div>` : "");
const csrfField = (t: string) => `<input type="hidden" name="csrf" value="${csrfOf(t)}">`;
const discordBlock = () => inviteUrl()
  ? `<a class="btn a" href="${esc(inviteUrl())}" target="_blank" rel="noopener">${ic("chat", 18)}${SERVER_INVITE ? t("Intră pe Discord-ul CONSTA") : t("Scrie-mi pe Discord") + (DISCORD ? ` · ${esc(DISCORD)}` : "")}</a>`
  : DISCORD ? `<div class="row"><span class="btn g">${ic("chat", 18)}Discord: <b>${esc(DISCORD)}</b></span><button class="btn g s" data-copy="${esc(DISCORD)}">${t("Copiază")}</button></div>` : `<span class="t3">${t("Datele de contact vor fi disponibile în curând.")}</span>`;
const pillFor = (u: User, l: Lic | null) => { const st = licState(u, l); return st === "active" ? `<span class="pill ${u.role === "admin" ? "p-adm" : "p-ok"}">${esc(licLabel(u, l))}</span>` : st === "none" ? `<span class="pill p-no">${t("Fără licență")}</span>` : `<span class="pill p-bad">${st === "expired" ? t("Expirată") : t("Suspendată")}</span>`; };

function landing(ctx: any) {
  const B: [string, string, string, string][] = [
    ["w4", "gauge", "Tot hardware-ul tău, în timp real", "Temperaturi, frecvențe, consum și turații pentru procesor, placa video, memorie și SSD. Peste o sută de senzori, citiți o dată pe secundă, cu istoric și praguri de avertizare."],
    ["", "bolt", "FPS Boost", "Plan de energie Ultimate, Game Mode, prioritate pentru jocuri și eliberarea memoriei. Activezi tot cu un click."],
    ["", "video", "Livestream automat în OBS", "Kick sau YouTube: scenele, 6 teme animate, camera, microfonul și scurtăturile de taste se construiesc singure în OBS. Le vezi pe site înainte."],
    ["", "rec", "Înregistrare inteligentă", "FiveM direct pe YouTube ca video nelistat, fără să-ți umpli discul. Calitatea se alege singură după placa video și internet."],
    ["", "book", "Ghiduri, tips & tricks", "Pași clari, cu imagini: OBS, primul live pe Kick, FPS mai mare în FiveM. Gratuit pentru cei cu cont."],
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
  return page("Optimizare PC pentru gaming", `<div class="wrap"><div class="hero"><span class="eyebrow rv">${t("Pentru Windows 10 și 11")}</span>
<h1 class="rv"><span class="sh">${t("PC-ul tău,")}</span><br><span class="sh">${t("la potențial maxim.")}</span></h1><p class="lead rv">${t("Monitorizare hardware, optimizare Windows și FPS Boost într-o singură aplicație. Clară, rapidă și sigură.")}</p>
<div class="cta rv"><a class="btn p" href="${ctx ? "/account" : "/register"}">${ctx ? t("Contul meu") : t("Creează cont")}</a><a class="btn g" href="#functii">${t("Descoperă funcțiile")} ${ic("arrow", 16)}</a></div>
<div class="glass hv rv"><video id="hv" autoplay muted loop playsinline preload="metadata" poster="/media/promo-poster.jpg" aria-label="${t("Prezentarea aplicației CONSTA Optimise")}"><source src="/media/promo.mp4" type="video/mp4"></video>
<button class="hvs" id="hvs" type="button" aria-pressed="false"><span id="hvi">${ic("play", 16)}</span><span id="hvt">${t("Pornește sunetul")}</span></button></div>
<script>(()=>{const v=document.getElementById("hv"),b=document.getElementById("hvs"),tx=document.getElementById("hvt");if(!v)return;
if(matchMedia("(prefers-reduced-motion: reduce)").matches){v.removeAttribute("autoplay");v.pause()}
const on=${JSON.stringify(t("Oprește sunetul"))},off=${JSON.stringify(t("Pornește sunetul"))};
b.onclick=()=>{const m=!v.muted;if(!m){v.currentTime=v.currentTime<1?0:v.currentTime}v.muted=m;v.play().catch(()=>{});tx.textContent=m?off:on;b.setAttribute("aria-pressed",String(!m))};
new IntersectionObserver(e=>{for(const x of e){if(x.isIntersecting){if(!matchMedia("(prefers-reduced-motion: reduce)").matches)v.play().catch(()=>{})}else v.pause()}},{threshold:.25}).observe(v)})()</script></div>
<section id="functii"><div class="wrap"><div class="center rv"><span class="eyebrow">${t("Funcții")}</span><h2 class="sh">${t("Tot ce ai nevoie. Nimic în plus.")}</h2><p>${t("Fiecare setare vine cu o explicație: ce face, de ce contează și cât de sigură este.")}</p></div>
<div class="bento">${B.map(([w, i, tt, d]) => `<div class="glass pad lift rv ${w}"><div class="bi">${ic(i, 22)}</div><h3>${t(tt)}</h3><p>${t(d)}</p></div>`).join("")}</div></div></section>
<section id="cum"><div class="wrap"><div class="center rv"><span class="eyebrow">${t("Cum funcționează")}</span><h2 class="sh">${t("Trei pași până la primul boost.")}</h2></div><div class="steps">
<div class="glass pad rv"><span class="num">01</span><h3>${t("Creează-ți contul")}</h3><p class="t2" style="margin-top:8px">${t("Email și parolă. Durează câteva secunde.")}</p></div><div class="glass pad rv"><span class="num">02</span><h3>${t("Activează licența")}</h3><p class="t2" style="margin-top:8px">${t("Îmi scrii pe Discord cu emailul contului și stabilim detaliile.")}</p></div>
<div class="glass pad rv"><span class="num">03</span><h3>${t("Descarcă și optimizează")}</h3><p class="t2" style="margin-top:8px">${t("Descarci aplicația din cont și te autentifici cu aceleași date.")}</p></div></div><div class="center rv" style="margin:44px auto 0">${discordBlock()}</div></div></section>
<section id="preturi" style="padding-top:40px"><div class="wrap"><div class="center rv"><span class="eyebrow">${t("Prețuri")}</span><h2 class="sh">${t("Un singur pachet. Toate funcțiile.")}</h2><p>${t("Fără versiuni tăiate și fără costuri ascunse. Alegi doar pentru cât timp.")}</p></div>${pricingBlock(ctx)}</div></section>
<section id="faq" style="padding-top:40px"><div class="wrap" style="max-width:800px"><div class="center rv"><h2 class="sh">${t("Întrebări frecvente")}</h2></div>${faq.map(([q, a]) => `<details class="rv"><summary>${t(q)}</summary><p>${t(a)}</p></details>`).join("")}</div></section>`, ctx);
}

const safeNext = (v: any) => /^\/ghiduri\/[a-z0-9-]{1,80}$/.test(String(v || "")) || /^\/overlay-uri(\?[a-z0-9=&_.%-]{0,200})?$/i.test(String(v || "")) ? String(v) : "";

function authPage(kind: "login" | "register" | "admin", url: URL) {
  const next = safeNext(url.searchParams.get("next")), nq = next ? `?next=${encodeURIComponent(next)}` : "";
  const reg = kind === "register", adm = kind === "admin";
  const title = adm ? t("Consolă de administrare") : reg ? t("Creează cont") : t("Autentificare");
  return page(title, `<div class="wrap"><div class="auth glass pad rv in" style="padding:36px">${adm ? `<div class="bi" style="margin-bottom:22px">${ic("shield", 22)}</div>` : ""}<h2>${adm ? t("Administrare") : reg ? t("Creează cont") : t("Bine ai revenit")}</h2><p class="t2" style="margin-top:6px">${adm ? t("Acces restricționat.") : reg ? t("Cu acest cont te autentifici și în aplicație.") : t("Intră în contul tău CONSTA Optimise.")}</p>${msgBox(url)}
<form method="post">${next ? `<input type="hidden" name="next" value="${esc(next)}">` : ""}${reg ? `<label>${t("Nume")}</label><input name="name" maxlength="40" placeholder="${t("Cum să-ți spunem")}">` : ""}<label>${adm ? t("Utilizator") : t("Email")}</label><input name="email" ${adm ? 'autocomplete="username"' : 'type="email" autocomplete="email"'} required>
<label>${t("Parolă")}</label><input name="password" type="password" required minlength="${reg ? 8 : 1}" autocomplete="${reg ? "new-password" : "current-password"}">${reg ? `<label>${t("Confirmă parola")}</label><input name="password2" type="password" required minlength="8" autocomplete="new-password"><label style="display:flex;gap:10px;align-items:flex-start;margin-top:20px;font-size:13.5px"><input type="checkbox" name="terms" required style="width:18px;height:18px;margin-top:2px;flex:none"><span>${t("Am citit și accept")} <a class="blue" href="/terms" target="_blank">${t("Termenii și condițiile")}</a> ${t("și")} <a class="blue" href="/privacy" target="_blank">${t("Politica de confidențialitate")}</a></span></label>` : ""}
<button class="btn p w" style="margin-top:26px">${reg ? t("Creează cont") : t("Continuă")}</button></form>${adm ? "" : `<p class="t3" style="margin-top:22px;text-align:center;font-size:14px">${reg ? `${t("Ai deja cont?")} <a class="blue" href="/login${nq}">${t("Autentifică-te")}</a>` : `${t("Nu ai cont?")} <a class="blue" href="/register${nq}">${t("Creează unul")}</a><br>${t("Ai uitat parola? Scrie-mi pe Discord.")}`}</p>`}</div></div>`);
}

/** Confirmarea cerută de lege înainte de livrarea imediată (Consumer Contracts Regulations 2013, reg. 37),
 *  dată din nou după fiecare schimbare a licenței (cumpărare, prelungire, cod). Adminul fără licență nu are nevoie. */
async function needsConsent(u: User) {
  const l = await getLic(u.id);
  if (!l) return false;
  const [c] = await db`SELECT at FROM consents WHERE user_id = ${u.id} AND kind = 'immediate-supply' AND lic_updated >= ${num(l.updated)} ORDER BY at DESC LIMIT 1`;
  return !c;
}
async function lastConsent(u: User) {
  const [c] = await db`SELECT at FROM consents WHERE user_id = ${u.id} AND kind = 'immediate-supply' ORDER BY at DESC LIMIT 1`;
  return c ? num(c.at) : 0;
}

async function accountPage(ctx: { u: User; token: string }, url: URL) {
  const { u, token } = ctx;
  const l = await getLic(u.id), st = licState(u, l);
  const devs = await db`SELECT * FROM devices WHERE user_id = ${u.id} ORDER BY last_seen DESC`;
  const rel = await latest();
  const [tr] = await db`SELECT user_id FROM trials WHERE user_id = ${u.id}`;
  const trialUsed = !!tr || !!l;
  const needC = st === "active" && await needsConsent(u), lastC = await lastConsent(u);
  const consentBox = needC ? `<div id="consent" class="glass pad" style="margin-top:4px;border-color:rgba(10,132,255,.5)"><form method="post" action="/account/consent">${csrfField(token)}
<label style="display:flex;gap:12px;align-items:flex-start;margin:0;font-size:14px;line-height:1.5;color:var(--t)"><input type="checkbox" name="agree" required style="width:20px;height:20px;flex:none;margin-top:2px"> <span>${t("Vreau ca furnizarea aplicației să înceapă imediat și înțeleg că, odată începută, îmi pierd dreptul de retragere de 14 zile.")} <a class="blue" href="/terms#${lang() === "en" ? "6-immediate-supply-and-your-right-to-cancel" : "6-livrare-imediata-si-dreptul-de-retragere"}" target="_blank">${t("Detalii")}</a></span></label>
<button class="btn p" style="margin-top:16px">${ic("down", 18)}${t("Confirm și descarc")}</button></form></div>`
    : lastC ? `<p class="t3" style="margin-top:10px;font-size:12.5px">${tf("Ai confirmat livrarea imediată și renunțarea la dreptul de retragere pe {0}.", esc(new Date(lastC).toLocaleString(lang() === "en" ? "en-GB" : "ro-RO")))}</p>` : "";
  const main = st === "active"
    ? `<div class="glass pad rv in"><div class="row" style="justify-content:space-between"><span class="t2">${t("Licența ta")}</span>${pillFor(u, l)}</div><div class="big sh">${esc(licLabel(u, l))}</div>
<p class="t3">${t("ID")} <code>${esc(l?.lid || "ADMIN")}</code> · ${devs.length} din ${u.role === "admin" && !l ? "∞" : l!.max_devices} calculatoare</p><hr>
${rel ? `${needC ? consentBox : `<a class="btn p" href="/download">${ic("down", 18)}${tf("Descarcă versiunea {0}", esc(rel.version))}</a>${consentBox}`}<p class="t3" style="margin-top:12px;font-size:13px">${(num(rel.size) / 1048576).toFixed(1)} MB · ${t("După instalare te autentifici cu emailul și parola contului.")}</p>` : `<p class="t2">${t("Prima versiune va fi disponibilă în curând.")}</p>`}</div>`
    : `<div class="glass pad rv in"><div class="row" style="justify-content:space-between"><span class="t2">${t("Licența ta")}</span>${pillFor(u, l)}</div>${st !== "none" ? `<div class="msg err">${STATE_MSG[st]}</div>` : `<div class="big sh" style="font-size:30px">${t("Activează-ți accesul")}</div>`}
<p class="t2" style="margin:6px 0 20px">${t("Scrie-mi pe Discord și trimite emailul contului. După confirmarea plății, descărcarea apare automat aici.")}</p>${discordBlock()}
${trialUsed ? "" : `<hr><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:12px"><div><b>${tf("Încearcă gratuit {0} zile", TRIAL_DAYS)}</b><br><span class="t3" style="font-size:13px">${t("Optimizare, FPS Boost și senzori, pe un calculator. LIVESTREAM și înregistrarea OBS vin cu licența. O singură dată per cont.")}</span></div><form method="post" action="/account/trial">${csrfField(token)}<button class="btn a">${t("Pornește perioada de probă")}</button></form></div>`}<hr><span class="t3" style="font-size:13px">${t("Emailul contului")}</span><div class="row" style="margin-top:8px"><code>${esc(u.email)}</code><button class="btn g s" data-copy="${esc(u.email)}">${t("Copiază")}</button></div></div>`;
  const [dl] = await db`SELECT * FROM discord_links WHERE user_id = ${u.id}`;
  const dcBox = `<div id="discord" class="glass pad rv" style="max-width:520px"><div class="row" style="justify-content:space-between;gap:12px;flex-wrap:wrap"><div class="row" style="gap:12px">${dl?.avatar ? `<img src="https://cdn.discordapp.com/avatars/${esc(dl.discord_id)}/${esc(dl.avatar)}.png?size=64" width="40" height="40" style="border-radius:50%">` : `<div class="bi" style="margin:0;background:rgba(88,101,242,.25)">${ic("chat", 20)}</div>`}<div><h3>Discord</h3><span class="t3" style="font-size:13px">${dl ? tf("Conectat ca {0}", esc(dl.username)) : t("Neconectat")}</span></div></div>
${dl ? `<form method="post" action="/account/discord/unlink">${csrfField(token)}<button class="btn g s">${t("Deconectează")}</button></form>` : `<a class="btn a s" href="/account/discord">${t("Conectează Discord")}</a>`}</div>
<p class="t3" style="font-size:13px;margin-top:12px">${t(dl ? "Gradul de pe serverul de Discord (Supporter) se actualizează automat în câteva minute, în funcție de licența ta." : "Conectează-ți contul de Discord ca să primești automat rolul Supporter pe serverul nostru cât timp ai licență activă.")}</p></div>`;
  const codeBox = `<div class="glass pad rv" style="max-width:520px"><h3>${t("Ai un cod?")}</h3><p class="t3" style="font-size:13px;margin:4px 0 12px">${t("Coduri de invitație, cadou sau promoții. Se adaugă la licența ta.")}</p><form method="post" action="/account/redeem" class="row">${csrfField(token)}<input name="code" required placeholder="CONSTA-XXXX-XXXX" style="text-transform:uppercase"><button class="btn g">${t("Folosește")}</button></form></div>`;
  const devRows = devs.map((d: any) => `<tr><td><div class="row">${ic("pc", 18)}<b>${esc(d.name || "PC")}</b></div><span class="t3" style="font-size:12px">v${esc(d.version || "?")} · ${fmtDate(num(d.last_seen))}</span></td><td style="text-align:right"><form method="post" action="/account/device/remove" data-confirm="${t("Scoți acest calculator? Va trebui să te autentifici din nou pe el.")}">${csrfField(token)}<input type="hidden" name="id" value="${esc(d.id)}"><button class="btn d s">${t("Scoate")}</button></form></td></tr>`).join("");
  return page("Contul meu", `<div class="wrap"><h2 class="sh" style="margin-top:60px">${tf("Salut, {0}.", esc(u.name || u.email.split("@")[0]))}</h2>${msgBox(url)}<div class="dash">${main}
<div class="glass pad rv in"><span class="t2">${t("Calculatoare conectate")}</span>${devs.length ? `<table style="margin-top:10px">${devRows}</table>` : `<p class="t3" style="margin-top:14px">${t("Niciun calculator conectat încă.")}</p>`}</div></div>
${dcBox}${codeBox}<div class="glass pad rv" style="max-width:520px"><h3>${t("Schimbă parola")}</h3><form method="post" action="/account/password">${csrfField(token)}<label>${t("Parola actuală")}</label><input name="old" type="password" required><label>${t("Parola nouă")}</label><input name="new" type="password" minlength="8" required><button class="btn g" style="margin-top:20px">${t("Salvează")}</button></form></div></div>`, ctx);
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
    const clothSet = await clothUsers(), shSet = await shadersUsers();
    body = `<form class="row" style="margin-bottom:16px"><input type="hidden" name="tab" value="users"><input name="q" value="${esc(q)}" placeholder="${t("Caută după email sau nume")}" style="max-width:360px"><button class="btn g">${t("Caută")}</button></form><div class="glass" style="padding:6px 18px"><table><tr><th>${t("Utilizator")}</th><th>${t("Licență")}</th><th>${t("Creat")}</th><th></th></tr>` +
      list.map((u: any) => {
        const l: any = lmap.get(u.id) || null, ud = devAll.filter((d: any) => d.user_id === u.id);
        return `<tr><td><b>${esc(u.email)}</b>${clothSet.has(u.id) ? ` <span class="pill p-adm" style="font-size:11px">Cloth Studio</span>` : ""}${shSet.has(u.id) ? ` <span class="pill p-adm" style="font-size:11px">Shaders</span>` : ""}<br><span class="t3" style="font-size:13px">${esc(u.name || "")}</span></td><td>${pillFor(u, l)}${l ? `<br><span class="t3" style="font-size:12px">ID ${esc(l.lid)} · ${ud.length}/${l.max_devices} PC${l.note ? " · " + esc(l.note) : ""}</span>` : ""}</td><td class="t3">${fmtDate(num(u.created))}</td>
<td>${u.role === "admin" ? "" : `<details><summary>${t("Gestionează")}</summary>
<form method="post" action="/admin/grant">${csrfField(T)}<input type="hidden" name="uid" value="${esc(u.id)}"><div class="mini"><div><label>${t("Tip")}</label><select name="mode"><option value="lifetime">${t("Pe viață")}</option><option value="days">${t("Zile")}</option></select></div><div><label>${t("Zile")}</label><input name="days" type="number" value="30" min="1"></div><div><label>${t("PC-uri")}</label><input name="devices" type="number" value="${l?.max_devices || 2}" min="1"></div><div><label>${t("Notă")}</label><input name="note" value="${esc(l?.note || "")}" placeholder="${t("ex: plătit Revolut")}"></div><button class="btn a s">${l ? t("Actualizează") : t("Activează")}</button></div></form>
<div class="row" style="margin-top:12px">${l ? `<form method="post" action="/admin/revoke">${csrfField(T)}<input type="hidden" name="uid" value="${esc(u.id)}"><input type="hidden" name="revoked" value="${l.revoked ? 0 : 1}"><button class="btn ${l.revoked ? "g" : "d"} s">${l.revoked ? t("Reactivează") : t("Suspendă")}</button></form>` : ""}
<form method="post" action="/admin/resetpass" data-confirm="${tf("Generez o parolă nouă pentru {0}?", esc(u.email))}">${csrfField(T)}<input type="hidden" name="uid" value="${esc(u.id)}"><button class="btn g s">${t("Resetează parola")}</button></form></div>
<div class="row" style="margin-top:12px;align-items:center;gap:12px"><span class="t3" style="font-size:13px">${t("Cloth Studio")}: ${clothSet.has(u.id) ? `<span class="pill p-ok">${t("Are acces")}</span>` : `<span class="pill p-no">${t("Fără acces")}</span>`}</span><form method="post" action="/admin/cloth"${clothSet.has(u.id) ? ` data-confirm="${tf("Scoți accesul la Cloth Studio pentru {0}?", esc(u.email))}"` : ""}>${csrfField(T)}<input type="hidden" name="uid" value="${esc(u.id)}"><input type="hidden" name="on" value="${clothSet.has(u.id) ? 0 : 1}"><button class="btn ${clothSet.has(u.id) ? "d" : "a"} s">${clothSet.has(u.id) ? t("Scoate accesul") : t("Dă acces la Cloth Studio")}</button></form></div>
<div class="row" style="margin-top:12px;align-items:center;gap:12px"><span class="t3" style="font-size:13px">CONSTA Shaders: ${shSet.has(u.id) ? `<span class="pill p-ok">${t("Are acces")}</span>` : `<span class="pill p-no">${t("Fără acces")}</span>`}</span><form method="post" action="/admin/shaders"${shSet.has(u.id) ? ` data-confirm="${tf("Scoți accesul la CONSTA Shaders pentru {0}?", esc(u.email))}"` : ""}>${csrfField(T)}<input type="hidden" name="uid" value="${esc(u.id)}"><input type="hidden" name="on" value="${shSet.has(u.id) ? 0 : 1}"><button class="btn ${shSet.has(u.id) ? "d" : "a"} s">${shSet.has(u.id) ? t("Scoate accesul") : t("Dă acces la Shaders")}</button></form></div>
${ud.map((d: any) => `<div class="row" style="margin-top:10px"><span class="t3" style="font-size:13px">${esc(d.name)} · ${esc(d.machine)} · ${fmtDate(num(d.last_seen))}</span><form method="post" action="/admin/device/remove">${csrfField(T)}<input type="hidden" name="id" value="${esc(d.id)}"><button class="btn d s">${t("Scoate")}</button></form></div>`).join("")}</details>`}</td></tr>`;
      }).join("") + `</table></div>`;
  } else if (tab === "legal") {
    const info = await legalInfo();
    const fld = (k: string, label: string, ph: string) => `<label>${label}</label><input name="${k}" value="${esc(info[k] || "")}" placeholder="${esc(ph)}">`;
    body = `<div class="dash" style="margin-top:0"><div class="glass pad"><h3>${t("Date legale ale operatorului")}</h3><p class="t3" style="font-size:13px;margin:4px 0 8px">${t("Apar în Termeni, Confidențialitate și Despre noi. Legea cere numele și adresa vânzătorului și o adresă de email de contact.")}</p>
<form method="post" action="/admin/legal">${csrfField(T)}${fld("legal_name", t("Numele tău sau al firmei"), "Adi Consta")}${fld("legal_company", t("Număr de înregistrare (opțional)"), "Company No. 12345678")}${fld("legal_address", t("Adresa din Regatul Unit"), "London, United Kingdom")}${fld("legal_email", t("Email de contact"), "contact@...")}<label>${t("Data ultimei actualizări a textelor")}</label><input name="legal_updated" type="date" value="${esc(info.legal_updated || "2026-12-06")}"><button class="btn p" style="margin-top:18px">${t("Salvează")}</button></form></div>
<div class="glass pad"><h3>${t("Pagini")}</h3><p class="t3" style="font-size:13px;margin:6px 0 14px">${t("Textele sunt în fișierele server/legal/*.md (română și engleză).")}</p><div class="row"><a class="btn g s" href="/about" target="_blank">${t("Despre noi")}</a><a class="btn g s" href="/terms" target="_blank">${t("Termeni și condiții")}</a><a class="btn g s" href="/privacy" target="_blank">${t("Confidențialitate")}</a></div></div></div>`;
  } else if (tab === "posts") {
    body = await adminPostsTab(T, url);
  } else if (tab === "releases") {
    const th = await getTheme();
    body += `<div class="glass pad" style="margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap"><div><h3>🎄 ${t("Tema de Crăciun în aplicație")}</h3><p class="t3" style="font-size:13px;margin-top:4px">${t("Zăpadă, beculețe și culori de sărbători pentru toți utilizatorii. Se aplică în câteva minute, fără update.")}</p></div><form method="post" action="/admin/theme">${csrfField(T)}<input type="hidden" name="theme" value="${th === "christmas" ? "off" : "christmas"}"><button class="btn ${th === "christmas" ? "d" : "a"}">${th === "christmas" ? t("Oprește tema") : t("Pornește tema")}</button></form></div>`;
    const rels = (await db`SELECT * FROM releases`).sort((a: any, b: any) => verCmp(b.version, a.version));
    body += `<div class="dash" style="margin-top:0"><div class="glass pad"><h3>${t("Publică o versiune")}</h3><form method="post" action="/admin/release" enctype="multipart/form-data">${csrfField(T)}<label>${t("Versiune")}</label><input name="version" required pattern="\\d+\\.\\d+\\.\\d+" placeholder="2.1.0"><label>${t("Noutăți (câte una pe rând)")}</label><textarea name="notes" rows="6"></textarea><label>${t("Installer (.exe)")}</label><input name="file" type="file" accept=".exe" required style="padding-top:11px"><label style="display:flex;gap:10px;align-items:center"><input type="checkbox" name="publish" checked style="width:18px;height:18px"> ${t("Publică imediat")}</label><button class="btn p" style="margin-top:18px">${t("Încarcă")}</button></form></div>
<div class="glass pad"><h3>${t("Versiuni")}</h3><table style="margin-top:8px">${rels.map((r: any) => `<tr><td><b>${esc(r.version)}</b><br><span class="t3" style="font-size:12px">${fmtDate(num(r.created))} · ${(num(r.size) / 1048576).toFixed(1)} MB</span></td><td>${num(r.published) ? '<span class="pill p-ok">${t("Publicată")}</span>' : '<span class="pill p-no">${t("Ascunsă")}</span>'}</td><td><div class="row"><form method="post" action="/admin/release/toggle">${csrfField(T)}<input type="hidden" name="id" value="${r.id}"><button class="btn g s">${num(r.published) ? t("Ascunde") : t("Publică")}</button></form><form method="post" action="/admin/release/delete" data-confirm="${tf("Ștergi versiunea {0}?", esc(r.version))}">${csrfField(T)}<input type="hidden" name="id" value="${r.id}"><button class="btn d s">${t("Șterge")}</button></form></div></td></tr>`).join("") || `<tr><td class="t3">${t("Nicio versiune încă.")}</td></tr>`}</table></div></div>`;
  } else if (tab === "codes") {
    const list = await db`SELECT * FROM codes ORDER BY created DESC LIMIT 200`;
    body = `<div class="dash" style="margin-top:0"><div class="glass pad"><h3>${t("Generează coduri")}</h3><form method="post" action="/admin/codes">${csrfField(T)}<div class="mini"><div><label>${t("Câte")}</label><input name="count" type="number" value="1" min="1" max="50"></div><div><label>${t("Zile (0 = pe viață)")}</label><input name="days" type="number" value="30" min="0"></div><div><label>${t("PC-uri")}</label><input name="devices" type="number" value="2" min="1"></div><div><label>${t("Utilizări / cod")}</label><input name="uses" type="number" value="1" min="1"></div></div><label>${t("Notă")}</label><input name="note" placeholder="${t("ex: giveaway Discord")}"><button class="btn p" style="margin-top:16px">${t("Generează")}</button></form></div>
<div class="glass pad"><h3>${t("Coduri")}</h3><table style="margin-top:8px">${list.map((c: any) => `<tr><td><code>${esc(c.code)}</code><br><span class="t3" style="font-size:12px">${num(c.days) === 0 ? t("Pe viață") : num(c.days) + " " + t("Zile")} · ${num(c.devices)} PC · ${esc(c.note || "")}</span></td><td>${num(c.uses)}/${num(c.max_uses)}</td><td><form method="post" action="/admin/codes/delete">${csrfField(T)}<input type="hidden" name="code" value="${esc(c.code)}"><button class="btn d s">${t("Șterge")}</button></form></td></tr>`).join("") || `<tr><td class="t3">${t("Niciun cod încă.")}</td></tr>`}</table></div></div>`;
  } else if (tab === "account") {
    body = `<div class="glass pad" style="max-width:520px"><h3>${t("Parola de administrator")}</h3><form method="post" action="/account/password">${csrfField(T)}<label>${t("Parola actuală")}</label><input name="old" type="password" required><label>${t("Parola nouă")}</label><input name="new" type="password" minlength="10" required><button class="btn g" style="margin-top:20px">${t("Salvează")}</button></form></div>`;
  } else {
    const logs = await db`SELECT * FROM audit ORDER BY at DESC LIMIT 150`;
    body = `<div class="glass" style="padding:6px 18px"><table><tr><th>${t("Când")}</th><th>${t("Cine")}</th><th>${t("Acțiune")}</th><th>${t("Detalii")}</th></tr>${logs.map((a: any) => `<tr><td class="t3">${new Date(num(a.at)).toLocaleString("ro-RO")}</td><td>${esc(a.actor)}</td><td><code>${esc(a.action)}</code></td><td class="t3">${esc(a.detail)}</td></tr>`).join("")}</table></div>`;
  }
  return page("Administrare", `<div class="wrap"><h2 class="sh" style="margin-top:60px">${t("Administrare")}</h2>${msgBox(url)}
<div class="kpi"><div class="glass pad"><span class="t2">${t("Conturi")}</span><b>${num(users)}</b></div><div class="glass pad"><span class="t2">${t("Licențe active")}</span><b style="color:#30d158">${active}</b></div><div class="glass pad"><span class="t2">${t("Calculatoare")}</span><b>${num(devc)}</b></div><div class="glass pad"><span class="t2">${t("Versiune publică")}</span><b>${esc(rel?.version || "—")}</b></div></div>
<div class="seg">${[["users", "Utilizatori"], ["codes", "Coduri"], ["releases", "Versiuni"], ["posts", "Ghiduri"], ["legal", "Date legale"], ["audit", "Jurnal"], ["account", "Securitate"]].map(([k, n]) => `<a href="/admin?tab=${k}" class="${tab === k ? "on" : ""}">${t(n)}</a>`).join("")}</div>${body}</div>`, ctx);
}

// ---------------- prețuri ----------------
const LAUNCH = (E.LAUNCH_PRICE ?? "19,99 €").trim();       // „off” = fără ofertă de lansare
const PLANS = [
  { k: "m1", name: "1 lună", price: "4,99 €", per: "/ lună", hint: "Ideal ca să încerci", feat: false },
  { k: "m3", name: "3 luni", price: "10,99 €", per: "/ 3 luni", hint: "Doar 3,66 € pe lună", feat: true },
  { k: "life", name: "Pe viață", price: "29,99 €", per: "o singură plată", hint: "Toate actualizările viitoare incluse", feat: false },
];
const INCLUDED: [string, string][] = [
  ["bolt", "FPS Boost și Game Mode automat, cu profil pentru fiecare joc"],
  ["star", "FiveM / GTA V: presetări grafice, cache, ping la server"],
  ["chart", "Benchmark FPS înainte/după și scena CONSTA Bench"],
  ["pulse", "Raport după fiecare sesiune și overlay în joc"],
  ["wrench", "Optimizare Windows, debloat și confidențialitate"],
  ["chip", "Asistent BIOS: XMP/EXPO, Resizable BAR, microcod"],
  ["shield", "Senzori live, monitor de stabilitate și alerte"],
  ["video", "Livestream pe Kick și YouTube: scene, teme și overlay-uri animate, construite automat în OBS"],
  ["rec", "Înregistrare FiveM pe YouTube fără să-ți umpli discul, plus ghiduri și tips & tricks"],
  ["down", "Actualizări automate și suport pe Discord"],
];
function pricingBlock(ctx: any) {
  const buy = inviteUrl() || "#contact";
  const card = (pl: typeof PLANS[number]) => {
    const launch = pl.k === "life" && LAUNCH && LAUNCH.toLowerCase() !== "off";
    return `<div class="plan glass rv${pl.feat ? " feat" : ""}">${pl.feat ? `<span class="badge">${ic("star", 14)}${t("Cel mai ales")}</span>` : launch ? `<span class="badge alt">${ic("gift", 14)}${t("Ofertă de lansare")}</span>` : ""}
<h3>${t(pl.name)}</h3><p class="t3 hint">${t(pl.hint)}</p>
<div class="price">${launch ? `<s>${pl.price}</s><b>${esc(LAUNCH)}</b>` : `<b>${pl.price}</b>`}<span>${t(pl.per)}</span></div>
${launch ? `<p class="launch">${t("Preț special pentru primii 50 de clienți")}</p>` : `<p class="launch">&nbsp;</p>`}
<ul>${["Toate funcțiile, fără limitări", pl.k === "life" ? "2 calculatoare incluse" : "1 calculator inclus", "Actualizări automate", "Suport pe Discord"].map(x => `<li>${ic("check", 16)}${t(x)}</li>`).join("")}</ul>
<a class="btn ${pl.feat ? "a" : "g"} w" href="${esc(buy)}" target="_blank" rel="noopener">${t("Cumpără")} ${ic("arrow", 17)}</a><p class="t3" style="font-size:12px;text-align:center;margin-top:8px">${t("Intri pe Discord-ul CONSTA și deschizi un ticket 🛒")}</p></div>`;
  };
  return `<div class="trial glass rv"><div class="row" style="gap:14px"><div class="bi" style="margin:0">${ic("gift", 22)}</div><div><b>${tf("Încearcă gratuit {0} zile", TRIAL_DAYS)}</b><div class="t2" style="font-size:14px">${t("Optimizarea completă, fără card. LIVESTREAM și înregistrarea vin cu licența. O singură dată per cont.")}</div></div></div><a class="btn p" href="${ctx ? "/account" : "/register"}">${t(ctx ? "Pornește din cont" : "Creează cont gratuit")}</a></div>
<div class="plans">${PLANS.map(card).join("")}</div>
<p class="center t3" style="margin:18px auto 0;font-size:13px">${t("Al doilea calculator: +50% din prețul pachetului. Prețurile includ toate funcțiile actuale și viitoare.")}</p>
<div class="glass pad rv" style="margin-top:28px"><h3 style="margin-bottom:18px">${t("Toate pachetele includ")}</h3><div class="inc">${INCLUDED.map(([i, x]) => `<div>${ic(I[i] ? i : "check", 18)}<span>${t(x)}</span></div>`).join("")}</div></div>
<div class="steps" style="margin-top:28px"><div class="glass pad rv"><span class="num">01</span><h3>${t("Creează-ți contul")}</h3><p class="t2" style="margin-top:8px">${t("Pe acest site, cu email și parolă.")}</p></div><div class="glass pad rv"><span class="num">02</span><h3>${t("Scrie-mi pe Discord")}</h3><p class="t2" style="margin-top:8px">${t("Spune-mi pachetul ales și emailul contului. Stabilim plata.")}</p></div><div class="glass pad rv"><span class="num">03</span><h3>${t("Descarcă și joacă")}</h3><p class="t2" style="margin-top:8px">${t("Licența se activează pe cont, iar descărcarea apare imediat.")}</p></div></div>
<div id="contact" class="contact glass rv"><div><span class="eyebrow" style="margin-bottom:8px">${t("Contact")}</span><h3 style="font-size:24px">${t("Vânzări, suport și bug-uri: totul pe Discord")}</h3><p class="t2" style="margin-top:8px">${t("Răspund de obicei în aceeași zi. Pentru bug-uri, trimite o captură de ecran și versiunea aplicației.")}</p></div><div class="cbtns">${discordBlock()}</div></div>`;
}

async function pricingPage(ctx: any) {
  return page("Prețuri", `<div class="wrap"><section style="padding-top:70px"><div class="center rv"><span class="eyebrow">${t("Prețuri")}</span><h2 class="sh">${t("Un singur pachet. Toate funcțiile.")}</h2><p>${t("Fără versiuni tăiate și fără costuri ascunse. Alegi doar pentru cât timp.")}</p></div>${pricingBlock(ctx)}</section></div>`, ctx);
}

async function leaderboardPage(ctx: any, url: URL) {
  const quality = url.searchParams.get("q") === "extreme" ? "extreme" : "normal";
  const res = url.searchParams.get("r") || "2560x1440";
  const [w, h] = res.split("x").map(Number);
  const all = await bestScores(quality, w || 2560, h || 1440);
  const gpus = gpuMedians(all), max = Math.max(1, ...gpus.map(g => g.median));
  const opts = ["1920x1080", "2560x1440", "3440x1440", "3840x2160"];
  return page("Clasament", `<div class="wrap" style="max-width:900px"><h2 class="sh" style="margin:60px 0 8px">${t("Clasament CONSTA Bench")}</h2><p class="t2" style="margin-bottom:22px">${t("Scorurile reale ale utilizatorilor, măsurate cu scena noastră DirectX 11. Fiecare utilizator apare cu cel mai bun scor.")}</p>
<div class="seg">${["normal", "extreme"].map(q => `<a href="/clasament?q=${q}&r=${res}" class="${q === quality ? "on" : ""}">${t(q === "normal" ? "Normal" : "Extrem")}</a>`).join("")}</div>
<div class="seg" style="margin-top:8px">${opts.map(o => `<a href="/clasament?q=${quality}&r=${o}" class="${o === res ? "on" : ""}">${o.replace("x", "×")}</a>`).join("")}</div>
<div class="glass pad rv in" style="margin-top:16px"><h3>${t("Plăci video")}</h3>${gpus.length ? gpus.map(g => `<div style="margin:12px 0"><div class="row" style="justify-content:space-between"><b>${esc(g.gpu)}</b><span class="t3">${g.median.toLocaleString("ro-RO")} · ${g.count} ${t("rezultate")}</span></div><div style="height:8px;border-radius:8px;background:rgba(255,255,255,.08);margin-top:6px"><div style="height:8px;border-radius:8px;width:${Math.round(g.median * 100 / max)}%;background:linear-gradient(90deg,#0a84ff,#5e5ce6)"></div></div></div>`).join("") : `<p class="t3">${t("Încă nu există rezultate pentru această combinație.")}</p>`}</div>
<div class="glass pad rv in" style="margin-top:16px"><h3>${t("Top utilizatori")}</h3><table style="margin-top:8px">${all.slice(0, 25).map((r: any, i: number) => `<tr><td style="width:40px"><b>${i + 1}</b></td><td>${esc(maskName(r))}<br><span class="t3" style="font-size:12px">${esc(r.gpu)}</span></td><td style="text-align:right"><b>${num(r.score).toLocaleString("ro-RO")}</b><br><span class="t3" style="font-size:12px">${Math.round(num(r.avg_fps))} FPS</span></td></tr>`).join("") || `<tr><td class="t3">—</td></tr>`}</table></div></div>`, ctx);
}


// ---------------- Ghiduri (articole cu imagini) ----------------
const CATS: Record<string, { ro: string; en: string; icon: string; c1: string; c2: string }> = {
  obs: { ro: "OBS, înregistrare și live", en: "OBS, recording & live", icon: "🎥", c1: "#7b2ff7", c2: "#f107a3" },
  fivem: { ro: "FiveM / GTA V", en: "FiveM / GTA V", icon: "🚗", c1: "#ff7a18", c2: "#ffb800" },
  opt: { ro: "Optimizare", en: "Optimization", icon: "⚡", c1: "#0a84ff", c2: "#5e5ce6" },
  hw: { ro: "Hardware", en: "Hardware", icon: "🧩", c1: "#11998e", c2: "#38ef7d" },
  games: { ro: "Jocuri", en: "Games", icon: "🎮", c1: "#f7971e", c2: "#ff5e62" },
  app: { ro: "Aplicația", en: "The app", icon: "🖥️", c1: "#00b3ff", c2: "#0052d4" },
  news: { ro: "Noutăți", en: "News", icon: "📣", c1: "#ff416c", c2: "#ff4b2b" },
};
const catName = (k: string) => (CATS[k] ? (lang() === "en" ? CATS[k].en : CATS[k].ro) : k);
const pf = (p: any, k: string) => (lang() === "en" && p[k + "_en"] ? p[k + "_en"] : p[k]) || "";
const slugify = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || rid(4).toLowerCase();
const readMin = (s: string) => Math.max(1, Math.round(String(s || "").split(/\s+/).length / 200));
const IMG_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

/** Copertă: imaginea încărcată sau un gradient cu iconița categoriei. */
function cover(p: any, cls = "cov") {
  if (p.cover_key) return `<div class="${cls}"><img src="${String(p.cover_key).startsWith("guides/") ? "/" : "/img/"}${esc(p.cover_key)}" alt="" loading="lazy"></div>`;
  const c = CATS[p.category] || CATS.opt;
  return `<div class="${cls} gen" style="--c1:${c.c1};--c2:${c.c2}"><span>${c.icon}</span></div>`;
}

/** Markdown simplu și sigur: titluri, liste, bold/italic, linkuri, imagini, cod, citate (casete „Sfat”). */
function md(src: string) {
  const inline = (s: string) => esc(s)
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, a, u) => /^(\/img\/|\/guides\/|https:\/\/)/.test(u) ? `<img src="${u}" alt="${a}" loading="lazy">` : "")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, a, u) => /^(\/|https?:\/\/|#)/.test(u) ? `<a href="${u}"${u.startsWith("http") ? ' target="_blank" rel="noopener"' : ""}>${a}</a>` : a)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>");
  const out: string[] = []; const lines = String(src || "").replace(/\r/g, "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.startsWith("```")) { const buf: string[] = []; while (++i < lines.length && !lines[i].startsWith("```")) buf.push(esc(lines[i])); out.push(`<pre><code>${buf.join("\n")}</code></pre>`); continue; }
    let m;
    if ((m = l.match(/^(#{2,4})\s+(.+)/))) { const n = m[1].length; out.push(`<h${n} id="${slugify(m[2])}">${inline(m[2])}</h${n}>`); continue; }
    if (/^>\s?/.test(l)) { const buf: string[] = []; while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, "")); i--; out.push(`<div class="tip">${buf.map(inline).join("<br>")}</div>`); continue; }
    if (/^\s*[-*]\s+/.test(l)) { const buf: string[] = []; while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) buf.push(`<li>${inline(lines[i++].replace(/^\s*[-*]\s+/, ""))}</li>`); i--; out.push(`<ul>${buf.join("")}</ul>`); continue; }
    if (/^\s*\d+[.)]\s+/.test(l)) { const buf: string[] = []; while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) buf.push(`<li>${inline(lines[i++].replace(/^\s*\d+[.)]\s+/, ""))}</li>`); i--; out.push(`<ol>${buf.join("")}</ol>`); continue; }
    // tabel: rânduri care încep cu „|”, al doilea rând e linia de separare
    if (/^\s*\|/.test(l) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      const cells = (r: string) => r.trim().replace(/^\||\|$/g, "").split("|").map(c => inline(c.trim()));
      const head = cells(l); i++;
      const rows: string[][] = []; while (i + 1 < lines.length && /^\s*\|/.test(lines[i + 1])) rows.push(cells(lines[++i]));
      out.push(`<div class="tbl"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    if (/^---+$/.test(l.trim())) { out.push("<hr>"); continue; }
    // o imagine singură pe rând = figură, cu textul alternativ ca legendă
    if ((m = l.trim().match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/)) && /^(\/img\/|\/guides\/|https:\/\/)/.test(m[2])) { out.push(`<figure><img src="${esc(m[2])}" alt="${esc(m[1])}" loading="lazy">${m[1] ? `<figcaption>${esc(m[1])}</figcaption>` : ""}</figure>`); continue; }
    if (!l.trim()) continue;
    const buf = [l]; while (i + 1 < lines.length && lines[i + 1].trim() && !/^(#{2,4}\s|>|\s*[-*]\s|\s*\d+[.)]\s|```|---)/.test(lines[i + 1])) buf.push(lines[++i]);
    out.push(`<p>${buf.map(inline).join("<br>")}</p>`);
  }
  return out.join("\n");
}

const postCard = (p: any, locked = false) => `<a class="glass post lift rv" href="/ghiduri/${esc(p.slug)}">${cover(p)}<div class="pb"><span class="chip">${CATS[p.category]?.icon || ""} ${esc(catName(p.category))}</span><h3>${esc(pf(p, "title"))}</h3><p class="t2">${esc(pf(p, "excerpt"))}</p><span class="t3 meta">${fmtDate(num(p.created))} · ${tf("{0} min de citit", readMin(pf(p, "body")))}${locked ? ` · <span class="lockc">${ic("lock", 13)} ${t("cu cont gratuit")}</span>` : ""}</span></div></a>`;

async function guidesPage(ctx: any, url: URL) {
  const cat = url.searchParams.get("cat") || "";
  let posts = (await db`SELECT * FROM posts WHERE published = 1`).sort((a: any, b: any) => num(b.featured) - num(a.featured) || num(b.created) - num(a.created));
  const used = new Set(posts.map((p: any) => p.category));
  if (cat) posts = posts.filter((p: any) => p.category === cat);
  const ovBanner = `<a class="glass ovbanner lift" href="/overlay-uri"><span class="bi" style="margin:0">${ic("play", 20)}</span><span><b>${t("Previzualizare live a overlay-urilor")}</b><span class="t2">${t("Vezi cum arată fiecare temă și scenă în OBS, cu animații, cu numele canalului tău.")}</span></span><span class="t3">${ctx ? "→" : t("cu cont gratuit")}</span></a>`;
  const chips = `<div class="chips"><a href="/ghiduri" class="${!cat ? "on" : ""}">${t("Toate")}</a>${Object.keys(CATS).filter(k => used.has(k)).map(k => `<a href="/ghiduri?cat=${k}" class="${cat === k ? "on" : ""}">${CATS[k].icon} ${esc(catName(k))}</a>`).join("")}</div>`;
  const [first, ...rest] = posts;
  const hero = first && !cat ? `<a class="glass hero-post lift rv in" href="/ghiduri/${esc(first.slug)}">${cover(first, "cov big")}<div class="pb"><span class="chip">${CATS[first.category]?.icon || ""} ${esc(catName(first.category))}</span><h2>${esc(pf(first, "title"))}</h2><p class="t2">${esc(pf(first, "excerpt"))}</p><span class="btn p s" style="margin-top:18px;align-self:flex-start">${t("Citește ghidul")} →</span></div></a>` : "";
  const grid = (cat ? posts : rest);
  return page("Ghiduri", `<div class="wrap"><div style="margin:60px 0 10px"><h2 class="sh">${t("Ghiduri și tutoriale")}</h2><p class="t2" style="margin-top:8px;max-width:640px">${t("Pas cu pas, cu imagini: cum îți configurezi PC-ul, OBS-ul și FiveM-ul ca să scoți maximum din ele.")}</p></div>${ovBanner}${chips}${hero}
${grid.length ? `<div class="posts">${grid.map(g => postCard(g, !ctx)).join("")}</div>` : !hero ? `<div class="glass pad" style="margin-top:20px"><p class="t2">${t("Primele ghiduri apar în curând.")}</p></div>` : ""}<p class="t3 tmk">${t("OBS Studio, FiveM, GTA V, Kick și YouTube sunt mărci ale proprietarilor lor. CONSTA Optimise nu este afiliat cu ei; logo-urile apar doar ca să arate despre ce e ghidul.")}</p></div>`, ctx, { desc: t("Ghiduri pas cu pas pentru optimizare PC, FiveM și OBS.") });
}

async function guidePage(ctx: any, slug: string) {
  const [p] = await db`SELECT * FROM posts WHERE slug = ${slug}`;
  const isAdmin = ctx?.u?.role === "admin";
  if (!p || (!num(p.published) && !isAdmin)) return notFound(ctx);
  const others = (await db`SELECT * FROM posts WHERE published = 1 AND id <> ${p.id}`).sort((a: any, b: any) => (a.category === p.category ? -1 : 0) - (b.category === p.category ? -1 : 0) || num(b.created) - num(a.created)).slice(0, 3);
  const body = pf(p, "body");
  const toc = [...String(body).matchAll(/^##\s+(.+)$/gm)].map(m => `<a href="#${slugify(m[1])}">${esc(m[1].replace(/[*`]/g, ""))}</a>`).join("");
  const draft = !num(p.published) ? `<div class="msg err" style="margin-bottom:16px">${t("Ciornă: doar administratorii văd această pagină.")}</div>` : "";
  const edit = isAdmin ? `<a class="btn g s" href="/admin?tab=posts&edit=${esc(p.id)}">${t("Editează")}</a>` : "";
  return page(pf(p, "title"), `<div class="wrap art-wrap"><article class="art">
<a class="t3 back" href="/ghiduri">← ${t("Toate ghidurile")}</a>${draft}
<div class="row" style="justify-content:space-between;margin-top:18px"><span class="chip">${CATS[p.category]?.icon || ""} ${esc(catName(p.category))}</span>${edit}</div>
<h1>${esc(pf(p, "title"))}</h1><p class="lead">${esc(pf(p, "excerpt"))}</p>
<p class="t3 meta">${fmtDate(num(p.updated || p.created))} · ${tf("{0} min de citit", readMin(body))}</p>
${cover(p, "cov art-cov")}${ctx || isAdmin ? `<div class="prose">${md(body)}</div>` : lockedGuide(body, slug)}
<div class="glass gcta"><div><h3>${t("Vrei să faci totul automat?")}</h3><p class="t2">${t("CONSTA Optimise aplică singur pașii din ghiduri, cu un click și cu anulare oricând.")}</p></div><a class="btn p" href="/preturi">${t("Vezi pachetele")}</a></div>
<p class="t3 tmk">${t("OBS Studio, FiveM, GTA V, Kick și YouTube sunt mărci ale proprietarilor lor. CONSTA Optimise nu este afiliat cu ei; logo-urile apar doar ca să arate despre ce e ghidul.")}</p></article><aside class="art-side">${toc ? `<div class="glass pad toc"><span class="t3">${t("Cuprins")}</span>${toc}</div>` : ""}${others.length ? `<div class="glass pad toc"><span class="t3">${t("Alte ghiduri")}</span>${others.map((o: any) => `<a href="/ghiduri/${esc(o.slug)}">${CATS[o.category]?.icon || ""} ${esc(pf(o, "title"))}</a>`).join("")}</div>` : ""}</aside></div>`, ctx,
    { desc: pf(p, "excerpt"), image: p.cover_key ? `${PUBLIC_URL}${String(p.cover_key).startsWith("guides/") ? "/" : "/img/"}${p.cover_key}` : undefined, type: "article" });
}

// ---------------- previzualizarea overlay-urilor de live (doar cu cont) ----------------
// overlay.html e același fișier ca în aplicație (src/ConstaOptimise/Assets/overlay.html): ce vezi aici e ce apare în OBS.
const OV_THEMES: Record<string, [string, string, string, string, string]> = {
  neon: ["Neon", "#0B0620", "#FF2BD6", "#00E5FF", "#FFFFFF"], consta: ["CONSTA", "#05070F", "#0A84FF", "#5E5CE6", "#FFFFFF"],
  gaming: ["Gaming", "#070D0A", "#00FF88", "#B6FF00", "#FFFFFF"], fire: ["Foc", "#120606", "#FF3B30", "#FF9F0A", "#FFFFFF"],
  pastel: ["Pastel", "#241B35", "#FFB3D9", "#B5E8FF", "#FFFFFF"], minimal: ["Minimal", "#101010", "#FFFFFF", "#8E8E93", "#FFFFFF"],
};
const OV_SCENES = ["starting", "game", "chatting", "desktop", "brb", "ending"];
const OV_TXT: Record<string, Record<string, string>> = {
  ro: { "scene.starting": "Începem curând", "scene.game": "Joc", "scene.chatting": "Just chatting", "scene.desktop": "Desktop", "scene.brb": "Pauză", "scene.ending": "Final",
    "starting.title": "ÎNCEPEM CURÂND", "starting.eyebrow": "LIVE ÎN CURÂND", "starting.sub": "Ia-ți ceva de băut, intrăm imediat.", "starting.cardLabel": "Începem în",
    "brb.title": "REVIN IMEDIAT", "brb.eyebrow": "PAUZĂ SCURTĂ", "brb.sub": "Nu pleca, revin în câteva minute.", "brb.cardLabel": "În pauză de",
    "ending.title": "MULȚUMESC CĂ AI FOST AICI", "ending.eyebrow": "MULȚUMESC", "ending.sub": "Ne vedem la următorul live.", "ending.cardLabel": "Urmărește-mă",
    "chatting.title": "JUST CHATTING", "chatting.eyebrow": "LIVE", "chatting.sub": "Hai pe chat, vorbim de toate.",
    live: "LIVE", playing: "Jucăm:", now: "ACUM", followTitle: "Îți place live-ul?", followText: "Dă follow:", note: "JOCUL TĂU APARE AICI", noteDesk: "ECRANUL TĂU APARE AICI" },
  en: { "scene.starting": "Starting soon", "scene.game": "Game", "scene.chatting": "Just chatting", "scene.desktop": "Desktop", "scene.brb": "Break", "scene.ending": "Ending",
    "starting.title": "STARTING SOON", "starting.eyebrow": "LIVE SOON", "starting.sub": "Grab a drink, we're starting shortly.", "starting.cardLabel": "Starting in",
    "brb.title": "BE RIGHT BACK", "brb.eyebrow": "SHORT BREAK", "brb.sub": "Don't go anywhere, back in a few minutes.", "brb.cardLabel": "On break for",
    "ending.title": "THANKS FOR WATCHING", "ending.eyebrow": "THANK YOU", "ending.sub": "See you next stream.", "ending.cardLabel": "Follow me",
    "chatting.title": "JUST CHATTING", "chatting.eyebrow": "LIVE", "chatting.sub": "Jump in the chat, let's talk.",
    live: "LIVE", playing: "Playing:", now: "NOW", followTitle: "Enjoying the stream?", followText: "Follow:", note: "YOUR GAME SHOWS HERE", noteDesk: "YOUR SCREEN SHOWS HERE" },
};
let OV_TPL = "";
async function overlayFrame(url: URL) {
  if (!OV_TPL) OV_TPL = await Bun.file(`${import.meta.dir}/overlay.html`).text().catch(() => "");
  const q = (k: string, d = "") => (url.searchParams.get(k) || d).slice(0, 40);
  const th = OV_THEMES[q("theme", "neon")] ? q("theme", "neon") : "neon";
  const scene = OV_SCENES.includes(q("scene")) ? q("scene") : "starting";
  const L = q("lang") === "en" ? "en" : lang() === "en" ? "en" : "ro", X = OV_TXT[L];
  const cam = q("cam", "1") !== "0";
  const T = OV_THEMES[th];
  const t: Record<string, string> = { live: X.live, playing: X.playing, now: X.now, followTitle: X.followTitle, followText: X.followText, previewNote: scene === "desktop" ? X.noteDesk : X.note };
  for (const k of ["title", "eyebrow", "sub", "cardLabel"]) t[k] = X[`${scene}.${k}`] || "";
  const small = { x: 1920 - 422 - 38, y: 1080 - 237 - 32, w: 422, h: 237 }, big = { x: 384, y: 130, w: 1152, h: 648 };
  const layer = scene === "game" || scene === "desktop" ? "fg" : "bg";
  const cfg = { scene, layer, preview: true, theme: { bg: T[1], accent: T[2], accent2: T[3], text: T[4] },
    channel: q("channel").replace(/[^\p{L}\p{N}_ .-]/gu, ""), game: q("game", "Grand Theft Auto V"), platform: q("platform") === "youtube" ? "youtube" : "kick",
    t, extras: q("extras", "1") !== "0", countdown: 300, previewClock: 13, previewLive: 4983, toastDelay: 2.5, followEvery: 18,
    cam: cam && scene !== "starting" && scene !== "brb" && scene !== "ending" ? (scene === "chatting" ? big : small) : null };
  // la Just chatting previzualizarea arată ambele straturi într-o singură pagină (fundalul + rama de deasupra)
  const html = OV_TPL.replace("/*__CFG__*/", "window.CFG=" + JSON.stringify(cfg).replace(/</g, "\\u003c") + ";");
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "SAMEORIGIN" } });
}

function overlaysPage(ctx: any, url: URL) {
  const L = lang() === "en" ? "en" : "ro", X = OV_TXT[L];
  const th = OV_THEMES[url.searchParams.get("theme") || ""] ? url.searchParams.get("theme")! : "neon";
  const sc = OV_SCENES.includes(url.searchParams.get("scene") || "") ? url.searchParams.get("scene")! : "starting";
  const chn = (url.searchParams.get("channel") || ctx?.u?.name || "").replace(/[^\p{L}\p{N}_ .-]/gu, "").slice(0, 30);
  const pl = url.searchParams.get("platform") === "youtube" ? "youtube" : "kick";
  const themes = Object.entries(OV_THEMES).map(([k, v]) => `<button type="button" class="ovt${k === th ? " on" : ""}" data-theme="${k}" style="--b:${v[1]};--x:${v[2]};--y:${v[3]}"><i></i><span>${esc(v[0])}</span></button>`).join("");
  const scenes = OV_SCENES.map(k => `<button type="button" class="ovs${k === sc ? " on" : ""}" data-scene="${k}">${esc(X["scene." + k])}</button>`).join("");
  return page(t("Overlay-uri pentru live"), `<div class="wrap"><div style="margin:56px 0 8px"><span class="eyebrow">${t("Previzualizare live")}</span><h2 class="sh" style="margin-top:8px">${t("Cum arată scenele tale în OBS")}</h2>
<p class="t2" style="margin-top:8px;max-width:720px">${t("Alege tema, scena, numele canalului și platforma. Ce vezi aici e exact overlay-ul pe care aplicația îl pune în OBS, cu animații în timp real.")}</p></div>
<div class="ovw"><div class="ovp glass"><div class="ovf"><iframe id="ovf" title="${t("Previzualizare overlay")}" loading="eager"></iframe></div>
<div class="row" style="justify-content:space-between;margin-top:14px;gap:10px"><span class="t3" id="ovhint" style="font-size:13px"></span><a class="btn g s" id="ovfull" target="_blank" rel="noopener">${t("Ecran complet")} ↗</a></div></div>
<aside class="ovc glass pad"><label>${t("Tema")}</label><div class="ovts">${themes}</div>
<label>${t("Scena")}</label><div class="ovss">${scenes}</div>
<label>${t("Numele canalului")}</label><input id="ovch" maxlength="30" value="${esc(chn)}" placeholder="${t("ex: consta")}">
<label>${t("Platforma")}</label><div class="ovss"><button type="button" class="ovp2${pl === "kick" ? " on" : ""}" data-pl="kick">Kick</button><button type="button" class="ovp2${pl === "youtube" ? " on" : ""}" data-pl="youtube">YouTube</button></div>
<label class="ovx"><input type="checkbox" id="ovex" checked> ${t("Elemente animate (insigna LIVE, cardul „Dă follow”)")}</label>
<label class="ovx"><input type="checkbox" id="ovcam" checked> ${t("Am cameră web")}</label>
<div class="msg" style="margin-top:18px;font-size:13.5px">${t("În aplicație: LIVESTREAM → Live → alegi aceleași lucruri și apeși „Construiește live-ul în OBS”. Textele se pot schimba din „Textele mele”.")}</div>
<a class="btn p w" style="margin-top:14px" href="/ghiduri/teme-si-scene-live">${t("Ghidul complet al temelor și scenelor")}</a></aside></div></div>
<style>.ovw{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:22px;margin:26px 0 70px;align-items:start}.ovp{padding:14px;border-radius:22px}
.ovf{position:relative;width:100%;aspect-ratio:16/9;border-radius:14px;overflow:hidden;background:#000;box-shadow:0 30px 80px rgba(0,0,0,.5)}
.ovf iframe{position:absolute;left:0;top:0;width:1920px;height:1080px;border:0;transform-origin:0 0}
.ovc label{display:block;margin:16px 0 8px;font-size:13px;color:var(--t3);font-weight:600}.ovc label:first-child{margin-top:0}
.ovts{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.ovt{background:var(--b);border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:12px 8px 9px;color:#fff;cursor:pointer;font:600 12.5px inherit}
.ovt i{display:block;height:6px;border-radius:4px;margin:0 6px 8px;background:linear-gradient(90deg,var(--x),var(--y))}.ovt.on{outline:2px solid var(--x);outline-offset:2px}
.ovss{display:flex;flex-wrap:wrap;gap:6px}.ovs,.ovp2{padding:8px 13px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:var(--t);cursor:pointer;font:600 13px inherit}
.ovs.on,.ovp2.on{background:#fff;color:#000}.ovx{display:flex!important;gap:10px;align-items:center;color:var(--t2)!important;font-weight:500!important}.ovx input{width:17px;height:17px}
@media(max-width:900px){.ovw{grid-template-columns:1fr}}</style>
<script>(()=>{const st={theme:${JSON.stringify(th)},scene:${JSON.stringify(sc)},platform:${JSON.stringify(pl)}};const f=document.getElementById("ovf"),box=f.parentElement,ch=document.getElementById("ovch"),ex=document.getElementById("ovex"),cam=document.getElementById("ovcam"),full=document.getElementById("ovfull");
const fit=()=>{f.style.transform="scale("+(box.clientWidth/1920)+")"};addEventListener("resize",fit);fit();
let tm;const go=()=>{const q=new URLSearchParams({theme:st.theme,scene:st.scene,platform:st.platform,channel:ch.value.trim(),extras:ex.checked?"1":"0",cam:cam.checked?"1":"0",lang:${JSON.stringify(L)}});const u="/overlay-uri/frame?"+q;f.src=u;full.href=u;
history.replaceState(null,"","/overlay-uri?"+new URLSearchParams({theme:st.theme,scene:st.scene,platform:st.platform,channel:ch.value.trim()}))};
const pick=(sel,key,attr)=>document.querySelectorAll(sel).forEach(b=>b.onclick=()=>{document.querySelectorAll(sel).forEach(x=>x.classList.remove("on"));b.classList.add("on");st[key]=b.dataset[attr];go()});
pick(".ovt","theme","theme");pick(".ovs","scene","scene");pick(".ovp2","platform","pl");ch.oninput=()=>{clearTimeout(tm);tm=setTimeout(go,350)};ex.onchange=go;cam.onchange=go;go()})()</script>`, ctx, { desc: t("Previzualizează overlay-urile animate de live din CONSTA Optimise.") });
}

/** Fără cont: primul paragraf ca previzualizare, apoi invitația la un cont gratuit. */
function lockedGuide(body: string, slug: string) {
  const intro = String(body).split(/\n(?=##\s)/)[0].split(/\n\s*\n/).filter(x => x.trim() && !x.trim().startsWith("!")).slice(0, 2).join("\n\n");
  const next = encodeURIComponent(`/ghiduri/${slug}`);
  return `<div class="prose locked">${md(intro)}</div>
<div class="glass lockbox"><div class="bi">${ic("lock", 22)}</div><h3>${t("Restul ghidului e pentru cei cu cont")}</h3>
<p class="t2">${t("Contul e gratuit și durează câteva secunde. Primești acces la toate ghidurile, cu toți pașii și imaginile.")}</p>
<div class="row" style="justify-content:center;gap:12px;margin-top:18px"><a class="btn p" href="/register?next=${next}">${t("Creează cont gratuit")}</a><a class="btn g" href="/login?next=${next}">${t("Am deja cont")}</a></div></div>`;
}

function notFound(ctx: any) {
  return new Response(null, { status: 302, headers: { Location: "/ghiduri" } });
}

/** Editorul de ghiduri din Administrare. */
async function adminPostsTab(T: string, url: URL) {
  const editId = url.searchParams.get("edit");
  if (editId) {
    const p: any = editId === "new" ? { id: "", title: "", slug: "", excerpt: "", body: "", category: "opt", published: 0, featured: 0 } : (await db`SELECT * FROM posts WHERE id = ${editId}`)[0];
    if (!p) return `<p class="t2">${t("Ghidul nu există.")}</p>`;
    const imgs = p.id ? await db`SELECT * FROM post_images WHERE post_id = ${p.id}` : [];
    const opt = Object.keys(CATS).map(k => `<option value="${k}"${p.category === k ? " selected" : ""}>${CATS[k].icon} ${esc(CATS[k].ro)}</option>`).join("");
    return `<div class="row" style="justify-content:space-between;margin-bottom:12px"><a class="t3" href="/admin?tab=posts">← ${t("Toate ghidurile")}</a>${p.slug ? `<a class="btn g s" href="/ghiduri/${esc(p.slug)}" target="_blank">${t("Previzualizează")}</a>` : ""}</div>
<div class="dash" style="margin-top:0;grid-template-columns:1.6fr 1fr"><div class="glass pad"><form method="post" action="/admin/posts/save" enctype="multipart/form-data">${csrfField(T)}<input type="hidden" name="id" value="${esc(p.id)}">
<label>${t("Titlu")}</label><input name="title" required value="${esc(p.title)}" maxlength="120">
<div class="mini" style="grid-template-columns:1fr 1fr"><div><label>${t("Adresă (slug)")}</label><input name="slug" value="${esc(p.slug)}" placeholder="${t("se completează singur")}"></div><div><label>${t("Categorie")}</label><select name="category">${opt}</select></div></div>
<label>${t("Rezumat (apare pe card)")}</label><textarea name="excerpt" rows="2" maxlength="300">${esc(p.excerpt)}</textarea>
<label>${t("Conținut")}</label><textarea name="body" rows="22" style="font:13px/1.55 ui-monospace,Consolas,monospace">${esc(p.body)}</textarea>
<details style="margin-top:14px"><summary>${t("Versiunea în engleză (opțional)")}</summary><label>Title</label><input name="title_en" value="${esc(p.title_en || "")}"><label>Excerpt</label><textarea name="excerpt_en" rows="2">${esc(p.excerpt_en || "")}</textarea><label>Content</label><textarea name="body_en" rows="12" style="font:13px/1.55 ui-monospace,Consolas,monospace">${esc(p.body_en || "")}</textarea></details>
<label>${t("Imagine de copertă (PNG, JPG, WEBP · max 5 MB)")}</label><input name="cover" type="file" accept="image/png,image/jpeg,image/webp" style="padding-top:11px">${p.cover_key ? `<label style="display:flex;gap:10px;align-items:center;font-size:13px"><input type="checkbox" name="nocover" style="width:18px;height:18px"> ${t("Scoate coperta (folosește gradientul categoriei)")}</label>` : ""}
<div class="row" style="margin-top:14px;gap:22px"><label style="display:flex;gap:10px;align-items:center;margin:0"><input type="checkbox" name="published"${num(p.published) ? " checked" : ""} style="width:18px;height:18px"> ${t("Publicat")}</label><label style="display:flex;gap:10px;align-items:center;margin:0"><input type="checkbox" name="featured"${num(p.featured) ? " checked" : ""} style="width:18px;height:18px"> ${t("Evidențiat sus")}</label></div>
<button class="btn p" style="margin-top:18px">${t("Salvează ghidul")}</button></form></div>
<div><div class="glass pad">${cover(p)}<h3 style="margin-top:14px">${t("Imagini în text")}</h3>${p.id ? `<p class="t3" style="font-size:13px;margin:4px 0 12px">${t("Încarci o imagine, apoi copiezi codul ei și îl lipești în conținut, unde vrei să apară.")}</p><form method="post" action="/admin/posts/image" enctype="multipart/form-data" class="row">${csrfField(T)}<input type="hidden" name="id" value="${esc(p.id)}"><input name="img" type="file" accept="image/png,image/jpeg,image/webp,image/gif" required style="padding-top:11px;flex:1"><button class="btn g">${t("Încarcă")}</button></form>
${imgs.map((i: any) => `<div class="row" style="margin-top:12px;flex-wrap:nowrap"><img src="/img/${esc(i.key)}" style="width:72px;height:48px;object-fit:cover;border-radius:8px"><code style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">![](/img/${esc(i.key)})</code><button type="button" class="btn g s" data-copy="![](/img/${esc(i.key)})">${t("Copiază")}</button></div>`).join("")}` : `<p class="t3" style="font-size:13px;margin-top:6px">${t("Salvează ghidul o dată ca să poți încărca imagini în text.")}</p>`}</div>
<div class="glass pad" style="margin-top:16px"><h3>${t("Cum scrii")}</h3><pre style="font-size:12.5px;white-space:pre-wrap;color:var(--t2);margin-top:10px">## ${t("Titlu de secțiune")}
### ${t("Subtitlu")}
**${t("îngroșat")}**  *${t("înclinat")}*
- ${t("listă")}
1. ${t("pas numerotat")}
> ${t("Sfat: apare într-o casetă colorată")}
[${t("link")}](https://...)
![](/img/...)  ← ${t("imagine")}
---  ← ${t("linie despărțitoare")}</pre></div></div></div>`;
  }
  const posts = (await db`SELECT * FROM posts`).sort((a: any, b: any) => num(b.created) - num(a.created));
  return `<div class="row" style="justify-content:space-between;margin-bottom:14px"><h3>${t("Ghiduri")}</h3><a class="btn p s" href="/admin?tab=posts&edit=new">+ ${t("Ghid nou")}</a></div>
<div class="glass pad"><table><tr><th></th><th>${t("Titlu")}</th><th>${t("Categorie")}</th><th>${t("Stare")}</th><th></th></tr>${posts.map((p: any) => `<tr><td style="width:90px">${cover(p, "cov thumb")}</td><td><b>${esc(p.title)}</b><br><span class="t3" style="font-size:12px">/ghiduri/${esc(p.slug)} · ${fmtDate(num(p.updated || p.created))}</span></td><td>${esc(catName(p.category))}</td><td>${num(p.published) ? `<span class="pill p-ok">${t("Publicat")}</span>` : `<span class="pill p-no">${t("Ciornă")}</span>`}${num(p.featured) ? ` <span class="pill p-adm">${t("Evidențiat")}</span>` : ""}</td><td style="text-align:right;white-space:nowrap"><a class="btn g s" href="/admin?tab=posts&edit=${esc(p.id)}">${t("Editează")}</a> <form method="post" action="/admin/posts/delete" style="display:inline" data-confirm="${esc(tf("Ștergi ghidul „{0}”?", p.title))}">${csrfField(T)}<input type="hidden" name="id" value="${esc(p.id)}"><button class="btn d s">${t("Șterge")}</button></form></td></tr>`).join("") || `<tr><td colspan="5" class="t3">${t("Niciun ghid încă.")}</td></tr>`}</table></div>`;
}

async function saveImage(postId: string, file: File | null) {
  if (!file || !file.size) return null;
  const ext = IMG_TYPES[file.type]; if (!ext) throw new Error(t("Format de imagine neacceptat (PNG, JPG, WEBP, GIF)."));
  if (file.size > 5 * 1024 * 1024) throw new Error(t("Imaginea e prea mare (max 5 MB)."));
  const key = `posts/${postId}/${rid(8).toLowerCase()}.${ext}`;
  await store.put(key, await file.arrayBuffer());
  return key;
}

async function adminPostsAction(p: string, form: FormData, actor: string): Promise<string> {
  const f = (k: string) => String(form.get(k) ?? "").trim();
  if (p === "/admin/posts/save") {
    let id = f("id"); const isNew = !id; if (isNew) id = rid(10).toLowerCase();
    const title = f("title").slice(0, 120); if (!title) throw new Error(t("Titlul e obligatoriu."));
    let slug = slugify(f("slug") || title);
    const [dup] = await db`SELECT id FROM posts WHERE slug = ${slug} AND id <> ${id}`; if (dup) slug = `${slug}-${rid(3).toLowerCase()}`;
    const [old] = isNew ? [null] : await db`SELECT * FROM posts WHERE id = ${id}`;
    let cover_key = old?.cover_key || null;
    const up = await saveImage(id, form.get("cover") as File | null);
    if (up || form.get("nocover")) { if (cover_key) await store.del(cover_key); cover_key = up; }
    const row = {
      slug, title, title_en: f("title_en") || null, excerpt: f("excerpt").slice(0, 300), excerpt_en: f("excerpt_en") || null,
      body: f("body"), body_en: f("body_en") || null, category: CATS[f("category")] ? f("category") : "opt", cover_key,
      published: form.get("published") ? 1 : 0, featured: form.get("featured") ? 1 : 0, updated: now(),
    };
    if (isNew) await db`INSERT INTO posts ${db({ id, ...row, created: now(), author: actor })}`;
    else await db`UPDATE posts SET ${db(row)} WHERE id = ${id}`;
    await audit(actor, isNew ? "post-create" : "post-edit", slug);
    return `/admin?tab=posts&edit=${id}&ok=${encodeURIComponent(t("Ghid salvat."))}`;
  }
  if (p === "/admin/posts/image") {
    const id = f("id"); const [post] = await db`SELECT id FROM posts WHERE id = ${id}`; if (!post) throw new Error(t("Ghidul nu există."));
    const key = await saveImage(id, form.get("img") as File | null); if (!key) throw new Error(t("Alege o imagine."));
    await db`INSERT INTO post_images ${db({ key, post_id: id, created: now() })}`;
    return `/admin?tab=posts&edit=${id}&ok=${encodeURIComponent(t("Imagine încărcată. Copiază codul și lipește-l în conținut."))}`;
  }
  if (p === "/admin/posts/delete") {
    const id = f("id"); const [post] = await db`SELECT * FROM posts WHERE id = ${id}`;
    if (post) {
      if (post.cover_key) await store.del(post.cover_key);
      for (const i of await db`SELECT key FROM post_images WHERE post_id = ${id}`) await store.del(i.key);
      await db`DELETE FROM post_images WHERE post_id = ${id}`; await db`DELETE FROM posts WHERE id = ${id}`;
      await audit(actor, "post-delete", post.slug);
    }
    return `/admin?tab=posts&ok=${encodeURIComponent(t("Ghid șters."))}`;
  }
  return "/admin?tab=posts";
}

async function changelogPage(ctx: any) {
  const rels = (await db`SELECT * FROM releases WHERE published = 1`).sort((a: any, b: any) => verCmp(b.version, a.version));
  return page("Noutăți", `<div class="wrap" style="max-width:800px"><h2 class="sh" style="margin:60px 0 26px">${t("Noutăți")}</h2>${rels.length ? rels.map((r: any) => `<div class="glass pad rv" style="margin-bottom:16px"><div class="row" style="justify-content:space-between"><h3>${tf("Versiunea {0}", esc(r.version))}</h3><span class="t3">${fmtDate(num(r.created))}</span></div><ul style="margin:12px 0 0 18px;color:var(--t2)">${String(r.notes || "").split("\n").filter(s => s.trim()).map(s => `<li>${esc(s.replace(/^[-•*]\s*/, "").replace(/^\[[^\]]{2,14}\]\s*/, ""))}</li>`).join("")}</ul></div>`).join("") : `<p class="t2">${t("În curând.")}</p>`}</div>`, ctx);
}


// ---------------- Pagini legale (Despre noi, Termeni, Confidențialitate) ----------------
// Textele sunt în server/legal/<pagina>.<ro|en>.md; datele operatorului se completează din Administrare → Date legale.
const LEGAL_KEYS = ["legal_name", "legal_company", "legal_address", "legal_email", "legal_updated"] as const;
async function legalInfo(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  try { for (const r of await db`SELECT k, v FROM app_settings WHERE k LIKE 'legal_%'`) out[r.k] = r.v; } catch {}
  return out;
}
async function legalPage(ctx: any, kind: "terms" | "privacy" | "about") {
  const L = lang() === "en" ? "en" : "ro";
  let src = await Bun.file(`${import.meta.dir}/legal/${kind}.${L}.md`).text().catch(() => "");
  const info = await legalInfo();
  // ce nu e completat nu apare deloc: fără adresă dispare rândul, fără email trimitem pe Discord
  if (!info.legal_email) {
    // fără email: contactul rămâne doar Discord, fără fraze goale
    for (const [re, to] of [
      [/^\s*-\s*Email:\s*\{\{EMAIL\}\}\s*$/gm, ""],
      [/\s*(sau la|or at)\s*\{\{EMAIL\}\}/g, ""],
      [/\{\{EMAIL\}\} (sau|or) Discord/g, "Discord"],
      [/Scrie-ne la \{\{EMAIL\}\}/g, "Scrie-ne pe Discord"],
      [/Email \{\{EMAIL\}\}/g, "Message us on Discord"],
      [/ [^.]*\{\{EMAIL\}\}[^.]*\./g, ""],
    ] as [RegExp, string][]) src = src.replace(re, to);
  }
  if (!info.legal_address) src = src.split("\n").filter(l => !/^\s*-\s.*\{\{ADDRESS\}\}/.test(l)).join("\n").replace(/,?\s*\{\{ADDRESS\}\}/g, "");
  const op = esc(info.legal_name || "Adi Consta");
  const company = info.legal_company ? esc(` (${info.legal_company})`) : "";
  const addr = esc(info.legal_address || "");
  const inv = inviteUrl();
  const mail = info.legal_email ? `<a href="mailto:${esc(info.legal_email)}">${esc(info.legal_email)}</a>` : (inv ? `<a href="${esc(inv)}" target="_blank" rel="noopener">Discord</a>` : "Discord");
  // placeholder-ele se înlocuiesc după randarea markdown-ului, ca HTML-ul lor să nu fie escapat
  let html = md(src.replace(/\{\{(OPERATOR|COMPANY|ADDRESS|EMAIL|DISCORD)\}\}/g, "@@$1@@").replace(/\{\{DISCORD_URL\}\}/g, inv || "/preturi"))
    .replace(/@@OPERATOR@@/g, op).replace(/@@COMPANY@@/g, company).replace(/@@ADDRESS@@/g, addr).replace(/@@EMAIL@@/g, mail)
    .replace(/@@DISCORD@@/g, inv ? `<a href="${esc(inv)}" target="_blank" rel="noopener">${esc(inv.replace(/^https?:\/\//, ""))}</a>` : "Discord");
  const titles = { terms: ["Termeni și condiții", "Terms and Conditions"], privacy: ["Politica de confidențialitate", "Privacy Policy"], about: ["Despre noi", "About us"] }[kind];
  const title = L === "en" ? titles[1] : titles[0];
  const upd = info.legal_updated || "2026-12-06";
  const updTxt = kind === "about" ? "" : `<p class="t3 meta">${L === "en" ? "Last updated" : "Ultima actualizare"}: ${esc(fmtDate(Date.parse(upd) || now()))}</p>`;
  const toc = kind === "about" ? "" : [...src.matchAll(/^##\s+(.+)$/gm)].map(m => `<a href="#${slugify(m[1])}">${esc(m[1])}</a>`).join("");
  return page(title, `<div class="wrap art-wrap"><article class="art"><h1>${esc(title)}</h1>${updTxt}<div class="prose">${html}</div></article>
<aside class="art-side">${toc ? `<div class="glass pad toc"><span class="t3">${L === "en" ? "Contents" : "Cuprins"}</span>${toc}</div>` : ""}<div class="glass pad toc"><span class="t3">${L === "en" ? "Legal" : "Informații"}</span><a href="/about">${t("Despre noi")}</a><a href="/terms">${t("Termeni și condiții")}</a><a href="/privacy">${t("Confidențialitate")}</a></div></aside></div>`, ctx,
    { desc: kind === "about" ? t("Cine suntem și cum lucrăm: siguranță, transparență și datele tale rămân ale tale.") : title });
}

// ---------------- API aplicație ----------------
async function appToken(u: User, l: Lic | null, machine: string) {
  const t = now();
  return signToken({ v: 1, uid: u.id, email: u.email, name: u.name || "", role: u.role, lid: l?.lid || "ADMIN", lexp: u.role === "admin" && !l ? 0 : l!.expires, tr: l?.note === "trial" && u.role !== "admin" ? 1 : 0, cs: (await clothAllowed(u)) ? 1 : 0, sh: (await shadersAllowed(u)) ? 1 : 0, mid: machine, iat: t, exp: t + TOKEN_DAYS * DAY });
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
    const theme = await getTheme();
    let silent = false;
    if (rel) { try { const [s] = await db`SELECT v FROM app_settings WHERE k = ${"silent:" + rel.version}`; silent = s?.v === "1"; } catch {} }
    return json(rel ? { version: rel.version, notes: rel.notes || "", size: num(rel.size), sha256: rel.sha256, date: num(rel.created), theme, silent } : { version: null, theme });
  }
  if (p === "/api/app/public-key") return json({ key: PUB_B64 });
  // ---- publicare automată din GitHub Actions (după fiecare build reușit cu versiune nouă) ----
  // ---- botul de Discord (tickete, giveaway-uri): autentificat cu BOT_API_KEY ----
  if (p.startsWith("/api/bot/") && r.method === "POST") {
    const key = (r.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!E.BOT_API_KEY || key.length < 20 || sha(key) !== sha(E.BOT_API_KEY)) return json({ error: "forbidden" }, 403);
    let b: any = {}; try { b = await r.json(); } catch {}
    const findUser = async (email: string) => { const [u] = await db`SELECT * FROM users WHERE email = ${String(email || "").toLowerCase().trim()}`; return u as User | undefined; };
    if (p === "/api/bot/user") {
      const u = await findUser(b.email);
      if (!u) return json({ exists: false });
      const l = await getLic(u.id), st = licState(u, l);
      const [{ c }] = await db`SELECT COUNT(*) AS c FROM devices WHERE user_id = ${u.id}`;
      return json({ exists: true, email: u.email, name: u.name, state: st, label: licLabel(u, l), expires: l?.expires ?? null, devices: num(c), maxDevices: l?.max_devices ?? 0, created: num(u.created) });
    }
    if (p === "/api/bot/grant") {
      const u = await findUser(b.email);
      if (!u) return json({ error: "nouser" }, 404);
      const plan = BOT_PLANS[String(b.plan)] ?? (num(b.days) > 0 ? { days: num(b.days), devices: num(b.devices) || 1, label: num(b.days) + " zile" } : null);
      if (!plan) return json({ error: "plan" }, 400);
      const cur = await getLic(u.id);
      await grant("discord:" + String(b.staff || "bot").slice(0, 40), u.id, { lifetime: plan.days === 0, days: plan.days, devices: Math.max(plan.devices, num(b.devices) || 0, cur?.max_devices || 0), note: "Discord · " + plan.label + (b.note ? " · " + String(b.note).slice(0, 60) : "") });
      const l = await getLic(u.id);
      return json({ ok: true, label: licLabel(u, l), email: u.email });
    }
    if (p === "/api/bot/links") {
      const rows = await db`SELECT d.discord_id, d.username, u.id, u.email, u.role FROM discord_links d JOIN users u ON u.id = d.user_id`;
      const out = [];
      for (const r of rows) { const l = await getLic(r.id), st = licState(r as any, l); out.push({ discordId: r.discord_id, email: r.email, active: st === "active", lifetime: st === "active" && (!l || l.expires === 0), expires: l?.expires ?? null, owner: isOwner(r.email) }); }
      return json({ links: out });
    }
    if (p === "/api/bot/code") {
      const n = Math.min(25, Math.max(1, num(b.count) || 1)), made: string[] = [];
      const part = () => Array.from(crypto.getRandomValues(new Uint8Array(4))).map(x => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[x % 32]).join("");
      for (let i = 0; i < n; i++) {
        const code = `CONSTA-${part()}-${part()}`;
        await db`INSERT INTO codes ${db({ code, days: Math.max(0, num(b.days)), devices: Math.max(1, num(b.devices) || 1), max_uses: 1, uses: 0, note: String(b.note || "Discord").slice(0, 80), created: now() })}`;
        made.push(code);
      }
      await audit("discord-bot", "codes", `${n} x ${num(b.days)}z`);
      return json({ codes: made });
    }
    return json({ error: "not found" }, 404);
  }
  // pachetele mari (scena benchmark-ului): încărcate pe bucăți din GitHub Actions
  if (p === "/api/ci/asset" && r.method === "POST") {
    const tok = (r.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const okToken = !!E.CI_TOKEN && tok.length >= 20 && sha(tok) === sha(E.CI_TOKEN);
    if (!okToken && !(await githubOidcAssetOk(tok))) return json({ error: "forbidden" }, 403);
    const form = await r.formData();
    const name = String(form.get("name") || ""), file = form.get("file") as File | null;
    if (!/^[a-z0-9-]+\/[a-z0-9._-]+$/.test(name) || !file || !file.size) return json({ error: "bad request" }, 400);
    await store.put("assets/" + name, await file.arrayBuffer());
    await audit("github-actions", "asset", `${name} ${file.size}`);
    return json({ ok: true, name, size: file.size });
  }
  if (p === "/api/ci/release" && r.method === "POST") {
    const tok = (r.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const okToken = !!E.CI_TOKEN && tok.length >= 20 && sha(tok) === sha(E.CI_TOKEN);
    if (!okToken && !(await githubOidcOk(tok))) return json({ error: "forbidden" }, 403);
    const form = await r.formData();
    const ver = String(form.get("version") || ""), file = form.get("file") as File | null;
    if (!/^\d+\.\d+\.\d+$/.test(ver) || !file || !file.size) return json({ error: "bad request" }, 400);
    const cur = await latest();
    if (cur && verCmp(ver, cur.version) <= 0) return json({ ok: true, skipped: true, current: cur.version });
    // versiune „fără anunț pe Discord”: o ținem minte, ca nici webhook-ul, nici botul să nu posteze
    const silent = String(form.get("silent") || "") === "1";
    if (silent) { await db`DELETE FROM app_settings WHERE k = ${"silent:" + ver}`; await db`INSERT INTO app_settings ${db({ k: "silent:" + ver, v: "1" })}`; }
    await saveRelease(ver, String(form.get("notes") || "").slice(0, 4000), await file.arrayBuffer(), true, "github-actions", silent);
    return json({ ok: true, published: ver });
  }
  // build de test pentru administratori: doar din ramura cloth-studio, doar pe canalul admin
  if (p === "/api/ci/admin-release" && r.method === "POST") {
    const tok = (r.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!(await githubOidcOk(tok, "refs/heads/cloth-studio"))) return json({ error: "forbidden" }, 403);
    const form = await r.formData();
    const ver = String(form.get("version") || ""), file = form.get("file") as File | null;
    if (!/^\d+\.\d+\.\d+$/.test(ver) || !file || !file.size) return json({ error: "bad request" }, 400);
    const buf = await file.arrayBuffer();
    const key = `admin/CONSTA-Optimise-Admin-${ver}.exe`;
    await store.put(key, buf);
    const prev = await adminRelease();
    const info = { version: ver, notes: String(form.get("notes") || "").slice(0, 4000), file_key: key, size: buf.byteLength, sha256: new Bun.CryptoHasher("sha256").update(buf).digest("hex"), created: now() };
    await db`DELETE FROM app_settings WHERE k = 'admin_release'`;
    await db`INSERT INTO app_settings ${db({ k: "admin_release", v: JSON.stringify(info) })}`;
    if (prev && prev.file_key !== key) await store.del(prev.file_key);
    await audit("github-actions", "admin-release", ver);
    return json({ ok: true, admin: ver });
  }
  if (r.method !== "POST") return json({ error: "method" }, 405);
  let b: any = {}; try { b = await r.json(); } catch {}
  const machine = String(b.machineId || "").slice(0, 40), mname = String(b.machineName || "PC").slice(0, 60), ver = String(b.version || "").slice(0, 20);

  if (p === "/api/app/login") {
    const ip = ipOf(r, srv);
    if (limited("app:" + ip, 15)) return json({ error: "rate", message: t("Prea multe încercări. Așteaptă câteva minute.") }, 429);
    const email = String(b.email || "").toLowerCase().trim();
    const [u] = await db`SELECT * FROM users WHERE email = ${email}`;
    if (!u || !(await Bun.password.verify(String(b.password || ""), u.pass))) return json({ error: "credentials", message: t("Email sau parolă greșită.") }, 401);
    if (!machine) return json({ error: "machine", message: t("ID PC lipsă.") }, 400);
    const l = await getLic(u.id), st = licState(u, l);
    if (st !== "active") return json({ error: st, message: STATE_MSG[st] }, 403);
    const refresh = rid(32);
    const [ex] = await db`SELECT id FROM devices WHERE user_id = ${u.id} AND machine = ${machine}`;
    if (ex) await db`UPDATE devices SET refresh = ${sha(refresh)}, name = ${mname}, version = ${ver}, last_seen = ${now()} WHERE id = ${ex.id}`;
    else {
      const [{ c }] = await db`SELECT COUNT(*) AS c FROM devices WHERE user_id = ${u.id}`;
      if (u.role !== "admin" && num(c) >= (l?.max_devices || 1)) return json({ error: "devices", message: tf("Ai atins limita de {0} PC-uri. Scoate un PC vechi din contul tău de pe site.", l!.max_devices) }, 403);
      await db`INSERT INTO devices ${db({ id: rid(8), user_id: u.id, machine, name: mname, refresh: sha(refresh), version: ver, first_seen: now(), last_seen: now() })}`;
      await audit(u.email, "device-add", `${mname} ${machine}`);
    }
    await db`UPDATE users SET last_login = ${now()} WHERE id = ${u.id}`;
    return json({ refreshToken: refresh, token: await appToken(u, l, machine), user: { email: u.email, name: u.name, role: u.role }, license: { label: licLabel(u, l), expires: l?.expires ?? 0 } });
  }
  const dv = await bearerDevice(r, b);
  if (!dv) return json({ error: "auth", message: t("Sesiune expirată. Autentifică-te din nou.") }, 401);
  const { d, u } = dv;

  // ---- canalul Cloth Studio (build-urile din ramura cloth-studio): administratorii + cei cărora le-a dat acces ----
  if (p === "/api/app/admin-latest" || p === "/api/app/admin-download") {
    const allowed = await clothAllowed(u);
    if (p === "/api/app/admin-latest" && !allowed) return json({ version: null, cloth: false });
    if (!allowed) return json({ error: "forbidden" }, 403);
    const rel = await adminRelease();
    if (!rel) return json({ version: null, cloth: true });
    // pentru utilizatori, update-ul apare ca „Acces Cloth Studio” (fără notele tehnice ale build-urilor de test)
    const notes = u.role === "admin" ? rel.notes : `${t("Acces Cloth Studio")}\n${t("Ai primit acces la Cloth Studio: editorul de haine pentru FiveM, direct în CONSTA Optimise.")}`;
    if (p === "/api/app/admin-latest") return json({ version: rel.version, notes, size: rel.size, sha256: rel.sha256, date: rel.created, cloth: true, title: u.role === "admin" ? null : t("Acces Cloth Studio") });
    return json({ url: store.url(rel.file_key), version: rel.version, sha256: rel.sha256, size: rel.size });
  }

  if (p === "/api/app/refresh") {
    if (machine && machine !== d.machine) return json({ error: "auth", message: t("Sesiune invalidă pe acest PC.") }, 401);
    const l = await getLic(u.id), st = licState(u, l);
    if (st !== "active") return json({ error: st, message: STATE_MSG[st] }, 403);
    await db`UPDATE devices SET last_seen = ${now()}, version = ${ver || d.version} WHERE id = ${d.id}`;
    return json({ token: await appToken(u, l, d.machine), user: { email: u.email, name: u.name, role: u.role }, license: { label: licLabel(u, l), expires: l?.expires ?? 0 } });
  }
  // ---- Discord conectat (pentru poza și numele din aplicație) ----
  if (p === "/api/app/discord") {
    const [dl] = await db`SELECT discord_id, username, avatar FROM discord_links WHERE user_id = ${u.id}`;
    if (!dl) return json({ linked: false });
    const id = String(dl.discord_id);
    const avatar = dl.avatar ? `https://cdn.discordapp.com/avatars/${id}/${dl.avatar}.png?size=128` : `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(id) >> 22n) % 6}.png`;
    return json({ linked: true, id, username: dl.username, avatar });
  }
  // ---- clasament CONSTA Bench ----
  if (p === "/api/app/bench/submit") {
    if (limited("bench:" + u.id, 6)) return json({ error: "rate", message: t("Prea multe încercări. Așteaptă câteva minute.") }, 429);
    const quality = b.quality === "extreme" ? "extreme" : "normal", w = num(b.width), h = num(b.height), score = Math.round(num(b.score));
    if (w < 640 || h < 360 || w > 8000 || score <= 0 || score > 200000) return json({ error: "bad request" }, 400);
    const gpu = normGpu(b.gpu);
    await db`INSERT INTO bench_scores ${db({ id: rid(8), user_id: u.id, gpu, cpu: String(b.cpu || "").slice(0, 80), quality, width: w, height: h, score, avg_fps: num(b.avgFps), low1: num(b.low1), version: ver, created: now() })}`;
    const same = await bestScores(quality, w, h, gpu), all = await bestScores(quality, w, h);
    const mine = Math.max(score, ...same.filter((r: any) => r.user_id === u.id).map((r: any) => num(r.score)));
    const below = same.filter((r: any) => num(r.score) < mine).length;
    return json({
      gpu, sameCount: same.length, percentile: same.length > 1 ? Math.round(below * 100 / (same.length - 1)) : 100,
      gpuMedian: gpuMedians(same)[0]?.median ?? score, rankAll: all.findIndex((r: any) => r.user_id === u.id && r.gpu === gpu) + 1, totalAll: all.length,
      top: all.slice(0, 10).map((r: any) => ({ name: maskName(r), gpu: r.gpu, score: num(r.score), you: r.user_id === u.id })),
      gpus: gpuMedians(all).slice(0, 12),
    });
  }
  if (p === "/api/app/bench/top") {
    const quality = b.quality === "extreme" ? "extreme" : "normal", w = num(b.width) || 1920, h = num(b.height) || 1080;
    const all = await bestScores(quality, w, h);
    return json({ top: all.slice(0, 10).map((r: any) => ({ name: maskName(r), gpu: r.gpu, score: num(r.score), you: r.user_id === u.id })), gpus: gpuMedians(all).slice(0, 12), total: all.length });
  }
  // ---- backup profiluri în cont ----
  if (p === "/api/app/backup/save") {
    const data = typeof b.data === "string" ? b.data : "";
    if (!data || data.length > 512 * 1024) return json({ error: "size", message: t("Backup-ul e prea mare.") }, 400);
    const row = { data, size: data.length, machine: d.name || d.machine, updated: now() };
    const [ex] = await db`SELECT user_id FROM backups WHERE user_id = ${u.id}`;
    if (ex) await db`UPDATE backups SET ${db(row)} WHERE user_id = ${u.id}`; else await db`INSERT INTO backups ${db({ user_id: u.id, ...row })}`;
    return json({ ok: true, updated: row.updated });
  }
  if (p === "/api/app/backup/load") {
    const [bk] = await db`SELECT * FROM backups WHERE user_id = ${u.id}`;
    return json(bk ? { data: bk.data, updated: num(bk.updated), machine: bk.machine } : { data: null });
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
      const cl = await clothUsers(), sh = await shadersUsers();
      for (const x of list) {
        const l = await getLic(x.id), st = licState(x as User, l);
        const [{ c }] = await db`SELECT COUNT(*) AS c FROM devices WHERE user_id = ${x.id}`;
        out.push({ id: x.id, email: x.email, name: x.name || "", role: x.role, created: num(x.created), state: st, label: licLabel(x as User, l), lid: l?.lid || "", devices: num(c), maxDevices: l?.max_devices || 0, note: l?.note || "", cloth: x.role === "admin" || cl.has(x.id), shaders: x.role === "admin" || sh.has(x.id) });
      }
      return json({ users: out });
    }
    if (p === "/api/admin/grant") {
      await grant(u.email, String(b.userId), { lifetime: !!b.lifetime, days: num(b.days) || 30, devices: num(b.devices) || 2, note: String(b.note || "") });
      return json({ ok: true });
    }
    if (p === "/api/admin/revoke") { await setRevoked(u.email, String(b.userId), !!b.revoked); return json({ ok: true }); }
    if (p === "/api/admin/shaders") { await setShaders(u.email, String(b.userId), !!b.on); return json({ ok: true }); }
    if (p === "/api/admin/cloth") { await setCloth(u.email, String(b.userId), !!b.on); return json({ ok: true }); }
    if (p === "/api/admin/theme") { await setTheme(String(b.theme), u.email); return json({ ok: true, theme: await getTheme() }); }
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
  if (form && ctx && p !== "/login" && p !== "/register" && p !== "/admin/login" && f("csrf") !== csrfOf(ctx.token)) return redirect("/account?err=" + encodeURIComponent(t("Sesiune expirată, încearcă din nou.")));

  if (p === "/") return landing(ctx);
  if (p === "/changelog") return changelogPage(ctx);
  if (p === "/clasament") return leaderboardPage(ctx, url);
  if (p === "/ghiduri" || p === "/guides") return guidesPage(ctx, url);
  if (p.startsWith("/ghiduri/")) return guidePage(ctx, decodeURIComponent(p.slice(9)));
  if (p === "/overlay-uri" || p === "/overlays") return ctx ? overlaysPage(ctx, url) : redirect("/login?next=" + encodeURIComponent("/overlay-uri" + url.search));
  if (p === "/overlay-uri/frame") return ctx ? overlayFrame(url) : new Response("", { status: 401 });
  if (p === "/preturi" || p === "/pricing") return pricingPage(ctx);
  if (p === "/terms" || p === "/termeni") return legalPage(ctx, "terms");
  if (p === "/privacy" || p === "/confidentialitate") return legalPage(ctx, "privacy");
  if (p === "/about" || p === "/despre") return legalPage(ctx, "about");
  if (p === "/cookies") return redirect(lang() === "en" ? "/privacy#8-cookies" : "/privacy#8-cookie-uri");
  if (p === "/login" || p === "/register") {
    const nx = safeNext(r.method === "GET" ? url.searchParams.get("next") : form?.get("next"));
    if (r.method === "GET") return ctx ? redirect(nx || "/account") : authPage(p.slice(1) as any, url);
    const ip = ipOf(r, srv), back = (m: string) => redirect(`${p}?err=${encodeURIComponent(m)}${nx ? `&next=${encodeURIComponent(nx)}` : ""}`);
    if (limited(p + ip, p === "/login" ? 10 : 5)) return back(t("Prea multe încercări. Așteaptă câteva minute."));
    const email = f("email").toLowerCase(), pass = String(form!.get("password") || "");
    if (p === "/register") {
      if (!validEmail(email)) return back(t("Email invalid."));
      if (pass.length < 8) return back(t("Parola trebuie să aibă minim 8 caractere."));
      if (pass !== String(form!.get("password2") || "")) return back(t("Parolele nu coincid."));
      if (!form!.get("terms")) return back(t("Trebuie să accepți termenii și condițiile."));
      const [ex] = await db`SELECT id FROM users WHERE email = ${email}`;
      if (ex) return back(t("Există deja un cont cu acest email."));
      const id = rid(8);
      await db`INSERT INTO users ${db({ id, email, pass: await Bun.password.hash(pass), name: f("name").slice(0, 40), role: isOwner(email) ? "admin" : "user", created: now(), last_login: now() })}`;
      await audit(email, "register");
      return redirect(nx || "/account?ok=" + encodeURIComponent(t("Cont creat! Bine ai venit.")), { "Set-Cookie": await login(id) });
    }
    const [u] = await db`SELECT * FROM users WHERE email = ${email}`;
    if (!u || (u.role === "admin" && !isOwner(u.email)) || !(await Bun.password.verify(pass, u.pass))) return back(t("Email sau parolă greșită."));
    return redirect(nx || "/account", { "Set-Cookie": await login(u.id) });
  }
  if (p === "/admin/login") {
    if (r.method === "GET") return ctx?.u.role === "admin" ? redirect("/admin") : authPage("admin", url);
    const ip = ipOf(r, srv);
    if (limited("adm" + ip, 5, 900000)) return redirect("/admin/login?err=" + encodeURIComponent(t("Prea multe încercări. Încearcă mai târziu.")));
    const [u] = await db`SELECT * FROM users WHERE email = ${f("email").toLowerCase()} AND role = 'admin'`;
    if (!u || !(await Bun.password.verify(String(form!.get("password") || ""), u.pass))) { await audit(f("email").slice(0, 40), "admin-login-fail", ip); return redirect("/admin/login?err=" + encodeURIComponent(t("Date de autentificare incorecte."))); }
    await audit(u.email, "admin-login", ip);
    return redirect("/admin", { "Set-Cookie": await login(u.id) });
  }
  if (!ctx) return redirect(p.startsWith("/admin") ? "/admin/login" : "/login");
  const { u } = ctx;
  if (p === "/logout" && form) { await db`DELETE FROM sessions WHERE token = ${sha(ctx.token)}`; return redirect("/", { "Set-Cookie": "cs=; Path=/; Max-Age=0" }); }
  if (p === "/account") return u.role === "admin" && !isOwner(u.email) ? redirect("/admin") : accountPage(ctx, url);
  if (p === "/account/device/remove" && form) { await db`DELETE FROM devices WHERE id = ${f("id")} AND user_id = ${u.id}`; return redirect("/account?ok=" + encodeURIComponent(t("PC scos."))); }
  if (p === "/account/password" && form) {
    const bk = u.role === "admin" ? "/admin?tab=account&" : "/account?", min = u.role === "admin" ? 10 : 8;
    if (!(await Bun.password.verify(f("old"), u.pass))) return redirect(bk + "err=" + encodeURIComponent(t("Parola actuală e greșită.")));
    if (f("new").length < min) return redirect(bk + "err=" + encodeURIComponent(tf("Parola nouă: minim {0} caractere.", min)));
    await db`UPDATE users SET pass = ${await Bun.password.hash(f("new"))} WHERE id = ${u.id}`;
    await db`DELETE FROM sessions WHERE user_id = ${u.id} AND token <> ${sha(ctx.token)}`;
    return redirect(bk + "ok=" + encodeURIComponent(t("Parola a fost schimbată.")));
  }
  // ---- conectare Discord (OAuth2, doar identitatea) ----
  if (p === "/account/discord" && r.method === "GET") {
    if (!E.DISCORD_CLIENT_SECRET) return redirect("/account?err=" + encodeURIComponent(t("Conectarea cu Discord nu e configurată încă.")));
    const state = sha(SECRET + "|dc|" + ctx.token).slice(0, 32);
    const q = new URLSearchParams({ client_id: DC_ID, redirect_uri: DC_REDIRECT(), response_type: "code", scope: "identify", state, prompt: "none" });
    return redirect("https://discord.com/oauth2/authorize?" + q);
  }
  if (p === "/account/discord/callback" && r.method === "GET") {
    const back = (k: string, m: string) => redirect(`/account?${k}=${encodeURIComponent(m)}#discord`);
    if (url.searchParams.get("state") !== sha(SECRET + "|dc|" + ctx.token).slice(0, 32)) return back("err", t("Sesiune expirată, încearcă din nou."));
    const code = url.searchParams.get("code");
    if (!code) return back("err", t("Conectarea a fost anulată."));
    try {
      const tok: any = await (await fetch("https://discord.com/api/oauth2/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: DC_ID, client_secret: E.DISCORD_CLIENT_SECRET!, grant_type: "authorization_code", code, redirect_uri: DC_REDIRECT() }) })).json();
      if (!tok.access_token) return back("err", t("Discord a refuzat conectarea."));
      const me: any = await (await fetch("https://discord.com/api/users/@me", { headers: { authorization: "Bearer " + tok.access_token } })).json();
      if (!me.id) return back("err", t("Discord a refuzat conectarea."));
      await db`DELETE FROM discord_links WHERE discord_id = ${me.id} OR user_id = ${u.id}`;
      await db`INSERT INTO discord_links ${db({ user_id: u.id, discord_id: String(me.id), username: String(me.global_name || me.username || "").slice(0, 60), avatar: me.avatar || null, linked: now() })}`;
      await audit(u.email, "discord-link", String(me.username));
      return back("ok", tf("Discord conectat: {0}. Gradul apare pe server în câteva minute.", String(me.global_name || me.username)));
    } catch { return back("err", t("Eroare de server.")); }
  }
  if (p === "/account/discord/unlink" && form) {
    await db`DELETE FROM discord_links WHERE user_id = ${u.id}`;
    return redirect("/account?ok=" + encodeURIComponent(t("Discord deconectat.")) + "#discord");
  }
  if (p === "/account/trial" && form) {
    const [tr] = await db`SELECT user_id FROM trials WHERE user_id = ${u.id}`;
    if (tr || await getLic(u.id)) return redirect("/account?err=" + encodeURIComponent(t("Perioada de probă a fost deja folosită.")));
    await db`INSERT INTO trials ${db({ user_id: u.id, at: now() })}`;
    await grant("trial", u.id, { lifetime: false, days: TRIAL_DAYS, devices: 1, note: "trial" });
    return redirect("/account?ok=" + encodeURIComponent(tf("Perioada de probă de {0} zile a pornit. Descarcă aplicația și autentifică-te.", TRIAL_DAYS)));
  }
  if (p === "/account/redeem" && form) {
    if (limited("redeem:" + u.id, 8)) return redirect("/account?err=" + encodeURIComponent(t("Prea multe încercări. Încearcă mai târziu.")));
    const code = f("code").toUpperCase().trim();
    const [c] = await db`SELECT * FROM codes WHERE code = ${code}`;
    if (!c || num(c.uses) >= num(c.max_uses)) return redirect("/account?err=" + encodeURIComponent(t("Cod invalid sau deja folosit.")));
    const [used] = await db`SELECT code FROM code_uses WHERE code = ${code} AND user_id = ${u.id}`;
    if (used) return redirect("/account?err=" + encodeURIComponent(t("Ai folosit deja acest cod.")));
    await db`INSERT INTO code_uses ${db({ code, user_id: u.id, at: now() })}`;
    await db`UPDATE codes SET uses = uses + 1 WHERE code = ${code}`;
    const cur = await getLic(u.id);
    await grant("code:" + code, u.id, { lifetime: num(c.days) === 0, days: num(c.days), devices: Math.max(num(c.devices), cur?.max_devices || 0), note: "cod " + code });
    return redirect("/account?ok=" + encodeURIComponent(num(c.days) === 0 ? t("Cod activat: licență pe viață.") : tf("Cod activat: {0} zile adăugate.", num(c.days))));
  }
  if (p === "/account/consent" && form) {
    if (!form.get("agree")) return redirect("/account?err=" + encodeURIComponent(t("Bifează confirmarea ca să poți descărca.")) + "#consent");
    const l = await getLic(u.id);
    await db`INSERT INTO consents ${db({ id: rid(8), user_id: u.id, kind: "immediate-supply", lic_updated: num(l?.updated), at: now() })}`;
    await audit(u.email, "consent", "immediate-supply");
    return redirect("/download");
  }
  if (p === "/download") {
    if (licState(u, await getLic(u.id)) !== "active") return redirect("/account?err=" + encodeURIComponent(t("Ai nevoie de o licență activă.")));
    if (await needsConsent(u)) return redirect("/account#consent");
    const rel = await latest(); if (!rel) return redirect("/account?err=" + encodeURIComponent(t("Nicio versiune publicată încă.")));
    await audit(u.email, "download", rel.version);
    return redirect(store.url(rel.file_key));
  }
  if (p.startsWith("/admin")) {
    if (u.role !== "admin") return redirect("/account");
    const back = (tab: string, k: "ok" | "err", m: string) => redirect(`/admin?tab=${tab}&${k}=${encodeURIComponent(m)}`);
    if (p === "/admin") return adminPage(ctx, url);
    if (!form) return redirect("/admin");
    if (p === "/admin/grant") { await grant(u.email, f("uid"), { lifetime: f("mode") === "lifetime", days: num(f("days")), devices: num(f("devices")), note: f("note") }); return back("users", "ok", t("Licență salvată.")); }
    if (p === "/admin/revoke") { await setRevoked(u.email, f("uid"), f("revoked") === "1"); return back("users", "ok", t(f("revoked") === "1" ? "Licență suspendată." : "Licență reactivată.")); }
    if (p === "/admin/shaders") { await setShaders(u.email, f("uid"), f("on") === "1"); return back("users", "ok", t(f("on") === "1" ? "Acces CONSTA Shaders dat. Apare în aplicație în câteva minute." : "Acces CONSTA Shaders scos.")); }
    if (p === "/admin/cloth") { await setCloth(u.email, f("uid"), f("on") === "1"); return back("users", "ok", t(f("on") === "1" ? "Acces Cloth Studio dat. Primește update-ul în aplicație." : "Acces Cloth Studio scos.")); }
    if (p === "/admin/device/remove") { await db`DELETE FROM devices WHERE id = ${f("id")}`; await audit(u.email, "device-remove", f("id")); return back("users", "ok", t("PC scos.")); }
    if (p === "/admin/resetpass") {
      const pw = rid(5);
      await db`UPDATE users SET pass = ${await Bun.password.hash(pw)} WHERE id = ${f("uid")}`;
      await db`DELETE FROM sessions WHERE user_id = ${f("uid")}`;
      await audit(u.email, "resetpass", f("uid"));
      return back("users", "ok", tf("Parola nouă: {0}  (trimite-o utilizatorului; o poate schimba din cont)", pw));
    }
    if (p === "/admin/release") {
      const ver = f("version"), file = form.get("file") as File | null;
      if (!/^\d+\.\d+\.\d+$/.test(ver)) return back("releases", "err", t("Versiune invalidă (ex: 1.1.0)."));
      if (!file || !file.size) return back("releases", "err", t("Alege fișierul installerului."));
      await saveRelease(ver, f("notes"), await file.arrayBuffer(), !!form.get("publish"), u.email);
      return back("releases", "ok", tf("Versiunea {0} a fost încărcată.", ver));
    }
    if (p === "/admin/legal") {
      for (const k of LEGAL_KEYS) {
        const v = f(k).slice(0, 200);
        await db`DELETE FROM app_settings WHERE k = ${k}`;
        if (v) await db`INSERT INTO app_settings ${db({ k, v })}`;
      }
      await audit(u.email, "legal-info", "");
      return back("legal", "ok", t("Date legale salvate."));
    }
    if (p.startsWith("/admin/posts/")) {
      try { return redirect(await adminPostsAction(p, form, u.email)); }
      catch (e: any) { return redirect(`/admin?tab=posts${form.get("id") ? "&edit=" + encodeURIComponent(String(form.get("id"))) : ""}&err=${encodeURIComponent(e.message)}`); }
    }
    if (p === "/admin/codes") {
      const n = Math.min(50, Math.max(1, num(f("count")))), made: string[] = [];
      const part = () => Array.from(crypto.getRandomValues(new Uint8Array(4))).map(x => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[x % 32]).join("");
      for (let i = 0; i < n; i++) {
        const code = `CONSTA-${part()}-${part()}`;
        await db`INSERT INTO codes ${db({ code, days: Math.max(0, num(f("days"))), devices: Math.max(1, num(f("devices"))), max_uses: Math.max(1, num(f("uses"))), uses: 0, note: f("note"), created: now() })}`;
        made.push(code);
      }
      await audit(u.email, "codes", `${n} x ${f("days")}z`);
      return back("codes", "ok", tf("Coduri generate: {0}", made.join("  ")));
    }
    if (p === "/admin/codes/delete") { await db`DELETE FROM codes WHERE code = ${f("code")}`; return back("codes", "ok", t("Cod șters.")); }
    if (p === "/admin/theme") { await setTheme(f("theme"), u.email); return back("releases", "ok", t(f("theme") === "christmas" ? "Tema de Crăciun e activă pentru toți." : "Tema de Crăciun a fost oprită.")); }
    if (p === "/admin/release/toggle") { await db`UPDATE releases SET published = 1 - published WHERE id = ${f("id")}`; return back("releases", "ok", t("Actualizat.")); }
    if (p === "/admin/release/delete") {
      const [rel] = await db`SELECT * FROM releases WHERE id = ${f("id")}`;
      if (rel) { await store.del(rel.file_key); await db`DELETE FROM releases WHERE id = ${rel.id}`; await audit(u.email, "release-delete", rel.version); }
      return back("releases", "ok", t("Versiune ștearsă."));
    }
  }
  return page("Pagina nu există", `<div class="wrap"><div class="auth glass pad"><h2>404</h2><p class="t2" style="margin:8px 0 22px">${t("Pagina nu există.")}</p><a class="btn p" href="/">${t("Acasă")}</a></div></div>`, ctx);
}

Bun.serve({
  port: Number(E.PORT || 3000),
  maxRequestBodySize: 1024 * 1024 * 1024,
  async fetch(r, srv) {
    const url = new URL(r.url);
    const L = pickLang(r, url);
    if (url.searchParams.has("lang") && r.method === "GET" && !url.pathname.startsWith("/api/")) {
      url.searchParams.delete("lang");
      return redirect(url.pathname + (url.search || ""), { "Set-Cookie": `lang=${L}; Path=/; Max-Age=31536000; SameSite=Lax` });
    }
    return ALS.run(L, () => PATHS.run(url.pathname, () => handle(r, url, srv)));
  },
});

async function handle(r: Request, url: URL, srv: any): Promise<Response> {
    try {
      if (url.pathname === "/health") return new Response("ok");
      if (url.pathname === "/logo.png" && LOGO_IMAGE) return new Response(LOGO_IMAGE, { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
      if (url.pathname === "/og.png" && OG_IMAGE) return new Response(OG_IMAGE, { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
      // capturile din ghidurile de bază, livrate odată cu site-ul
      if (url.pathname.startsWith("/media/")) {
        // video-ul de prezentare: cu suport Range (Safari/iPhone nu redau video fără el)
        const name = url.pathname.slice(7);
        if (!/^[a-z0-9-]+\.(mp4|jpg)$/.test(name)) return new Response("Not found", { status: 404 });
        const file = Bun.file(`${import.meta.dir}/media/${name}`);
        if (!(await file.exists())) return new Response("Not found", { status: 404 });
        const type = name.endsWith(".mp4") ? "video/mp4" : "image/jpeg", size = file.size;
        const base = { "content-type": type, "accept-ranges": "bytes", "cache-control": "public, max-age=604800" };
        const m = /^bytes=(\d*)-(\d*)$/.exec(r.headers.get("range") || "");
        if (m && (m[1] || m[2])) {
          let a = m[1] ? +m[1] : Math.max(0, size - +m[2]), b = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
          if (a >= size || a > b) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
          return new Response(file.slice(a, b + 1), { status: 206, headers: { ...base, "content-range": `bytes ${a}-${b}/${size}`, "content-length": String(b - a + 1) } });
        }
        return new Response(file, { headers: { ...base, "content-length": String(size) } });
      }
      if (url.pathname.startsWith("/guides/")) {
        const f = url.pathname.slice(8);
        if (!/^[a-z0-9-]+\.jpg$/.test(f)) return new Response("not found", { status: 404 });
        const file = Bun.file(import.meta.dir + "/guides/" + f);
        if (!(await file.exists())) return new Response("not found", { status: 404 });
        return new Response(file, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=604800" } });
      }
      // imaginile ghidurilor: publice, servite din bucket printr-un link temporar
      if (url.pathname.startsWith("/img/posts/")) {
        const key = decodeURIComponent(url.pathname.slice(5));
        if (!/^posts\/[a-z0-9]+\/[a-z0-9]+\.(png|jpg|webp|gif)$/.test(key)) return new Response("not found", { status: 404 });
        if (!s3) return new Response(Bun.file(`./uploads/${key}`), { headers: { "cache-control": "public, max-age=86400" } });
        return new Response(null, { status: 302, headers: { Location: store.url(key), "cache-control": "public, max-age=600" } });
      }
      // pachetele publice ale aplicației (scena 3D a benchmark-ului, licență CC BY 4.0): link temporar din bucket
      if (url.pathname.startsWith("/assets/")) {
        const key = "assets/" + decodeURIComponent(url.pathname.slice(8));
        if (!/^assets\/[a-z0-9-]+\/[a-z0-9._-]+$/.test(key)) return new Response("not found", { status: 404 });
        if (!s3) { const f = Bun.file(`./uploads/${key}`); return (await f.exists()) ? new Response(f) : new Response("not found", { status: 404 }); }
        return new Response(null, { status: 302, headers: { Location: store.url(key), "cache-control": "no-store" } });
      }
      if (url.pathname.startsWith("/_files/") && !s3) return new Response(Bun.file(`./uploads/${decodeURIComponent(url.pathname.slice(8))}`));
      if (url.pathname.startsWith("/api/")) return await api(r, url, srv);
      return await web(r, url, srv);
    } catch (e: any) {
      console.error(e);
      return url.pathname.startsWith("/api/") ? json({ error: "server", message: t("Eroare de server.") }, 500) : new Response(t("Eroare de server."), { status: 500 });
    }
}

// ---- ghidurile de pornire (se adaugă o singură dată, dacă tabela e goală) ----
const SEED_POSTS = [
  {
    slug: "teme-si-scene-live", category: "obs", featured: 0, cover_key: "guides/cover-teme.jpg",
    title: "Temele și scenele pentru live: cum arată",
    excerpt: "Vezi exact ce construiește CONSTA Optimise în OBS: cele 6 teme, fiecare scenă, scurtăturile de taste și sunetul, înainte să apeși un buton.",
    body: `Înainte să apeși **Construiește live-ul în OBS**, poate vrei să vezi exact ce primești. Le poți vedea și **în mișcare**, cu numele canalului tău, în [previzualizarea live](/overlay-uri). Mai jos sunt toate cele 6 teme și fiecare scenă, așa cum le face CONSTA Optimise în OBS. Overlay-urile sunt animate: luminile din fundal se mișcă, titlul are o reflexie care trece peste el, iar ceasurile merg în timp real. Numele canalului și jocul se completează singure din ce scrii în aplicație (aici: „consta” și GTA V).

## Cele 6 teme

Tema schimbă culorile peste tot: fundalul animat, luminile, rama camerei, insigna cu inițiala ta și linia de jos. La scenele Joc și Desktop se vede jocul sau ecranul tău, iar tema apare în ramă și în elementele animate.

![Neon: mov închis, roz și turcoaz. Arată bine pe streamuri de seară și jocuri colorate](/guides/live-neon-starting.jpg)

![CONSTA: albastru și violet, în culorile aplicației. Curată, merge cu orice joc](/guides/live-consta-starting.jpg)

![Gaming: verde neon pe negru, pentru jocuri competitive](/guides/live-gaming-starting.jpg)

![Foc: roșu și portocaliu. Energică, bună pentru FiveM, acțiune și shootere](/guides/live-fire-starting.jpg)

![Pastel: roz și bleu pe violet închis. Relaxată, pentru just chatting și jocuri cozy](/guides/live-pastel-starting.jpg)

![Minimal: alb și gri pe negru. Discretă, nu ia atenția de la tine](/guides/live-minimal-starting.jpg)

## Scenele, una câte una

Alegi ce scene vrei din aplicație. Fiecare primește automat o tastă: prima scenă **Ctrl + F1**, a doua **Ctrl + F2** și așa mai departe.

### Începem curând

Pornești live-ul cu ea, cât intră lumea pe stream. Are o **numărătoare inversă de 5 minute** cu bară de progres, numele canalului cu insigna Kick sau YouTube, jocul de azi și adresa canalului. Numărătoarea pornește de la capăt de fiecare dată când intri pe scenă.

![Scena „Începem curând” cu tema CONSTA](/guides/live-consta-starting.jpg)

### Joc

Jocul pe tot ecranul. Dacă ai ales o cameră web, apare în dreapta jos, cu o **ramă animată** în culorile temei și eticheta cu numele tău deasupra. Sus apar insigna LIVE cu timpul live-ului și, la câteva minute, cardul „Dă follow”. Pentru FiveM și GTA V, OBS prinde direct fereastra jocului; pentru alte jocuri, prinde jocul pornit pe tot ecranul.

![Scena „Joc”: insigna LIVE sus, cardul „Dă follow” în dreapta și camera cu ramă animată](/guides/live-consta-game.jpg)

![Aceeași scenă cu tema Neon](/guides/live-neon-game.jpg)

### Just chatting

Doar tu și chatul. Camera web e mare, în centru, cu rama animată, iar numele tău apare într-o bandă dedesubt. Fără cameră, scena arată un titlu mare „JUST CHATTING”.

![Scena „Just chatting” cu tema CONSTA](/guides/live-consta-chatting.jpg)

![Just chatting fără cameră: titlul mare pe fundalul animat](/guides/live-consta-chatting-nocam.jpg)

![Aceeași scenă cu tema Gaming](/guides/live-gaming-chatting.jpg)

### Desktop

Tot ecranul tău, cu camera în colț. Utilă când arăți setări, un mod sau un tutorial.

![Scena „Desktop”: ecranul tău și camera web în dreapta jos](/guides/live-consta-desktop.jpg)

### Pauză

Când pleci un minut de la PC. Un cronometru arată de cât timp ești în pauză, ca lumea să știe că revii. Microfonul rămâne cum l-ai lăsat, așa că apasă **Ctrl + F9** dacă vrei să-l închizi.

![Scena „Pauză” cu tema CONSTA](/guides/live-consta-brb.jpg)

![Scena „Pauză” cu tema Neon](/guides/live-neon-brb.jpg)

![Scena „Pauză” cu tema Pastel](/guides/live-pastel-brb.jpg)

### Final

La sfârșitul live-ului, înainte să oprești streamul. Mulțumești celor care au fost acolo și le arăți unde te găsesc data viitoare.

![Scena „Final” cu tema CONSTA](/guides/live-consta-ending.jpg)

![Scena „Final” cu tema Foc](/guides/live-fire-ending.jpg)

## Elementele animate

Peste joc, desktop și Just chatting apar câteva elemente care se mișcă, în culorile temei:

- **Insigna LIVE** din stânga sus, cu timpul de când ai început live-ul. Timpul e același în toate scenele.
- **Cardul „Dă follow”**: intră din dreapta la fiecare 4 minute, stă 12 secunde și iese singur, cu o inimă care bate și adresa canalului tău.
- **Rama camerei**, cu o lumină care se rotește încet pe margine.
- **Eticheta cu numele tău**, care alternează la câteva secunde între timpul de live, adresa canalului și jocul.

Dacă preferi un ecran mai curat, oprești toate aceste elemente din comutatorul **Elemente animate** din aplicație.

## Scurtăturile de taste

Merg și când ești în joc, fără să dai Alt + Tab în OBS.

| Tasta | Ce face |
|---|---|
| Ctrl + F1 … F6 | Schimbă scena (în ordinea aleasă de tine) |
| Ctrl + F9 | Închide / deschide microfonul |
| Ctrl + F10 | Închide / deschide sunetul din Discord |
| Ctrl + F11 | Pornește / oprește live-ul |
| Ctrl + F12 | Pornește / oprește înregistrarea de rezervă pe PC |

## Sunetul

Fiecare sunet are canalul lui în mixerul OBS, ca să le poți regla separat:

- **MIC**: microfonul ales din aplicație, cu reducere de zgomot și volum egal deja puse
- **AUDIO — JOC**: doar sunetul jocului
- **AUDIO — DISCORD**: vocile prietenilor din Discord
- **AUDIO — MUZICĂ**: Spotify, dacă îl folosești
- **AUDIO — TOT PC-UL**: tot restul, oprit implicit ca să nu se audă de două ori

## Cum le alegi

1. În aplicație intri la **LIVESTREAM → Live (Kick / YouTube)** și alegi platforma: Kick sau YouTube.
2. Scrii numele canalului și jocul, bifezi scenele și alegi tema.
3. Alegi microfonul, camera și căștile din listă.
4. Apeși **Construiește live-ul în OBS**. Se creează profilul și scenele „CONSTA Live”, separate de ce ai deja, deci scenele tale vechi rămân neatinse.

După aceea poți schimba orice direct în OBS: culori, texte, poziția camerei. Dacă reconstruiești din aplicație, primești din nou varianta curată.`,
  },

  {
    slug: "inregistrare-fivem-youtube-obs", category: "obs", featured: 1, cover_key: "guides/cover-obs.jpg",
    title: "Înregistrează FiveM direct pe YouTube, fără să-ți umpli discul",
    title_en: "Record FiveM straight to YouTube without filling your drive",
    excerpt: "Cu OBS și un live „Nelistat”, fiecare sesiune ajunge direct pe YouTube ca video privat. Îți arătăm tot, pas cu pas, inclusiv varianta automată din aplicație.",
    excerpt_en: "With OBS and an “Unlisted” live, every session lands on YouTube as a private video. Here's everything, step by step, including the automatic setup in the app.",
    body: `Înregistrările FiveM ocupă repede zeci de GB. Există o variantă mai simplă: transmiți un **live nelistat** (Unlisted) pe YouTube. Nu apare pe canal, nu-l vede nimeni fără link, iar la final YouTube îl salvează automat ca video. Tu nu mai scrii nimic pe disc.

> Sfat: în CONSTA Optimise, pagina **OBS / YouTube** face pașii 3–5 automat, cu un singur click.

## 1. Ce îți trebuie
- Un cont Google cu un canal de YouTube (îl creezi gratuit din YouTube → poza de profil → „Creează un canal”).
- **OBS Studio**, gratuit, de pe obsproject.com (sau din pagina Aplicații gaming din CONSTA).
- Un upload de cel puțin 6 Mbps. Îl verifici din pagina Rețea și internet a aplicației.

## 2. Activează live-ul pe YouTube (o singură dată)
1. Intră pe youtube.com/verify și verifică-ți canalul cu un cod primit prin SMS.
2. Pe YouTube apasă **Creează → Transmite live**. Dacă îți cere, apasă **Activează**.
3. **Aștepți până la 24 de ore.** E normal și se întâmplă doar prima dată. După aceea intri live oricând, instant.

![Camera de control live din YouTube Studio. Jos-dreapta: „Setează arhiva live la Nelistat după sfârșitul streamului”](/guides/youtube-control-live.jpg)

> Sfat de siguranță: în Camera de control live, pornește **„Setează arhiva live la «Nelistat» după sfârșitul streamului”**. Chiar dacă uiți să alegi Unlisted, video-ul salvat devine nelistat.

## 3. Pregătește scena în OBS
O singură scenă e de ajuns. Adaugă în ea (butonul **+** de sub Sources):
- **Game Capture** → Mode: *Capture specific window* → alege fereastra FiveM.
- **Application Audio Capture** pentru FiveM, ca jocul să aibă canalul lui în mixer.
- **Application Audio Capture** pentru Discord, dacă vrei să se audă prietenii.
- **Audio Input Capture** pentru microfon.

![OBS cu scena de joc: jocul în previzualizare, sursele în stânga și mixerul audio jos](/guides/obs-principal.jpg)

La Game Capture, alege **Window Match Priority: „Match window class”**. Numele executabilului FiveM se schimbă la fiecare build (ex.: \`FiveM_b3889_GTAProcess.exe\`), iar clasa ferestrei rămâne mereu aceeași, deci OBS găsește jocul și după un update.

![Proprietățile Game Capture: Mode, Window și Window Match Priority](/guides/obs-game-capture.jpg)

![Application Audio Capture pentru joc: aceeași fereastră, ca sunetul FiveM să aibă canalul lui](/guides/obs-audio-joc.jpg)

> Sfat: nu lăsa și „Desktop Audio” pornit dacă ai deja jocul și Discord-ul separat: s-ar auzi de două ori.

## 4. Filtrele pentru microfon
Click dreapta pe microfon → **Filters** și adaugă, în ordinea asta:
1. **Noise Suppression** → *RNNoise*: taie ventilatorul și tastatura.
2. **Expander** (sau Noise Gate): liniște când nu vorbești; Expander-ul nu taie vocea brusc.
3. **Compressor**: vocea la același volum, fie că șoptești, fie că strigi.
4. **Limiter**: nu mai sparge sunetul la țipete.

![Filtrele microfonului: Noise Suppression, Expander, Compressor, Limiter](/guides/obs-filtre-microfon.jpg)

## 5. Setările de calitate
În **Settings → Output**, modul **Simple**:
- **Video Encoder:** *Hardware (NVENC, H.264)* pe NVIDIA, *AMD HW* pe AMD sau *QuickSync* pe Intel. Codarea se face pe placa video, deci aproape nu pierzi FPS.
- **Encoder Preset:** *P5: Slow (Good Quality)*.
- **Video Bitrate:** cam 65% din upload-ul tău, maxim 9.000 kbps. La 10 Mbps upload pui 6.000.
- **Audio Bitrate:** 160.

![Settings → Output în modul Simple](/guides/obs-output.jpg)

În **Settings → Video:** rezoluția de ieșire **1920×1080** și **60 FPS** dacă ai internet bun.

![Settings → Video: 1920×1080 la 60 FPS](/guides/obs-video-1080p60.jpg)

Cu internet sub 8 Mbps upload, alege **1280×720** la 60 FPS: imaginea rămâne fluidă, doar mai puțin detaliată.

![Varianta pentru internet mai slab: 1280×720 la 60 FPS](/guides/obs-video-720p60.jpg)

## 6. Conectează contul YouTube în OBS
**Settings → Stream → Service: YouTube - RTMPS → Connect Account (recommended)**, alegi contul canalului și apeși OK. Nu mai ai nevoie de cheie de stream.

![Settings → Stream cu YouTube - RTMPS și butonul Connect Account](/guides/obs-stream-youtube.jpg)

## 7. Înregistrează
1. În OBS apasă **Manage Broadcast**.
2. Pune un titlu și la **Privacy** alege **Unlisted**. Bifează „Remember these settings” ca să nu mai alegi data viitoare.
3. Apasă **Create broadcast and start streaming** și intră în FiveM.
4. La final apeși **Stop Streaming**.

![Manage Broadcast cu Privacy: Unlisted](/guides/obs-manage-broadcast.jpg)

Video-ul apare în câteva minute în **YouTube Studio → Conținut → Live**. De acolo îl descarci, îi copiezi link-ul sau îl ștergi.

---

## Bine de știut
- YouTube salvează automat doar transmisiunile **sub 12 ore**. La sesiuni foarte lungi, oprește și pornește din nou.
- Dacă îți cade internetul, bucata respectivă lipsește din video.
- Calitatea e foarte bună pentru FiveM, dar puțin sub o înregistrare pe disc, pentru că YouTube recomprimă video-ul.`,
  },
  {
    slug: "primul-live-pe-kick-obs", category: "obs", featured: 0, cover_key: "guides/cover-live.jpg",
    title: "Primul tău live pe Kick cu OBS, pas cu pas",
    title_en: "Your first Kick live stream with OBS, step by step",
    excerpt: "Cheia de stream, setările recomandate de Kick (1080p60, 8.000 kbps) și cum pornești primul live fără să-ți expui contul.",
    excerpt_en: "Your stream key, Kick's recommended settings (1080p60, 8,000 kbps) and how to start your first live without exposing your account.",
    body: `Kick e cea mai simplă platformă pe care să începi: nu cere un număr minim de urmăritori și nici așteptare. Ai nevoie doar de cont, OBS și o cheie de stream.

> Sfat: dacă ai deja OBS pregătit pentru înregistrare (scena de joc, microfonul cu filtre), folosești aceeași scenă. Schimbi doar destinația și calitatea.

## 1. Ia adresa și cheia de stream
1. Pe **kick.com**, logat, apasă pe poza de profil → **Creator Dashboard**.
2. În stânga: **Settings → Stream URL & Key**.
3. Apeși butonul de copiere la **Stream URL**, apoi la **Stream Key**.

![Panoul Kick: Stream URL, Stream Key și setările recomandate de Kick](/guides/kick-cheie.jpg)

> Cheia de stream e ca o parolă: cine o are poate transmite pe canalul tău. Nu o arăta pe ecran, în capturi sau pe Discord. Dacă a scăpat, apasă **Reset** și pune-o pe cea nouă în OBS.

## 2. Pune-le în OBS
**Settings → Stream → Service: Custom...** Lipești adresa la **Server** și cheia la **Stream Key**, apoi OK. Lasă „Multitrack Video” nebifat.

![Settings → Stream cu Custom: aici se lipesc adresa și cheia de la Kick](/guides/obs-stream-kick.jpg)

## 3. Calitatea recomandată de Kick
Kick își afișează chiar el setările, sub cheie: **1920×1080, 60 FPS, CBR, 8.000 kbps, keyframe la 2 secunde**. În OBS:
- **Settings → Output** (modul Simple): Video Bitrate **8000**, encoder pe placa video (NVENC / AMD / QuickSync), Audio Bitrate **160**.
- **Settings → Video:** **1920×1080** și **60 FPS**.

![Settings → Output în modul Simple](/guides/obs-output.jpg)

Nu ai 12 Mbps upload? Scade bitrate-ul la 6.000 și rezoluția la 1280×720. Peste limitele Kick (rezoluție mai mare de 1080p, FPS peste 60 sau bitrate prea mare), conexiunea e refuzată.

> Sfat: sub setări, Kick are și **Download OBS profile**: un profil OBS gata făcut, pe care îl imporți din **Profile → Import**.

## 4. Pornește live-ul
1. În OBS apasă **Start Streaming**.
2. În **Creator Dashboard → Stream** pui titlul, categoria (ex.: Grand Theft Auto V) și verifici că imaginea apare.
3. Te uiți câteva secunde de pe telefon, ca spectator, să verifici sunetul.

## Bot de chat
Pentru comenzi, mesaje automate și moderare pe Kick merg **StreamElements**, **BotRix** sau **Streamlabs Cloudbot** (Nightbot nu merge pe Kick). După ce activezi botul pe site-ul lui, îl faci moderator scriind în chatul tău Kick, de exemplu: \`/mod @StreamElements\`.`,
  },
  {
    slug: "fivem-fps-mic-sacadat", category: "fivem", featured: 0, cover_key: "guides/cover-fivem.jpg",
    title: "FiveM cu FPS mic sau sacadat? Cauzele cele mai des întâlnite",
    title_en: "Low or stuttering FPS in FiveM? The most common causes",
    excerpt: "De ce FiveM merge mai greu decât GTA Online pe același PC și ce poți face concret: memorie, cache, setări grafice, Windows și drivere.",
    excerpt_en: "Why FiveM runs worse than GTA Online on the same PC, and what you can actually do: memory, cache, graphics settings, Windows and drivers.",
    body: `FiveM încarcă mașini, hărți și haine custom de pe fiecare server. De aceea același PC poate merge excelent în GTA Online și sacadat pe un server de roleplay aglomerat. Vestea bună: majoritatea cauzelor se pot rezolva.

## Sacadări, nu doar FPS mic
Cel mai enervant nu e FPS-ul mic constant, ci căderile bruște (de la 120 la 40 când mergi cu mașina). Ele apar de obicei când jocul **așteaptă după memorie sau disc** ca să încarce resursele noi din jur.

## 1. Memoria RAM
Cu 8 GB, FiveM plus Discord și un browser umplu rapid memoria, iar Windows începe să folosească discul. 16 GB e minimul confortabil pentru servere mari.
- Închide browserul și aplicațiile grele înainte să intri.
- Verifică în **Senzori live** cât RAM e ocupat în joc.

## 2. Cache-ul FiveM
Cache-ul stricat poate da texturi lipsă sau blocaje. Curăță întâi **cache-ul de date** și **crash-urile vechi**.

> Sfat: cache-ul serverelor (server-cache) se descarcă din nou greu la următoarea intrare. Curăță-l doar dacă un anumit server îți dă probleme.

## 3. Setările grafice care contează
- **Population Density / Variety:** încarcă mult procesorul. Scade-le spre jumătate.
- **Extended Distance Scaling:** cel mai mare impact pe servere cu hărți custom.
- **MSAA:** foarte scump. Folosește FXAA sau DLSS/FSR, dacă ai.
- **Grass Quality:** ține-l pe Normal sau High, nu Ultra.

## 4. Windows și drivere
- Plan de energie **Ultimate / High performance** în timp ce joci.
- Driver video la zi, de pe site-ul NVIDIA, AMD sau Intel.
- Fără programe de „boost” care rulează în paralel și se bat între ele.

## 5. Măsoară, nu ghici
Fă același traseu, pe același server, înainte și după fiecare schimbare, și păstrează doar ce ajută. Pagina **Benchmark FPS** din aplicație îți arată media și **1% low**, adică exact sacadările.`,
  },
  {
    slug: "cum-activezi-licenta", category: "app", featured: 0,
    title: "Cum îți activezi licența CONSTA Optimise, pas cu pas",
    title_en: "How to activate your CONSTA Optimise license, step by step",
    excerpt: "De la crearea contului până la primul boost: cont, perioada de probă, cumpărare pe Discord și autentificarea în aplicație.",
    excerpt_en: "From creating your account to your first boost: account, free trial, buying on Discord and signing in to the app.",
    body: `Licența e legată de **contul tău de pe site**, nu de un cod pe care trebuie să-l păstrezi. Te autentifici în aplicație cu același email și aceeași parolă, iar licența apare singură.

## 1. Creează-ți contul
Apasă **Creează cont** sus, pe site. Ai nevoie doar de email și o parolă.

## 2. Încearcă gratuit 3 zile
Din **Contul meu** apasă **Pornește perioada de probă**. Ai toate funcțiile, pe un calculator, fără card.

## 3. Cumpără un pachet
Pe pagina **Prețuri** alegi pachetul și apeși **Cumpără pe Discord**. Intri pe serverul CONSTA, deschizi un ticket 🛒 și spui pachetul ales și emailul contului. După plată, licența se activează pe contul tău.

> Sfat: dacă ai un cod de la un giveaway, îl introduci în **Contul meu → Ai un cod?**.

## 4. Descarcă și autentifică-te
1. Din **Contul meu** descarci aplicația.
2. O instalezi și te autentifici cu emailul și parola contului.
3. Gata. Aplicația funcționează și offline până la 14 zile, apoi se sincronizează singură.

## 5. Conectează Discord-ul
Din **Contul meu → Conectează Discord** primești automat rolul **Supporter** pe server cât timp ai licență activă, iar poza de profil apare și în aplicație.`,
  },
];
async function seedPosts() {
  try {
    const [{ c }] = await db`SELECT COUNT(*) AS c FROM posts`;
    if (num(c) > 0) return;
    let i = 0;
    for (const p of SEED_POSTS) await db`INSERT INTO posts ${db({ id: rid(10).toLowerCase(), cover_key: null, ...p, body_en: null, published: 1, created: now() - (i++) * 60000, updated: now(), author: "consta" })}`;
  } catch (e) { console.error("seed posts:", e); }
}
await seedPosts();
// ghidurile adăugate ulterior în SEED_POSTS se adaugă și dacă există deja alte ghiduri
try {
  for (const p of [...SEED_POSTS, ...GHIDURI] as any[]) {
    const [ex] = await db`SELECT id FROM posts WHERE slug = ${p.slug}`;
    if (!ex) await db`INSERT INTO posts ${db({ id: rid(10).toLowerCase(), cover_key: null, ...p, body_en: null, published: p.published ?? 1, created: now(), updated: now(), author: "consta" })}`;
  }
} catch (e) { console.error("seed new posts:", e); }
// coperțile noi pentru ghidurile de bază; o copertă încărcată din Administrare (în bucket) rămâne neatinsă
try {
  for (const [slug, key] of [["inregistrare-fivem-youtube-obs", "guides/cover-obs.jpg"], ["primul-live-pe-kick-obs", "guides/cover-live.jpg"], ["fivem-fps-mic-sacadat", "guides/cover-fivem.jpg"], ["teme-si-scene-live", "guides/cover-teme.jpg"]])
    await db`UPDATE posts SET cover_key = ${key} WHERE slug = ${slug} AND (cover_key IS NULL OR cover_key LIKE 'guides/%')`;
} catch (e) { console.error("covers:", e); }

console.log("CONSTA-Optimise server pornit", PG ? "(Postgres)" : "(SQLite dev)", s3 ? "+ bucket" : "");
