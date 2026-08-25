import * as fs from "fs";
import * as path from "path";
import cron from "node-cron";
import {
  ChatInputCommandInteraction,
  Client,
  EmbedBuilder,
  SlashCommandBuilder,
  SlashCommandSubcommandBuilder,
  TextChannel,
} from "discord.js";
import { config } from "./config";

// ---------------------------------------------------------------------------
// tipos e constantes
// ---------------------------------------------------------------------------

interface BirthdayEntry {
  userId: string;
  day: number;
  month: number;
}

interface BirthdayData {
  birthdays: BirthdayEntry[];
}

const DATA_DIR = path.resolve(process.cwd(), "data");
const BIRTHDAY_FILE = path.join(DATA_DIR, "birthdays.json");

const MONTH_NAMES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

// ---------------------------------------------------------------------------
// BirthdayStore — persistência em ficheiro JSON
// ---------------------------------------------------------------------------

class BirthdayStore {
  private entries: Map<string, { day: number; month: number }>;

  constructor() {
    this.entries = new Map();
    this.load();
  }

  set(userId: string, day: number, month: number): void {
    this.entries.set(userId, { day, month });
    this.save();
  }

  remove(userId: string): boolean {
    const deleted = this.entries.delete(userId);
    if (deleted) this.save();
    return deleted;
  }

  get(userId: string): { day: number; month: number } | undefined {
    return this.entries.get(userId);
  }

  /** Retorna todos os userIds cujo aniversário corresponde ao dia e mês dados. */
  getBirthdaysOn(day: number, month: number, year?: number): string[] {
    const result: string[] = [];

    // em anos não bissextos, aniversários a 29 de fevereiro celebram-se a 28
    const matchFeb29 =
      month === 2 && day === 28 && year !== undefined && !isLeapYear(year);

    for (const [userId, entry] of this.entries) {
      if (entry.month !== month) continue;

      if (entry.day === day) {
        result.push(userId);
      } else if (matchFeb29 && entry.day === 29) {
        result.push(userId);
      }
    }
    return result;
  }

  /** Retorna todas as entradas ordenadas por mês/dia. */
  getAll(): BirthdayEntry[] {
    return [...this.entries.entries()]
      .map(([userId, { day, month }]) => ({ userId, day, month }))
      .sort((a, b) => a.month - b.month || a.day - b.day);
  }

  get size(): number {
    return this.entries.size;
  }

  // ---- persistência --------------------------------------------------------

  private load(): void {
    try {
      if (!fs.existsSync(BIRTHDAY_FILE)) return;

      const raw = fs.readFileSync(BIRTHDAY_FILE, "utf-8");
      const data: BirthdayData = JSON.parse(raw);

      if (Array.isArray(data.birthdays)) {
        for (const entry of data.birthdays) {
          this.entries.set(entry.userId, {
            day: entry.day,
            month: entry.month,
          });
        }
        console.log(`[birthday] ${this.entries.size} aniversário(s) carregado(s).`);
      }
    } catch (err) {
      console.warn("[birthday] não foi possível carregar ficheiro, a começar vazio.", err);
    }
  }

  private save(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }

      const data: BirthdayData = {
        birthdays: this.getAll(),
      };
      fs.writeFileSync(BIRTHDAY_FILE, JSON.stringify(data, null, 2), "utf-8");
    } catch (err) {
      console.error("[birthday] falha ao guardar ficheiro.", err);
    }
  }
}

const store = new BirthdayStore();

// ---------------------------------------------------------------------------
// slash command — /birthday
// ---------------------------------------------------------------------------

export const birthdayCommand = new SlashCommandBuilder()
  .setName("birthday")
  .setDescription("Gerir aniversários")
  .addSubcommand(
    new SlashCommandSubcommandBuilder()
      .setName("set")
      .setDescription("Definir o teu aniversário")
      .addIntegerOption((opt) =>
        opt
          .setName("dia")
          .setDescription("Dia do mês (1-31)")
          .setMinValue(1)
          .setMaxValue(31)
          .setRequired(true)
      )
      .addIntegerOption((opt) =>
        opt
          .setName("mes")
          .setDescription("Mês (1-12)")
          .setMinValue(1)
          .setMaxValue(12)
          .setRequired(true)
      )
  )
  .addSubcommand(
    new SlashCommandSubcommandBuilder()
      .setName("remove")
      .setDescription("Remover o teu aniversário")
  )
  .addSubcommand(
    new SlashCommandSubcommandBuilder()
      .setName("list")
      .setDescription("Ver todos os aniversários registados")
  )
  .addSubcommand(
    new SlashCommandSubcommandBuilder()
      .setName("check")
      .setDescription("Verificar aniversários de hoje")
  ) as SlashCommandBuilder;

// ---------------------------------------------------------------------------
// handler de interação
// ---------------------------------------------------------------------------

export async function handleBirthdayCommand(
  interaction: ChatInputCommandInteraction
): Promise<void> {
  const sub = interaction.options.getSubcommand();

  switch (sub) {
    case "set":
      return handleSet(interaction);
    case "remove":
      return handleRemove(interaction);
    case "list":
      return handleList(interaction);
    case "check":
      return handleCheck(interaction);
  }
}

async function handleSet(
  interaction: ChatInputCommandInteraction
): Promise<void> {
  const day = interaction.options.getInteger("dia", true);
  const month = interaction.options.getInteger("mes", true);

  if (!isValidDate(day, month)) {
    await interaction.reply({
      content: `❌ Data inválida: ${day}/${month}.`,
      ephemeral: true,
    });
    return;
  }

  store.set(interaction.user.id, day, month);

  await interaction.reply({
    content: `🎂 Aniversário definido para **${day} de ${MONTH_NAMES[month - 1]}**.`,
    ephemeral: true,
  });
}

async function handleRemove(
  interaction: ChatInputCommandInteraction
): Promise<void> {
  const removed = store.remove(interaction.user.id);

  await interaction.reply({
    content: removed
      ? "✅ Aniversário removido."
      : "⚠️ Não tinhas nenhum aniversário registado.",
    ephemeral: true,
  });
}

async function handleList(
  interaction: ChatInputCommandInteraction
): Promise<void> {
  const all = store.getAll();

  if (all.length === 0) {
    await interaction.reply({
      content: "📋 Nenhum aniversário registado.",
      ephemeral: true,
    });
    return;
  }

  const lines = all.map(
    (entry) =>
      `• <@${entry.userId}> — **${entry.day} de ${MONTH_NAMES[entry.month - 1]}**`
  );

  const embed = new EmbedBuilder()
    .setTitle("🎂 Aniversários Registados")
    .setDescription(lines.join("\n"))
    .setColor(0xff69b4)
    .setFooter({ text: `${all.length} aniversário(s) no total` });

  await interaction.reply({ embeds: [embed], ephemeral: true });
}

async function handleCheck(
  interaction: ChatInputCommandInteraction
): Promise<void> {
  const today = getToday();
  const userIds = store.getBirthdaysOn(today.day, today.month, today.year);

  if (userIds.length === 0) {
    await interaction.reply({
      content: "📅 Nenhum aniversário hoje.",
      ephemeral: true,
    });
    return;
  }

  const mentions = userIds.map((id) => `<@${id}>`).join(", ");
  await interaction.reply({
    content: `🎉 Aniversariante(s) de hoje: ${mentions}`,
    ephemeral: true,
  });
}

// ---------------------------------------------------------------------------
// verificação diária de aniversários (cron)
// ---------------------------------------------------------------------------

export function scheduleBirthdayCheck(client: Client): void {
  // executar todos os dias à meia-noite (timezone configurada)
  cron.schedule(
    "0 0 * * *",
    () => {
      checkBirthdays(client).catch((err) =>
        console.error("[birthday] erro na verificação diária:", err)
      );
    },
    { timezone: config.cronTimezone }
  );

  console.log(
    `[birthday] verificação diária agendada (00:00 ${config.cronTimezone}).`
  );
}

async function checkBirthdays(client: Client): Promise<void> {
  const today = getToday();
  const userIds = store.getBirthdaysOn(today.day, today.month, today.year);
  if (userIds.length === 0) {
    console.log("[birthday] nenhum aniversário hoje.");
    return;
  }

  const channel = await client.channels.fetch(config.birthdayChannelId);
  if (!channel || !channel.isTextBased()) {
    console.error("[birthday] canal de aniversários não encontrado ou inválido.");
    return;
  }

  const textChannel = channel as TextChannel;

  for (const userId of userIds) {
    const embed = buildBirthdayEmbed(userId);
    await textChannel.send({
      content: `🎉 <@${userId}>`,
      embeds: [embed],
    });
    console.log(`[birthday] embed de aniversário enviado para ${userId}.`);
  }
}

function buildBirthdayEmbed(userId: string): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle("🎂 Feliz Aniversário! 🎉")
    .setDescription(
      `Hoje é o dia especial de <@${userId}>!\n\n` +
      "🥳 Desejamos-te um dia incrível cheio de alegria!\n" +
      "🎁 Que todos os teus desejos se realizem!"
    )
    .setColor(0xff69b4)
    .setThumbnail("https://em-content.zobj.net/source/twitter/408/birthday-cake_1f382.png")
    .setImage("https://em-content.zobj.net/source/twitter/408/party-popper_1f389.png")
    .setTimestamp()
    .setFooter({ text: "🎈 Parabéns! 🎈" });
}

// ---------------------------------------------------------------------------
// utilitários
// ---------------------------------------------------------------------------

function isValidDate(day: number, month: number): boolean {
  if (month < 1 || month > 12) return false;
  const maxDays = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day >= 1 && day <= maxDays[month - 1];
}

/** data "hoje" (dia, mês, ano) na timezone configurada, independentemente do TZ do sistema. */
function getToday(): { day: number; month: number; year: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: config.cronTimezone,
    day: "numeric",
    month: "numeric",
    year: "numeric",
  }).formatToParts(new Date());

  const pick = (type: Intl.DateTimeFormatPartTypes): number =>
    parseInt(parts.find((p) => p.type === type)?.value ?? "0", 10);

  return { day: pick("day"), month: pick("month"), year: pick("year") };
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}
