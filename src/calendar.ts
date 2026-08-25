import {
  ChatInputCommandInteraction,
  EmbedBuilder,
  SlashCommandBuilder,
} from "discord.js";
import { config } from "./config";
import { withRetry } from "./retry";

// ---------------------------------------------------------------------------
// tipos
// ---------------------------------------------------------------------------

interface CalendarEvent {
  summary: string;
  description?: string;
  location?: string;
  start: string; // ISO date ou datetime
  end: string;
  htmlLink: string;
  allDay: boolean;
}

interface GoogleCalendarItem {
  summary?: string;
  description?: string;
  location?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  htmlLink?: string;
}

// ---------------------------------------------------------------------------
// Google Calendar API (público, só leitura, via API key)
// ---------------------------------------------------------------------------

async function fetchUpcomingEvents(maxResults = 10): Promise<CalendarEvent[]> {
  const calendarId = encodeURIComponent(config.googleCalendarId);
  const now = new Date().toISOString();

  const url =
    `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events` +
    `?key=${config.googleApiKey}` +
    `&timeMin=${now}` +
    `&maxResults=${maxResults}` +
    `&singleEvents=true` +
    `&orderBy=startTime`;

  const data = await withRetry(async () => {
    const res = await fetch(url);

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Google Calendar API ${res.status}: ${text}`);
    }

    return (await res.json()) as { items?: GoogleCalendarItem[] };
  });

  return (data.items ?? []).map((item) => {
    const allDay = !item.start?.dateTime;
    return {
      summary: item.summary ?? "(sem título)",
      description: item.description,
      location: item.location,
      start: (item.start?.dateTime ?? item.start?.date)!,
      end: (item.end?.dateTime ?? item.end?.date)!,
      htmlLink: item.htmlLink ?? "",
      allDay,
    };
  });
}

// ---------------------------------------------------------------------------
// formatação de datas
// ---------------------------------------------------------------------------

function formatEventDate(isoStr: string, allDay: boolean): string {
  const date = new Date(isoStr);

  if (allDay) {
    return date.toLocaleDateString("pt-PT", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  return date.toLocaleDateString("pt-PT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// ---------------------------------------------------------------------------
// slash command — /events
// ---------------------------------------------------------------------------

export const eventsCommand = new SlashCommandBuilder()
  .setName("events")
  .setDescription("Ver próximos eventos do calendário")
  .addIntegerOption((opt) =>
    opt
      .setName("quantidade")
      .setDescription("Número de eventos a mostrar (default: 5, max: 10)")
      .setMinValue(1)
      .setMaxValue(10)
      .setRequired(false)
  );

// ---------------------------------------------------------------------------
// handler de interação
// ---------------------------------------------------------------------------

export async function handleEventsCommand(
  interaction: ChatInputCommandInteraction
): Promise<void> {
  const count = interaction.options.getInteger("quantidade") ?? 5;

  await interaction.deferReply({ ephemeral: true });

  try {
    const events = await fetchUpcomingEvents(count);

    if (events.length === 0) {
      await interaction.editReply("📅 Não há eventos futuros no calendário.");
      return;
    }

    const embed = new EmbedBuilder()
      .setTitle("📅 Próximos Eventos")
      .setColor(0x4285f4) // Google blue
      .setTimestamp()
      .setFooter({ text: "Google Calendar" });

    for (const event of events) {
      const dateStr = formatEventDate(event.start, event.allDay);

      let value = `📆 ${dateStr}`;
      if (event.location) value += `\n📍 ${event.location}`;
      if (event.description) {
        const desc =
          event.description.length > 200
            ? event.description.slice(0, 197) + "…"
            : event.description;
        value += `\n${desc}`;
      }
      if (event.htmlLink) value += `\n[🔗 Ver no Google Calendar](${event.htmlLink})`;

      embed.addFields({ name: event.summary, value });
    }

    await interaction.editReply({ embeds: [embed] });
  } catch (err) {
    console.error("[calendar] erro ao obter eventos:", err);
    await interaction.editReply("❌ Erro ao obter eventos do calendário.");
  }
}
