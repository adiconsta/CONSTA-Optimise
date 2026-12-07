// =====================================================================
//  CONSTA Bot – tickete, giveaway-uri, anunțuri și licențe, legat de site.
//  Rulează pe Railway (Bun). Variabile: DISCORD_TOKEN, DATABASE_URL,
//  SITE_URL, BOT_API_KEY (aceeași cheie ca pe serviciul web), GUILD_ID (opțional).
// =====================================================================
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, ChatInputCommandInteraction, Client, EmbedBuilder,
  Events, GatewayIntentBits, GuildMember, ModalBuilder, PermissionFlagsBits, REST, Routes, SlashCommandBuilder, StringSelectMenuBuilder,
  TextChannel, TextInputBuilder, TextInputStyle, type Interaction,
} from "discord.js";
import { SQL } from "bun";

const E = Bun.env;
const SITE = (E.SITE_URL || "https://web-production-be439002.up.railway.app").replace(/\/$/, "");
const BLUE = 0x0a84ff, GREEN = 0x30d158, RED = 0xff453a, YELLOW = 0xffd60a, PURPLE = 0x5e5ce6;
const db = new SQL(E.DATABASE_URL || "sqlite://bot.sqlite");

await db`CREATE TABLE IF NOT EXISTS bot_config(k TEXT PRIMARY KEY, v TEXT NOT NULL)`;
await db`CREATE TABLE IF NOT EXISTS bot_tickets(channel_id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, user_id TEXT NOT NULL, type TEXT NOT NULL, num INTEGER NOT NULL, email TEXT, opened BIGINT NOT NULL, claimed_by TEXT, closed BIGINT)`;
await db`CREATE TABLE IF NOT EXISTS bot_giveaways(message_id TEXT PRIMARY KEY, channel_id TEXT NOT NULL, guild_id TEXT NOT NULL, prize TEXT NOT NULL, winners INTEGER NOT NULL, ends BIGINT NOT NULL, ended INTEGER NOT NULL DEFAULT 0, entrants TEXT NOT NULL DEFAULT '[]', code_days INTEGER NOT NULL DEFAULT -1, host TEXT)`;

const cfg = async (k: string) => (await db`SELECT v FROM bot_config WHERE k = ${k}`)[0]?.v as string | undefined;
const setCfg = async (k: string, v: string) => { await db`DELETE FROM bot_config WHERE k = ${k}`; await db`INSERT INTO bot_config ${db({ k, v })}`; };

// ---------------- API site ----------------
async function site(path: string, body: any): Promise<any> {
  if (!E.BOT_API_KEY) throw new Error("BOT_API_KEY lipsește");
  const r = await fetch(SITE + path, { method: "POST", headers: { authorization: "Bearer " + E.BOT_API_KEY, "content-type": "application/json" }, body: JSON.stringify(body) });
  return r.json();
}

// ---------------- tipurile de tickete ----------------
const TYPES: Record<string, { label: string; emoji: string; desc: string; color: number; prefix: string }> = {
  buy: { label: "Cumpărare licență", emoji: "🛒", desc: "Vreau să cumpăr sau să prelungesc o licență", color: GREEN, prefix: "cumparare" },
  bug: { label: "Problemă / bug", emoji: "🐞", desc: "Ceva nu merge în aplicație sau pe site", color: RED, prefix: "bug" },
  account: { label: "Cont și licență", emoji: "🔑", desc: "Parolă uitată, PC nou, licența nu merge", color: BLUE, prefix: "cont" },
  idea: { label: "Sugestie", emoji: "💡", desc: "O idee pentru aplicație", color: YELLOW, prefix: "sugestie" },
  other: { label: "Altă întrebare", emoji: "❓", desc: "Orice altceva", color: PURPLE, prefix: "intrebare" },
};

const PRICES = "**1 lună** — 4,99 €\n**3 luni** — 10,99 € *(cel mai ales)*\n**Pe viață** — 29,99 € *(ofertă de lansare: 19,99 €)*";

// ---------------- comenzile ----------------
const commands = [
  new SlashCommandBuilder().setName("setup-tickete").setDescription("Publică panoul de tickete și configurează sistemul")
    .addChannelOption(o => o.setName("canal").setDescription("Canalul unde apare panoul (ex. #ticket-support)").addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addRoleOption(o => o.setName("rol_staff").setDescription("Rolul care vede și răspunde la tickete").setRequired(true))
    .addChannelOption(o => o.setName("canal_loguri").setDescription("Unde se trimit transcrierile ticketelor închise").addChannelTypes(ChannelType.GuildText).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("anunt").setDescription("Trimite un anunț frumos")
    .addStringOption(o => o.setName("titlu").setDescription("Titlul anunțului").setRequired(true))
    .addStringOption(o => o.setName("mesaj").setDescription("Textul (folosește \\n pentru rând nou)").setRequired(true))
    .addChannelOption(o => o.setName("canal").setDescription("Canalul (implicit cel curent)").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addStringOption(o => o.setName("ping").setDescription("Cine e notificat").addChoices({ name: "@everyone", value: "everyone" }, { name: "@here", value: "here" }, { name: "Nimeni", value: "none" }))
    .addStringOption(o => o.setName("imagine").setDescription("Link către o imagine (opțional)"))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("giveaway").setDescription("Giveaway-uri")
    .addSubcommand(s => s.setName("start").setDescription("Pornește un giveaway")
      .addStringOption(o => o.setName("premiu").setDescription("Ce se câștigă (ex. Licență 1 lună)").setRequired(true))
      .addStringOption(o => o.setName("durata").setDescription("Ex: 30m, 12h, 2d").setRequired(true))
      .addIntegerOption(o => o.setName("castigatori").setDescription("Numărul de câștigători").setMinValue(1).setMaxValue(20))
      .addIntegerOption(o => o.setName("licenta_zile").setDescription("Generează automat coduri de licență (0 = pe viață) și le trimite câștigătorilor").setMinValue(0).setMaxValue(3650))
      .addChannelOption(o => o.setName("canal").setDescription("Canalul (implicit cel curent)").addChannelTypes(ChannelType.GuildText)))
    .addSubcommand(s => s.setName("end").setDescription("Încheie acum un giveaway").addStringOption(o => o.setName("mesaj_id").setDescription("ID-ul mesajului giveaway-ului").setRequired(true)))
    .addSubcommand(s => s.setName("reroll").setDescription("Alege alt câștigător").addStringOption(o => o.setName("mesaj_id").setDescription("ID-ul mesajului giveaway-ului").setRequired(true)))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("licenta").setDescription("Licențe CONSTA Optimise (staff)")
    .addSubcommand(s => s.setName("info").setDescription("Starea contului de pe site").addStringOption(o => o.setName("email").setDescription("Emailul contului").setRequired(true)))
    .addSubcommand(s => s.setName("acorda").setDescription("Activează o licență pe cont")
      .addStringOption(o => o.setName("email").setDescription("Emailul contului").setRequired(true))
      .addStringOption(o => o.setName("plan").setDescription("Pachetul").setRequired(true).addChoices({ name: "1 lună", value: "m1" }, { name: "3 luni", value: "m3" }, { name: "Pe viață", value: "life" }))
      .addUserOption(o => o.setName("client").setDescription("Membrul de Discord (primește confirmare în privat)")))
    .addSubcommand(s => s.setName("cod").setDescription("Generează coduri de licență")
      .addIntegerOption(o => o.setName("zile").setDescription("Zile (0 = pe viață)").setRequired(true).setMinValue(0))
      .addIntegerOption(o => o.setName("bucati").setDescription("Câte coduri").setMinValue(1).setMaxValue(25)))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("preturi").setDescription("Arată pachetele și prețurile"),
  new SlashCommandBuilder().setName("setup-server").setDescription("Creează automat gradele, categoriile, canalele și permisiunile serverului")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName("conecteaza").setDescription("Conectează-ți contul CONSTA Optimise ca să primești rolul de Supporter"),
  new SlashCommandBuilder().setName("sync").setDescription("Actualizează acum rolurile Supporter").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
].map(c => c.toJSON());

// ---------------- client ----------------
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent] });
const GUILD = E.GUILD_ID || "1578947043777446040";

client.once(Events.ClientReady, async c => {
  console.log(`CONSTA Bot conectat ca ${c.user.tag}`);
  const rest = new REST().setToken(E.DISCORD_TOKEN!);
  await rest.put(Routes.applicationGuildCommands(c.user.id, GUILD), { body: commands });
  c.user.setActivity("ticketele CONSTA", { type: 3 });
  setInterval(() => checkGiveaways().catch(e => console.error(e)), 15000);
  setInterval(() => syncRoles().catch(e => console.error("sync:", e)), 120000);
  setInterval(() => checkRelease().catch(e => console.error("release:", e)), 120000);
  setTimeout(() => { renameRoles().catch(e => console.error("rename:", e)); syncRoles().catch(() => {}); checkRelease().catch(() => {}); ensureInvite().catch(e => console.error("invite:", e)); }, 8000);
});

const isStaff = async (m: GuildMember | null) => {
  if (!m) return false;
  if (m.permissions.has(PermissionFlagsBits.ManageGuild)) return true;
  const roles: string[] = JSON.parse((await cfg(`staffroles:${m.guild.id}`)) || "[]");
  const role = await cfg(`staff:${m.guild.id}`);
  if (role) roles.push(role);
  return roles.some(r => m.roles.cache.has(r));
};

const brand = (e: EmbedBuilder) => e.setFooter({ text: "CONSTA Optimise", iconURL: SITE + "/og.png" }).setTimestamp();

// =====================================================================
client.on(Events.InteractionCreate, async (i: Interaction) => {
  try {
    if (i.isChatInputCommand()) return await onCommand(i);
    if (i.isStringSelectMenu() && i.customId === "ticket:type") {
      const type = i.values[0];
      const modal = new ModalBuilder().setCustomId(`ticket:open:${type}`).setTitle(`${TYPES[type].emoji} ${TYPES[type].label}`);
      const email = new TextInputBuilder().setCustomId("email").setLabel("Emailul contului de pe site").setStyle(TextInputStyle.Short).setRequired(type === "buy" || type === "account").setMaxLength(120).setPlaceholder("nume@exemplu.ro");
      const det = new TextInputBuilder().setCustomId("details").setLabel(type === "buy" ? "Ce pachet vrei? (1 lună / 3 luni / pe viață)" : type === "bug" ? "Ce s-a întâmplat? Ce versiune ai?" : "Descrie pe scurt").setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1500);
      modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(email), new ActionRowBuilder<TextInputBuilder>().addComponents(det));
      await i.showModal(modal);
      // resetează meniul, ca același tip să poată fi ales din nou
      await i.message.edit({ components: i.message.components }).catch(() => {});
      return;
    }
    if (i.isModalSubmit() && i.customId.startsWith("ticket:open:")) return await openTicket(i, i.customId.split(":")[2]);
    if (i.isModalSubmit() && i.customId === "ticket:closereason") return await closeTicket(i, i.fields.getTextInputValue("reason"));
    if (i.isButton()) {
      if (i.customId === "ticket:claim") return await claimTicket(i);
      if (i.customId === "ticket:close") {
        const m = new ModalBuilder().setCustomId("ticket:closereason").setTitle("Închide ticketul");
        m.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId("reason").setLabel("Motiv (opțional)").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(200)));
        return await i.showModal(m);
      }
      if (i.customId === "ticket:paid") {
        const staff = await cfg(`staff:${i.guildId}`);
        return await i.reply({ content: `${staff ? `<@&${staff}>` : "Staff"} — clientul spune că a plătit. Verificați și activați cu \`/licenta acorda\`.`, allowedMentions: { roles: staff ? [staff] : [] } });
      }
      if (i.customId === "gw:join") return await joinGiveaway(i);
      if (i.customId.startsWith("selfrole:")) {
        const id = await cfg(`role:${i.customId.split(":")[1]}`);
        const m = i.member as GuildMember;
        if (!id || !m) return i.reply({ content: "Gradul nu e configurat.", ephemeral: true });
        if (m.roles.cache.has(id)) { await m.roles.remove(id); return i.reply({ content: `Nu mai primești notificări <@&${id}>.`, ephemeral: true }); }
        await m.roles.add(id); return i.reply({ content: `Gata! Primești notificări <@&${id}>.`, ephemeral: true });
      }
    }
  } catch (e: any) {
    console.error(e);
    if (i.isRepliable() && !i.replied && !i.deferred) await i.reply({ content: "A apărut o eroare: " + (e?.message || e), ephemeral: true }).catch(() => {});
  }
});

// =====================================================================
async function onCommand(i: ChatInputCommandInteraction) {
  const sub = i.options.getSubcommand(false);
  switch (i.commandName) {
    case "setup-tickete": {
      const ch = i.options.getChannel("canal", true) as TextChannel, role = i.options.getRole("rol_staff", true), logs = i.options.getChannel("canal_loguri", true);
      await setCfg(`staff:${i.guildId}`, role.id); await setCfg(`logs:${i.guildId}`, logs.id); await setCfg(`panel:${i.guildId}`, ch.id);
      await ch.send(ticketPanel());
      return i.reply({ content: `Panoul de tickete a fost publicat în ${ch}. Staff: ${role}, loguri: ${logs}.`, ephemeral: true });
    }
    case "anunt": {
      const ch = (i.options.getChannel("canal") ?? i.channel) as TextChannel;
      const ping = i.options.getString("ping") ?? "none", img = i.options.getString("imagine");
      const e = brand(new EmbedBuilder().setColor(BLUE).setTitle(i.options.getString("titlu", true)).setDescription(i.options.getString("mesaj", true).replace(/\\n/g, "\n")).setAuthor({ name: i.user.username, iconURL: i.user.displayAvatarURL() }));
      if (img && /^https?:\/\//.test(img)) e.setImage(img);
      await ch.send({ content: ping === "everyone" ? "@everyone" : ping === "here" ? "@here" : undefined, embeds: [e], allowedMentions: { parse: ping === "none" ? [] : ["everyone"] } });
      return i.reply({ content: `Anunțul a fost trimis în ${ch}.`, ephemeral: true });
    }
    case "giveaway": {
      if (sub === "start") return startGiveaway(i);
      const id = i.options.getString("mesaj_id", true);
      const [g] = await db`SELECT * FROM bot_giveaways WHERE message_id = ${id}`;
      if (!g) return i.reply({ content: "Nu găsesc giveaway-ul.", ephemeral: true });
      if (sub === "end") { await endGiveaway(g); return i.reply({ content: "Giveaway încheiat.", ephemeral: true }); }
      if (sub === "reroll") { await endGiveaway(g, true); return i.reply({ content: "Am ales din nou.", ephemeral: true }); }
      return;
    }
    case "licenta": {
      if (!(await isStaff(i.member as GuildMember))) return i.reply({ content: "Doar staff-ul poate folosi comanda.", ephemeral: true });
      await i.deferReply({ ephemeral: sub !== "acorda" });
      if (sub === "info") {
        const r = await site("/api/bot/user", { email: i.options.getString("email", true) });
        if (!r.exists) return i.editReply("❌ Nu există niciun cont cu acest email pe site.");
        const color = r.state === "active" ? GREEN : r.state === "none" ? YELLOW : RED;
        return i.editReply({ embeds: [brand(new EmbedBuilder().setColor(color).setTitle(r.email).addFields(
          { name: "Licență", value: String(r.label), inline: true }, { name: "Stare", value: String(r.state), inline: true },
          { name: "Calculatoare", value: `${r.devices}/${r.maxDevices || "—"}`, inline: true },
          { name: "Cont creat", value: `<t:${Math.floor(r.created / 1000)}:D>`, inline: true }))] });
      }
      if (sub === "acorda") {
        const email = i.options.getString("email", true), plan = i.options.getString("plan", true), who = i.options.getUser("client");
        const r = await site("/api/bot/grant", { email, plan, staff: i.user.username });
        if (r.error === "nouser") return i.editReply("❌ Nu există niciun cont cu acest email. Clientul trebuie să-și facă întâi cont pe site.");
        if (!r.ok) return i.editReply("❌ Eroare: " + JSON.stringify(r));
        const e = brand(new EmbedBuilder().setColor(GREEN).setTitle("✅ Licență activată").setDescription(`Contul **${r.email}** are acum: **${r.label}**.\n\nDescarcă aplicația din [contul tău](${SITE}/account) și autentifică-te cu emailul și parola de pe site.`));
        if (who) await who.send({ embeds: [e] }).catch(() => {});
        const [t] = await db`SELECT * FROM bot_tickets WHERE channel_id = ${i.channelId}`;
        return i.editReply({ content: who ? `${who}` : t ? `<@${t.user_id}>` : undefined, embeds: [e] });
      }
      if (sub === "cod") {
        const r = await site("/api/bot/code", { days: i.options.getInteger("zile", true), count: i.options.getInteger("bucati") ?? 1, note: "Discord · " + i.user.username });
        return i.editReply("Coduri generate (se folosesc în contul de pe site, la „Ai un cod?”):\n" + (r.codes || []).map((c: string) => "`" + c + "`").join("\n"));
      }
      return;
    }
    case "setup-server": {
      await i.deferReply({ ephemeral: true });
      const report = await setupServer(i.guild!);
      return i.editReply(report);
    }
    case "conecteaza": {
      return i.reply({ ephemeral: true, embeds: [brand(new EmbedBuilder().setColor(PURPLE).setTitle("🔗 Conectează-ți contul")
        .setDescription(`1. Intră în [contul tău de pe site](${SITE}/account#discord)\n2. Apasă **Conectează Discord** și autorizează\n3. În câteva minute primești automat rolul **⭐ Supporter** (sau **💎 Lifetime Supporter**) cât timp ai licență activă.\n\nPoți apăsa și din aplicație: **Contul meu → Conectează Discord**.`))] });
    }
    case "sync": {
      await i.deferReply({ ephemeral: true });
      const n = await syncRoles();
      return i.editReply(`Gradele au fost sincronizate (${n} conturi conectate).`);
    }
    case "preturi": {
      return i.reply({ embeds: [brand(new EmbedBuilder().setColor(BLUE).setTitle("💎 CONSTA Optimise — prețuri").setURL(SITE + "/preturi")
        .setDescription(`Un singur pachet, toate funcțiile. Alegi doar pentru cât timp.\n\n${PRICES}\n\n🎁 Încearcă gratuit 3 zile din [contul tău](${SITE}/account).\nPentru cumpărare deschide un ticket **🛒 Cumpărare licență**.`))] });
    }
  }
}

// =====================================================================
//  TICKETE
// =====================================================================
async function openTicket(i: any, type: string) {
  const t = TYPES[type]; if (!t || !i.guild) return;
  const open = await db`SELECT channel_id FROM bot_tickets WHERE guild_id = ${i.guildId} AND user_id = ${i.user.id} AND closed IS NULL`;
  for (const o of open) if (i.guild.channels.cache.has(o.channel_id)) return i.reply({ content: `Ai deja un ticket deschis: <#${o.channel_id}>`, ephemeral: true });
  await i.deferReply({ ephemeral: true });
  const staff = await cfg(`staff:${i.guildId}`);
  // categoria „Tickete” (o creăm dacă nu există)
  let cat = i.guild.channels.cache.find((c: any) => c.type === ChannelType.GuildCategory && c.name.toLowerCase().includes("tickete"));
  if (!cat) cat = await i.guild.channels.create({ name: "🎫 Tickete", type: ChannelType.GuildCategory });
  const [{ n }] = await db`SELECT COUNT(*) AS n FROM bot_tickets WHERE guild_id = ${i.guildId}`;
  const num = Number(n) + 1;
  const ch: TextChannel = await i.guild.channels.create({
    name: `${t.prefix}-${String(num).padStart(4, "0")}`, type: ChannelType.GuildText, parent: cat.id, topic: `Ticket ${t.label} · ${i.user.tag} · ${i.user.id}`,
    permissionOverwrites: [
      { id: i.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: i.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.EmbedLinks] },
      { id: client.user!.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.AttachFiles] },
      ...[...new Set([staff, ...JSON.parse((await cfg(`staffroles:${i.guildId}`)) || "[]")].filter(Boolean))].map((id: string) => ({ id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.ManageMessages] })),
    ],
  });
  const email = (i.fields.getTextInputValue("email") || "").trim(), details = i.fields.getTextInputValue("details");
  await db`INSERT INTO bot_tickets ${db({ channel_id: ch.id, guild_id: i.guildId, user_id: i.user.id, type, num, email: email || null, opened: Date.now(), claimed_by: null, closed: null })}`;

  const e = brand(new EmbedBuilder().setColor(t.color).setTitle(`${t.emoji} ${t.label} · #${String(num).padStart(4, "0")}`)
    .setDescription(`Salut ${i.user}! Un membru al echipei îți răspunde aici cât mai repede.\n\n**Detalii**\n${details}`)
    .addFields({ name: "Email cont", value: email || "—", inline: true }, { name: "Deschis de", value: `${i.user}`, inline: true }));
  // pentru cumpărare și cont: verificăm automat contul pe site
  if (email && (type === "buy" || type === "account")) {
    try {
      const r = await site("/api/bot/user", { email });
      e.addFields({ name: "Cont pe site", value: r.exists ? `✅ există · ${r.label} · ${r.devices}/${r.maxDevices || "—"} PC` : `❌ nu există — creează-l la ${SITE}/register`, inline: false });
    } catch { /* site indisponibil */ }
  }
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("ticket:claim").setLabel("Preia ticketul").setEmoji("🙋").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("ticket:close").setLabel("Închide").setEmoji("🔒").setStyle(ButtonStyle.Danger));
  if (type === "buy") row.addComponents(new ButtonBuilder().setCustomId("ticket:paid").setLabel("Am plătit").setEmoji("💸").setStyle(ButtonStyle.Success));
  await ch.send({ content: `${i.user}${staff ? ` <@&${staff}>` : ""}`, embeds: [e], components: [row], allowedMentions: { users: [i.user.id], roles: staff ? [staff] : [] } });
  if (type === "buy") await ch.send({ embeds: [brand(new EmbedBuilder().setColor(GREEN).setTitle("💎 Pachete").setDescription(`${PRICES}\n\nToate pachetele includ toate funcțiile. Spune-ne pachetul ales și metoda de plată; după confirmare, licența se activează pe contul tău.`))] });
  if (type === "bug") await ch.send({ content: "📸 Ca să rezolvăm mai repede: trimite o captură de ecran, versiunea aplicației (Setări → Actualizări) și, dacă poți, fișierul `errors.log` din folderul de date al aplicației (Setări → Deschide folderul de date)." });
  return i.editReply(`Ticketul tău a fost deschis: ${ch}`);
}

async function claimTicket(i: any) {
  if (!(await isStaff(i.member))) return i.reply({ content: "Doar staff-ul poate prelua tickete.", ephemeral: true });
  const [t] = await db`SELECT * FROM bot_tickets WHERE channel_id = ${i.channelId}`;
  if (!t) return i.reply({ content: "Nu e un ticket.", ephemeral: true });
  if (t.claimed_by) return i.reply({ content: `Ticketul e deja preluat de <@${t.claimed_by}>.`, ephemeral: true });
  await db`UPDATE bot_tickets SET claimed_by = ${i.user.id} WHERE channel_id = ${i.channelId}`;
  return i.reply({ embeds: [new EmbedBuilder().setColor(BLUE).setDescription(`🙋 ${i.user} a preluat ticketul și te ajută de acum.`)] });
}

async function closeTicket(i: any, reason: string) {
  const [t] = await db`SELECT * FROM bot_tickets WHERE channel_id = ${i.channelId}`;
  if (!t) return i.reply({ content: "Nu e un ticket.", ephemeral: true });
  if (i.user.id !== t.user_id && !(await isStaff(i.member))) return i.reply({ content: "Nu poți închide acest ticket.", ephemeral: true });
  await i.reply({ embeds: [new EmbedBuilder().setColor(RED).setDescription(`🔒 Ticketul se închide în 5 secunde${reason ? ` · Motiv: ${reason}` : ""}.`)] });
  await db`UPDATE bot_tickets SET closed = ${Date.now()} WHERE channel_id = ${i.channelId}`;
  const ch = i.channel as TextChannel;
  // transcriere text
  const msgs: any[] = []; let before: string | undefined;
  for (let k = 0; k < 10; k++) {
    const batch = await ch.messages.fetch({ limit: 100, before });
    if (batch.size === 0) break;
    msgs.push(...batch.values()); before = batch.last()!.id;
  }
  msgs.reverse();
  const tp = TYPES[t.type];
  const text = `Ticket #${String(t.num).padStart(4, "0")} · ${tp?.label} · deschis de ${t.user_id} · ${new Date(Number(t.opened)).toLocaleString("ro-RO")}\n` +
    `Închis de ${i.user.tag}${reason ? " · Motiv: " + reason : ""} · ${new Date().toLocaleString("ro-RO")}\n\n` +
    msgs.map(m => `[${new Date(m.createdTimestamp).toLocaleString("ro-RO")}] ${m.author.tag}: ${m.content}${m.embeds.length ? " [embed: " + (m.embeds[0].title || "") + "]" : ""}${m.attachments.size ? " [fișiere: " + [...m.attachments.values()].map((a: any) => a.url).join(", ") + "]" : ""}`).join("\n");
  const file = () => new AttachmentBuilder(Buffer.from(text, "utf8"), { name: `${ch.name}.txt` });
  const summary = brand(new EmbedBuilder().setColor(tp?.color ?? BLUE).setTitle(`🔒 ${ch.name} închis`).addFields(
    { name: "Client", value: `<@${t.user_id}>`, inline: true }, { name: "Preluat de", value: t.claimed_by ? `<@${t.claimed_by}>` : "—", inline: true },
    { name: "Închis de", value: `${i.user}`, inline: true }, { name: "Motiv", value: reason || "—", inline: false }));
  const logs = await cfg(`logs:${i.guildId}`);
  if (logs) { const lc = await i.guild.channels.fetch(logs).catch(() => null) as TextChannel | null; await lc?.send({ embeds: [summary], files: [file()] }).catch(() => {}); }
  const user = await client.users.fetch(t.user_id).catch(() => null);
  await user?.send({ content: "Mulțumim că ai contactat suportul CONSTA Optimise! Mai jos e conversația, pentru arhiva ta.", embeds: [summary], files: [file()] }).catch(() => {});
  setTimeout(() => ch.delete("Ticket închis").catch(() => {}), 5000);
}

// =====================================================================
//  GIVEAWAY-URI
// =====================================================================
const parseDuration = (s: string) => {
  const m = /^(\d+)\s*(m|min|h|o|d|z)$/i.exec(s.trim()); if (!m) return 0;
  const n = Number(m[1]), u = m[2].toLowerCase();
  return n * (u.startsWith("m") ? 60e3 : u === "h" || u === "o" ? 3600e3 : 86400e3);
};

const gwEmbed = (g: any, count: number) => brand(new EmbedBuilder().setColor(PURPLE).setTitle(`🎉 GIVEAWAY · ${g.prize}`)
  .setDescription(`Apasă **Participă** ca să intri în concurs!\n\n⏰ Se termină <t:${Math.floor(Number(g.ends) / 1000)}:R>\n🏆 Câștigători: **${g.winners}**\n👥 Participanți: **${count}**${Number(g.code_days) >= 0 ? `\n🔑 Câștigătorii primesc codul de licență în privat` : ""}`));

async function startGiveaway(i: ChatInputCommandInteraction) {
  const ms = parseDuration(i.options.getString("durata", true));
  if (!ms) return i.reply({ content: "Durată invalidă. Exemple: 30m, 12h, 2d", ephemeral: true });
  const ch = (i.options.getChannel("canal") ?? i.channel) as TextChannel;
  const g = { prize: i.options.getString("premiu", true), winners: i.options.getInteger("castigatori") ?? 1, ends: Date.now() + ms, code_days: i.options.getInteger("licenta_zile") ?? -1 };
  const msg = await ch.send({ embeds: [gwEmbed(g, 0)], components: [new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId("gw:join").setLabel("Participă").setEmoji("🎉").setStyle(ButtonStyle.Primary))] });
  await db`INSERT INTO bot_giveaways ${db({ message_id: msg.id, channel_id: ch.id, guild_id: i.guildId!, prize: g.prize, winners: g.winners, ends: g.ends, ended: 0, entrants: "[]", code_days: g.code_days, host: i.user.id })}`;
  return i.reply({ content: `Giveaway pornit în ${ch} (ID: \`${msg.id}\`).`, ephemeral: true });
}

async function joinGiveaway(i: any) {
  const [g] = await db`SELECT * FROM bot_giveaways WHERE message_id = ${i.message.id}`;
  if (!g || g.ended) return i.reply({ content: "Giveaway-ul s-a încheiat.", ephemeral: true });
  const list: string[] = JSON.parse(g.entrants);
  let text: string;
  if (list.includes(i.user.id)) { list.splice(list.indexOf(i.user.id), 1); text = "Ai ieșit din giveaway."; }
  else { list.push(i.user.id); text = "🎉 Ești înscris! Mult noroc!"; }
  await db`UPDATE bot_giveaways SET entrants = ${JSON.stringify(list)} WHERE message_id = ${g.message_id}`;
  await i.update({ embeds: [gwEmbed(g, list.length)] });
  return i.followUp({ content: text, ephemeral: true });
}

async function checkGiveaways() {
  const due = await db`SELECT * FROM bot_giveaways WHERE ended = 0 AND ends <= ${Date.now()}`;
  for (const g of due) await endGiveaway(g);
}

async function endGiveaway(g: any, reroll = false) {
  const ch = await client.channels.fetch(g.channel_id).catch(() => null) as TextChannel | null;
  const list: string[] = JSON.parse(g.entrants);
  const pool = [...list]; const winners: string[] = [];
  while (pool.length && winners.length < Number(g.winners)) winners.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  await db`UPDATE bot_giveaways SET ended = 1 WHERE message_id = ${g.message_id}`;
  if (!ch) return;
  const msg = await ch.messages.fetch(g.message_id).catch(() => null);
  const res = brand(new EmbedBuilder().setColor(winners.length ? GREEN : RED).setTitle(`🎉 GIVEAWAY ÎNCHEIAT · ${g.prize}`)
    .setDescription(winners.length ? `🏆 Câștigători: ${winners.map(w => `<@${w}>`).join(", ")}\n👥 Participanți: ${list.length}` : "Nimeni nu a participat."));
  if (msg && !reroll) await msg.edit({ embeds: [res], components: [] }).catch(() => {});
  if (!winners.length) return;
  await ch.send({ content: `${reroll ? "🔁 Reroll! " : ""}Felicitări ${winners.map(w => `<@${w}>`).join(", ")}! Ați câștigat **${g.prize}**!`, allowedMentions: { users: winners } });
  // coduri de licență trimise automat în privat
  if (Number(g.code_days) >= 0) {
    try {
      const r = await site("/api/bot/code", { days: Number(g.code_days), count: winners.length, note: "Giveaway · " + g.prize });
      for (let k = 0; k < winners.length; k++) {
        const u = await client.users.fetch(winners[k]).catch(() => null);
        await u?.send({ embeds: [brand(new EmbedBuilder().setColor(GREEN).setTitle(`🎁 Ai câștigat: ${g.prize}`)
          .setDescription(`Codul tău: \`${r.codes[k]}\`\n\n1. Fă-ți cont pe ${SITE}/register (dacă nu ai)\n2. În [contul tău](${SITE}/account), la **Ai un cod?**, introdu codul\n3. Descarcă aplicația și autentifică-te`))] }).catch(() => {});
      }
    } catch (e) { console.error("coduri giveaway:", e); }
  }
}

// =====================================================================
//  SETUP AUTOMAT: grade, categorii, canale, permisiuni
// =====================================================================
const P = PermissionFlagsBits;
const ROLES: { key: string; name: string; old?: string; color: number; perms: bigint[]; hoist: boolean; mention?: boolean }[] = [
  { key: "founder", name: "👑 Founder", old: "👑 Fondator", color: 0xffd60a, perms: [P.Administrator], hoist: true },
  { key: "mod", name: "🛡️ Moderator", old: "🛡️ Moderator", color: 0xff453a, perms: [P.ManageMessages, P.KickMembers, P.ModerateMembers, P.ManageNicknames, P.ViewAuditLog, P.MuteMembers, P.MoveMembers, P.ManageThreads], hoist: true },
  { key: "support", name: "🎧 Support", old: "🎧 Suport", color: 0x0a84ff, perms: [P.ManageMessages, P.ModerateMembers, P.MoveMembers], hoist: true },
  { key: "lifetime", name: "💎 Lifetime Supporter", old: "💎 Lifetime Supporter", color: 0xbf5af2, perms: [], hoist: true },
  { key: "supporter", name: "⭐ Supporter", old: "⭐ Susținător", color: 0x30d158, perms: [], hoist: true },
  { key: "member", name: "👤 Member", old: "👤 Membru", color: 0x8e8e93, perms: [], hoist: false },
  { key: "pingnews", name: "📢 Announcements", old: "📢 Anunțuri", color: 0, perms: [], hoist: false, mention: true },
  { key: "pinggw", name: "🎉 Giveaways", old: "🎉 Giveaway-uri", color: 0, perms: [], hoist: false, mention: true },
];
type Ch = { key: string; name: string; aliases?: string[]; type?: "text" | "voice"; ro?: boolean; staff?: boolean; topic?: string };
const LAYOUT: { name: string; staff?: boolean; channels: Ch[] }[] = [
  { name: "📌 INFORMAȚII", channels: [
    { key: "welcome", name: "👋・bun-venit", ro: true, topic: "Bine ai venit pe serverul CONSTA Optimise!" },
    { key: "rules", name: "📜・reguli", ro: true, topic: "Regulile serverului și notificările" },
    { key: "news", name: "📢・anunturi", aliases: ["news", "anunturi"], ro: true, topic: "Anunțuri oficiale" },
    { key: "changelog", name: "🆕・changelog", ro: true, topic: "Versiunile noi ale aplicației, anunțate automat" },
    { key: "prices", name: "💎・preturi", ro: true, topic: "Pachete și prețuri" },
  ] },
  { name: "💬 COMUNITATE", channels: [
    { key: "general", name: "💬・general-chat", aliases: ["general-chat", "general"] },
    { key: "setups", name: "🖥️・setup-uri", topic: "Arată-ți PC-ul și scorul CONSTA Bench" },
    { key: "fps", name: "📈・fps-benchmark", topic: "Rezultate înainte/după, rapoarte de sesiune" },
    { key: "ideas", name: "💡・sugestii", topic: "Idei pentru aplicație" },
    { key: "feedback", name: "⭐・feedback", aliases: ["feedback"] },
    { key: "giveaways", name: "🎉・giveaways", aliases: ["giveaways", "giveaway"], ro: true },
  ] },
  { name: "🎫 SUPORT", channels: [
    { key: "tickets", name: "🎫・ticket-support", aliases: ["ticket-support", "tickets"], ro: true, topic: "Deschide un ticket pentru cumpărare sau ajutor" },
    { key: "faq", name: "❓・intrebari-frecvente", ro: true },
  ] },
  { name: "🔒 STAFF", staff: true, channels: [
    { key: "staffchat", name: "🛡️・staff-chat" },
    { key: "ticketlogs", name: "📋・loguri-tickete" },
    { key: "joinleave", name: "👋・join-leave" },
    { key: "licenselogs", name: "🧾・loguri-licente" },
  ] },
  { name: "🔊 VOICE", channels: [
    { key: "vgeneral", name: "🔊・General Voice", aliases: ["general voice", "general"], type: "voice" },
    { key: "vgaming1", name: "🎮・Gaming 1", type: "voice" },
    { key: "vgaming2", name: "🎮・Gaming 2", type: "voice" },
    { key: "vstaff", name: "🔒・Staff", type: "voice", staff: true },
  ] },
];
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 -]/g, "").replace(/\s+/g, " ").trim().replace(/^-+|-+$/g, "");

/** Rolurile au nume în engleză: le redenumim pe cele vechi (în română), păstrând membrii și permisiunile. */
async function renameRoles() {
  const g = await client.guilds.fetch(GUILD).catch(() => null) as any; if (!g) return;
  await g.roles.fetch();
  for (const r of ROLES) {
    const saved = await cfg(`role:${r.key}`);
    const role = (saved && g.roles.cache.get(saved)) || (r.old && g.roles.cache.find((x: any) => x.name === r.old));
    if (role && role.name !== r.name && role.editable) { await role.setName(r.name, "CONSTA: roluri în engleză").catch(() => {}); await setCfg(`role:${r.key}`, role.id); }
  }
}

async function setupServer(g: any): Promise<string> {
  const log: string[] = [];
  await g.roles.fetch(); await g.channels.fetch();
  // ---- grade ----
  const ids: Record<string, string> = {};
  for (const r of ROLES) {
    const saved = await cfg(`role:${r.key}`);
    let role = (saved && g.roles.cache.get(saved)) || g.roles.cache.find((x: any) => x.name === r.name) || g.roles.cache.find((x: any) => norm(x.name) === norm(r.name))
      || (r.old && g.roles.cache.find((x: any) => x.name === r.old || norm(x.name) === norm(r.old!)));
    const perms = r.perms.reduce((a, b) => a | b, 0n);
    if (!role) { role = await g.roles.create({ name: r.name, colors: r.color ? { primaryColor: r.color } : undefined, permissions: perms, hoist: r.hoist, mentionable: !!r.mention, reason: "CONSTA setup" }); log.push(`+ grad ${r.name}`); }
    else await role.edit({ name: r.name, colors: r.color ? { primaryColor: r.color } : undefined, permissions: perms, hoist: r.hoist, mentionable: !!r.mention }).catch(() => {});
    ids[r.key] = role.id;
    await setCfg(`role:${r.key}`, role.id);
  }
  // ordinea gradelor: sub gradul botului, în ordinea din listă
  const top = g.members.me.roles.highest.position;
  await g.roles.setPositions(ROLES.map((r, k) => ({ role: ids[r.key], position: Math.max(1, top - 1 - k) }))).catch(() => {});
  const staffRoles = [ids.founder, ids.mod, ids.support];
  await setCfg(`staffroles:${g.id}`, JSON.stringify(staffRoles));
  await setCfg(`staff:${g.id}`, ids.support);

  const everyone = g.roles.everyone.id;
  const staffAllow = staffRoles.map(id => ({ id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.Connect, P.Speak] }));
  // ---- categorii și canale ----
  const chIds: Record<string, string> = {};
  for (const cat of LAYOUT) {
    let c = g.channels.cache.find((x: any) => x.type === ChannelType.GuildCategory && norm(x.name) === norm(cat.name));
    const catOver = cat.staff ? [{ id: everyone, deny: [P.ViewChannel] }, ...staffAllow] : [];
    if (!c) { c = await g.channels.create({ name: cat.name, type: ChannelType.GuildCategory, permissionOverwrites: catOver }); log.push(`+ categorie ${cat.name}`); }
    else if (cat.staff) await c.permissionOverwrites.set(catOver).catch(() => {});
    for (const ch of cat.channels) {
      const type = ch.type === "voice" ? ChannelType.GuildVoice : ChannelType.GuildText;
      const names = [ch.name, ...(ch.aliases || [])].map(norm);
      let x = g.channels.cache.find((y: any) => y.type === type && names.includes(norm(y.name)));
      const over: any[] = [];
      if (cat.staff || ch.staff) over.push({ id: everyone, deny: [P.ViewChannel] }, ...staffAllow);
      else if (ch.ro) over.push({ id: everyone, deny: [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads], allow: [P.ViewChannel, P.ReadMessageHistory, P.AddReactions] }, ...staffRoles.map(id => ({ id, allow: [P.SendMessages] })));
      if (!x) { x = await g.channels.create({ name: ch.name, type, parent: c.id, topic: type === ChannelType.GuildText ? ch.topic : undefined, permissionOverwrites: over }); log.push(`+ canal ${ch.name}`); }
      else {
        await x.edit({ name: ch.name, parent: c.id, ...(type === ChannelType.GuildText && ch.topic ? { topic: ch.topic } : {}) }).catch(() => {});
        if (over.length) await x.permissionOverwrites.set(over).catch(() => {});
      }
      chIds[ch.key] = x.id;
      await setCfg(`ch:${ch.key}`, x.id);
    }
  }
  // categoria pentru tickete (privată)
  let tc = g.channels.cache.find((x: any) => x.type === ChannelType.GuildCategory && x.name.toLowerCase().includes("tickete"));
  const tover = [{ id: everyone, deny: [P.ViewChannel] }, ...staffAllow];
  if (!tc) tc = await g.channels.create({ name: "🎫 Tickete", type: ChannelType.GuildCategory, permissionOverwrites: tover });
  else await tc.permissionOverwrites.set(tover).catch(() => {});
  await setCfg(`logs:${g.id}`, chIds.ticketlogs);
  await setCfg(`panel:${g.id}`, chIds.tickets);

  // ---- mesajele fixe (editate la rerulare, nu duplicate) ----
  const post = async (key: string, chKey: string, payload: any) => {
    const ch = await g.channels.fetch(chIds[chKey]) as TextChannel;
    const old = await cfg(`msg:${key}`);
    const m = old ? await ch.messages.fetch(old).catch(() => null) : null;
    if (m) await m.edit(payload); else { const n = await ch.send(payload); await setCfg(`msg:${key}`, n.id); }
  };
  await post("rules", "rules", {
    embeds: [brand(new EmbedBuilder().setColor(BLUE).setTitle("📜 Regulile serverului").setDescription([
      "**1.** Respect față de toți membrii. Fără insulte, hărțuire sau discriminare.",
      "**2.** Fără spam, reclame sau linkuri către alte servere / produse.",
      "**3.** Fără conținut NSFW, ilegal sau periculos.",
      "**4.** Problemele cu aplicația sau licența se rezolvă în <#" + chIds.tickets + ">, nu pe chat.",
      "**5.** Nu distribui licențe, coduri sau versiuni modificate ale aplicației.",
      "**6.** Deciziile staff-ului sunt finale. Ai o nelămurire? Deschide un ticket.",
      "",
      "Încălcarea regulilor poate duce la avertisment, timeout sau ban.",
      "",
      "🔔 **Notificări** — alege mai jos ce vrei să primești.",
    ].join("\n")))],
    components: [new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId("selfrole:pingnews").setLabel("Announcements").setEmoji("📢").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("selfrole:pinggw").setLabel("Giveaways").setEmoji("🎉").setStyle(ButtonStyle.Secondary))],
  });
  await post("prices", "prices", {
    embeds: [brand(new EmbedBuilder().setColor(BLUE).setTitle("💎 CONSTA Optimise — pachete").setURL(SITE + "/preturi").setImage(SITE + "/og.png")
      .setDescription(`Un singur pachet cu **toate funcțiile**. Alegi doar pentru cât timp.\n\n${PRICES}\n\n✅ FPS Boost și Game Mode automat\n✅ FiveM / GTA V: presetări, cache, ping\n✅ Benchmark FPS și CONSTA Bench\n✅ Raport după fiecare sesiune și overlay\n✅ Asistent BIOS, stabilitate, alerte\n✅ Actualizări automate și suport\n\n🎁 **3 zile gratuit** din contul de pe site.\n🛒 Cumpărare: deschide un ticket în <#${chIds.tickets}>.\n⭐ Clienții primesc rolul **Supporter** (vezi \`/conecteaza\`).`))],
    components: [new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setLabel("Vezi pe site").setStyle(ButtonStyle.Link).setURL(SITE + "/preturi"),
      new ButtonBuilder().setLabel("Creează cont").setStyle(ButtonStyle.Link).setURL(SITE + "/register"))],
  });
  await post("faq", "faq", { embeds: [brand(new EmbedBuilder().setColor(PURPLE).setTitle("❓ Întrebări frecvente").addFields(
    { name: "Cum cumpăr?", value: `Îți faci cont pe site, apoi deschizi un ticket 🛒 în <#${chIds.tickets}>. După plată, licența se activează pe contul tău.` },
    { name: "Pe câte PC-uri merge?", value: "1 PC la pachetele lunare, 2 PC-uri la pachetul pe viață. Poți schimba PC-ul din contul de pe site." },
    { name: "Îmi poate strica PC-ul?", value: "Nu. Se face punct de restaurare înainte de modificări și orice pas se poate anula din Istoric." },
    { name: "Merge cu FiveM?", value: "Da, are o pagină dedicată: presetări grafice, curățare cache, ping la server și Game Mode." },
    { name: "Cum primesc rolul Supporter?", value: "Folosește `/conecteaza` și leagă-ți contul de Discord de pe site." },
  ))] });
  await post("welcome-intro", "welcome", { embeds: [brand(new EmbedBuilder().setColor(BLUE).setTitle("👋 Bine ai venit pe CONSTA Optimise!")
    .setDescription(`Aplicația care face PC-ul de gaming mai rapid, cu rezultate măsurate.\n\n📜 Citește <#${chIds.rules}>\n💎 Vezi <#${chIds.prices}>\n🎫 Ai nevoie de ajutor? <#${chIds.tickets}>\n💬 Vorbește cu comunitatea în <#${chIds.general}>`).setImage(SITE + "/og.png"))] });
  // panoul de tickete
  const tch = await g.channels.fetch(chIds.tickets) as TextChannel;
  const oldPanel = await cfg("msg:ticketpanel");
  const pm = oldPanel ? await tch.messages.fetch(oldPanel).catch(() => null) : null;
  const payload = ticketPanel();
  if (pm) await pm.edit(payload); else { const n = await tch.send(payload); await setCfg("msg:ticketpanel", n.id); }

  await ensureInvite().catch(() => {});
  return `✅ Serverul a fost configurat.\n${log.length ? log.join("\n") : "Totul exista deja; am actualizat permisiunile și mesajele."}\n\nAcordă-ți rolul **👑 Founder** și dă **🎧 Support** / **🛡️ Moderator** echipei.`;
}

function ticketPanel() {
  const embed = brand(new EmbedBuilder().setColor(BLUE).setTitle("🎫 Suport CONSTA Optimise")
    .setDescription("Ai nevoie de ajutor sau vrei o licență? Alege mai jos ce te interesează și se deschide un canal privat doar pentru tine și echipă.\n\n" +
      Object.values(TYPES).map(t => `${t.emoji} **${t.label}** — ${t.desc}`).join("\n") +
      `\n\n**Prețuri**\n${PRICES}\n\nÎnainte de cumpărare, creează-ți cont pe [site](${SITE}/register).`)
    .setThumbnail(SITE + "/og.png"));
  const menu = new StringSelectMenuBuilder().setCustomId("ticket:type").setPlaceholder("Alege tipul ticketului…")
    .addOptions(Object.entries(TYPES).map(([k, t]) => ({ label: t.label, value: k, description: t.desc, emoji: t.emoji })));
  return { embeds: [embed], components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)] };
}

/** Invitație permanentă (fără expirare) pe canalul de bun venit; site-ul o citește din bot_config și o pune pe butoanele „Cumpără”. */
async function ensureInvite() {
  const g = await client.guilds.fetch(GUILD).catch(() => null) as any;
  if (!g) return;
  const cur = await cfg("invite");
  if (cur) { const ok = await client.fetchInvite(cur).then(() => true).catch(() => false); if (ok) return; }
  const chId = (await cfg("ch:welcome")) || (await cfg("ch:tickets"));
  const ch = chId ? await g.channels.fetch(chId).catch(() => null) : g.systemChannel;
  if (!ch) return;
  const inv = await ch.createInvite({ maxAge: 0, maxUses: 0, unique: false, reason: "Invitația de pe site" });
  await setCfg("invite", inv.url);
  console.log("Invitație:", inv.url);
}

// =====================================================================
//  JOIN / LEAVE
// =====================================================================
function age(from: number) {
  const a = new Date(from), b = new Date();
  let y = b.getFullYear() - a.getFullYear(), m = b.getMonth() - a.getMonth(), d = b.getDate() - a.getDate();
  if (d < 0) { m--; d += new Date(b.getFullYear(), b.getMonth(), 0).getDate(); }
  if (m < 0) { y--; m += 12; }
  const part = (n: number, one: string, many: string) => n === 1 ? `1 ${one}` : `${n} ${many}`;
  return [y ? part(y, "an", "ani") : "", m ? part(m, "lună", "luni") : "", part(d, "zi", "zile")].filter(Boolean).join(", ");
}

client.on(Events.GuildMemberAdd, async (m: GuildMember) => {
  try {
    const role = await cfg("role:member"); if (role) await m.roles.add(role).catch(() => {});
    const jl = await cfg("ch:joinleave");
    const young = Date.now() - m.user.createdTimestamp < 7 * 86400e3;
    if (jl) {
      const ch = await m.guild.channels.fetch(jl).catch(() => null) as TextChannel | null;
      await ch?.send({ embeds: [new EmbedBuilder().setColor(GREEN).setAuthor({ name: "Membru nou", iconURL: m.user.displayAvatarURL() }).setThumbnail(m.user.displayAvatarURL({ size: 256 }))
        .setDescription(`${m}\n${m.user.username}`)
        .addFields({ name: "Vechimea contului", value: age(m.user.createdTimestamp) + (young ? "  ⚠️ cont nou" : ""), inline: false }, { name: "Membrul cu numărul", value: `#${m.guild.memberCount}`, inline: true })
        .setFooter({ text: `ID: ${m.id}` }).setTimestamp()] });
    }
    const wc = await cfg("ch:welcome");
    if (wc) {
      const ch = await m.guild.channels.fetch(wc).catch(() => null) as TextChannel | null;
      const rules = await cfg("ch:rules"), tickets = await cfg("ch:tickets"), prices = await cfg("ch:prices");
      await ch?.send({ content: `${m}`, embeds: [new EmbedBuilder().setColor(BLUE).setTitle(`Bine ai venit, ${m.displayName}! 👋`).setThumbnail(m.user.displayAvatarURL({ size: 256 }))
        .setDescription(`Ești membrul **#${m.guild.memberCount}** al comunității CONSTA Optimise.\n\n📜 Regulile: ${rules ? `<#${rules}>` : "#reguli"}\n💎 Pachete: ${prices ? `<#${prices}>` : "#preturi"}\n🎫 Ajutor: ${tickets ? `<#${tickets}>` : "#ticket-support"}`)
        .setFooter({ text: "CONSTA Optimise", iconURL: SITE + "/og.png" }).setTimestamp()], allowedMentions: { users: [m.id] } });
    }
    await syncMember(m).catch(() => {});
  } catch (e) { console.error("join:", e); }
});

client.on(Events.GuildMemberRemove, async (m: any) => {
  try {
    const jl = await cfg("ch:joinleave"); if (!jl) return;
    const ch = await m.guild.channels.fetch(jl).catch(() => null) as TextChannel | null;
    const roles = m.roles?.cache?.filter((r: any) => r.id !== m.guild.id).map((r: any) => `${r}`).join(" ") || "—";
    await ch?.send({ embeds: [new EmbedBuilder().setColor(RED).setAuthor({ name: "Membru plecat", iconURL: m.user.displayAvatarURL() }).setThumbnail(m.user.displayAvatarURL({ size: 256 }))
      .setDescription(`${m}\n${m.user.username}`)
      .addFields({ name: "Vechimea contului", value: age(m.user.createdTimestamp), inline: false },
        { name: "A stat pe server", value: m.joinedTimestamp ? age(m.joinedTimestamp) : "—", inline: true }, { name: "Grade", value: roles.slice(0, 1000), inline: false })
      .setFooter({ text: `ID: ${m.id}` }).setTimestamp()] });
  } catch (e) { console.error("leave:", e); }
});

// =====================================================================
//  GRADE AUTOMATE: Susținător / Lifetime Supporter (din licența de pe site)
// =====================================================================
let lastLinks: any[] = [];
async function syncMember(m: GuildMember, link?: any) {
  const sup = await cfg("role:supporter"), life = await cfg("role:lifetime");
  if (!sup) return;
  // fondatorul / proprietarul serverului nu primește grade de client (le gestionează singur)
  const founder = await cfg("role:founder");
  link ??= lastLinks.find(l => l.discordId === m.id);
  // contul fondatorului legat pe site primește automat rolul Fondator (Administrator)
  if (link?.owner && founder && !m.roles.cache.has(founder)) await m.roles.add(founder).catch(e => console.error("founder:", e.message));
  if (m.id === m.guild.ownerId || link?.owner || (founder && m.roles.cache.has(founder))) return;
  const wantSup = !!link?.active, wantLife = !!link?.active && !!link?.lifetime;
  const changes: string[] = [];
  if (wantSup && !m.roles.cache.has(sup)) { await m.roles.add(sup); changes.push(`+ <@&${sup}>`); }
  if (!wantSup && m.roles.cache.has(sup)) { await m.roles.remove(sup); changes.push(`− <@&${sup}>`); }
  if (life && wantLife && !m.roles.cache.has(life)) { await m.roles.add(life); changes.push(`+ <@&${life}>`); }
  if (life && !wantLife && m.roles.cache.has(life)) { await m.roles.remove(life); changes.push(`− <@&${life}>`); }
  if (!changes.length) return;
  const lc = await cfg("ch:licenselogs");
  if (lc) { const ch = await m.guild.channels.fetch(lc).catch(() => null) as TextChannel | null; await ch?.send({ embeds: [new EmbedBuilder().setColor(wantSup ? GREEN : RED).setDescription(`${m} ${changes.join(" ")}${link?.email ? ` · ${link.email}` : ""}`).setTimestamp()] }).catch(() => {}); }
  if (wantSup && changes.some(c => c.startsWith("+"))) await m.send({ embeds: [brand(new EmbedBuilder().setColor(GREEN).setTitle("⭐ Mulțumim pentru sprijin!").setDescription(`Ai primit rolul **${wantLife ? "💎 Lifetime Supporter" : "⭐ Supporter"}** pe serverul CONSTA Optimise.`))] }).catch(() => {});
}

async function syncRoles(): Promise<number> {
  if (!E.BOT_API_KEY) return 0;
  const r = await site("/api/bot/links", {});
  lastLinks = r.links || [];
  const g = await client.guilds.fetch(GUILD).catch(() => null) as any;
  if (!g) return lastLinks.length;
  const sup = await cfg("role:supporter"), life = await cfg("role:lifetime");
  const linked = new Set(lastLinks.map(l => l.discordId));
  for (const l of lastLinks) { const m = await g.members.fetch(l.discordId).catch(() => null); if (m) await syncMember(m, l).catch(() => {}); }
  // cei care au gradul dar nu mai au cont conectat
  if (sup) {
    const role = await g.roles.fetch(sup).catch(() => null);
    for (const m of role?.members?.values() ?? []) if (!linked.has(m.id)) await syncMember(m, { active: false }).catch(() => {});
  }
  if (life) {
    const role = await g.roles.fetch(life).catch(() => null);
    for (const m of role?.members?.values() ?? []) if (!linked.has(m.id)) await syncMember(m, { active: false }).catch(() => {});
  }
  return lastLinks.length;
}

// =====================================================================
//  ANUNȚ AUTOMAT LA VERSIUNE NOUĂ
// =====================================================================
/** Sortează noutățile pe categorii. Se poate marca explicit cu [nou] / [imbunatatire] / [fix], altfel ghicim după cuvinte. */
function groupNotes(notes: string) {
  const g: Record<"new" | "imp" | "fix", string[]> = { new: [], imp: [], fix: [] };
  for (let l of String(notes || "").split("\n").map(x => x.trim().replace(/^[-•*]\s*/, "")).filter(Boolean)) {
    let k: "new" | "imp" | "fix" | null = null;
    const tag = l.match(/^\[(nou|new|imbunatatire|îmbunătățire|imp|fix|remediere)\]\s*/i);
    if (tag) { const t = tag[1].toLowerCase(); k = t === "nou" || t === "new" ? "new" : t.startsWith("fix") || t.startsWith("rem") ? "fix" : "imp"; l = l.slice(tag[0].length); }
    else if (/\b(fix|remediat|reparat|corectat|nu mai|eroare|bug|crash|se bloca)/i.test(l)) k = "fix";
    else if (/\b(nou|adăugat|adaugat|tema|benchmark|asistent|instalator|apare acum)/i.test(l) || /^(\p{Emoji_Presentation})/u.test(l)) k = "new";
    else k = "imp";
    // „Titlu: detalii” → **Titlu** — detalii
    const m = l.match(/^([^:]{3,48}):\s+(.+)$/);
    g[k].push(m ? `**${m[1]}** — ${m[2]}` : l);
  }
  return g;
}

/** Anunț scurt pentru un update mic: ce s-a schimbat pe scurt și cum se actualizează. */
async function announcePatch(c: TextChannel, r: any) {
  const items = String(r.notes || "").split("\n").map(x => x.trim().replace(/^[-•*]\s*/, "").replace(/^\[[^\]]{2,14}\]\s*/, "")).filter(x => x.length > 3).slice(0, 6);
  const e = brand(new EmbedBuilder().setColor(GREEN)
    .setAuthor({ name: "CONSTA Optimise · Patch", iconURL: SITE + "/logo.png" })
    .setTitle(`🔧 Actualizare ${r.version} disponibilă`)
    .setDescription(`O actualizare mică a apărut. ${items.length ? "Pe scurt:\n" + items.map(x => "› " + x).join("\n") : "Reparații și îmbunătățiri mici."}`.slice(0, 1800))
    .addFields({ name: "📥 Cum actualizez?", value: "Aplicația o descarcă singură. Când vezi **Repornește aplicația**, apasă butonul. Sau verifică din **Setări → Actualizări**." }));
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("Toate noutățile").setEmoji("📝").setURL(SITE + "/changelog"));
  const msg = await c.send({ embeds: [e], components: [row] });
  if (c.type === ChannelType.GuildAnnouncement) await msg.crosspost().catch(() => {});
}

async function checkRelease() {
  const ch = await cfg("ch:changelog"); if (!ch) return;
  const r: any = await (await fetch(SITE + "/api/app/latest")).json().catch(() => null);
  if (!r?.version) return;
  const last = await cfg("lastver");
  await setCfg("lastver", r.version);
  // versiune publicată fără anunț pe Discord: doar o notăm
  if (r.silent) { await setCfg("lastpatch", r.version); return; }
  // update-urile mici (x.y.1, x.y.2) primesc un anunț scurt de patch, fără ping, ca lumea să știe să actualizeze
  if (!/^\d+\.\d+\.0$/.test(String(r.version))) {
    if ((await cfg("lastpatch")) === r.version) return;
    await setCfg("lastpatch", r.version);
    const cp = await client.channels.fetch(ch).catch(() => null) as TextChannel | null;
    if (cp) await announcePatch(cp, r);
    return;
  }
  if (!last || last === r.version) return;
  const c = await client.channels.fetch(ch).catch(() => null) as TextChannel | null;
  if (!c) return;
  const ping = await cfg("role:pingnews");
  const g = groupNotes(r.notes);
  const list = (a: string[]) => a.map(x => "› " + x).join("\n").slice(0, 1020);
  const e = brand(new EmbedBuilder().setColor(BLUE)
    .setAuthor({ name: "CONSTA Optimise · Actualizare", iconURL: SITE + "/logo.png" })
    .setTitle(`🚀 Versiunea ${r.version} a apărut!`).setURL(SITE + "/changelog")
    .setThumbnail(SITE + "/logo.png")
    .setDescription(`Salut! Am lansat **CONSTA Optimise ${r.version}**, cu ${[g.new.length && `**${g.new.length}** noutăți`, g.imp.length && `**${g.imp.length}** îmbunătățiri`, g.fix.length && `**${g.fix.length}** remedieri`].filter(Boolean).join(", ") || "îmbunătățiri"}. Iată ce s-a schimbat:`));
  if (g.new.length) e.addFields({ name: "✨ Noutăți", value: list(g.new) });
  if (g.imp.length) e.addFields({ name: "⚡ Îmbunătățiri", value: list(g.imp) });
  if (g.fix.length) e.addFields({ name: "🛠️ Remedieri", value: list(g.fix) });
  e.addFields(
    { name: "📥 Cum actualizez?", value: "Nu trebuie să faci nimic: aplicația descarcă versiunea în fundal și îți arată butonul **Repornește aplicația**. Poți verifica și manual din **Setări → Actualizări**." },
    { name: "📦 Detalii", value: `Versiune **${r.version}**${r.size ? ` · ${(Number(r.size) / 1048576).toFixed(1)} MB` : ""} · <t:${Math.floor(Number(r.date || Date.now()) / 1000)}:D>`, inline: true },
    { name: "💬 Probleme?", value: "Deschide un ticket în canalul de suport.", inline: true },
  );
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("Toate noutățile").setEmoji("📝").setURL(SITE + "/changelog"),
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("Descarcă").setEmoji("⬇️").setURL(SITE + "/"),
  );
  const msg = await c.send({ content: ping ? `<@&${ping}> 🎉 versiune nouă!` : undefined, allowedMentions: { roles: ping ? [ping] : [] }, embeds: [e], components: [row] });
  if (c.type === ChannelType.GuildAnnouncement) await msg.crosspost().catch(() => {});
  await msg.react("🔥").catch(() => {});
}

if (!E.DISCORD_TOKEN) { console.error("DISCORD_TOKEN lipsește"); process.exit(1); }
client.login(E.DISCORD_TOKEN);
