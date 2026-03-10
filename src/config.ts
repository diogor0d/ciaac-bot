import "dotenv/config";

export type ProviderType = "graphapi" | "ifttt";

export const config = {
  /** token do bot do Discord */
  discordToken: requireEnv("DISCORD_BOT_TOKEN"),

  /** id da aplicação Discord (para registar slash commands) */
  discordAppId: requireEnv("DISCORD_APP_ID"),

  /** id do canal onde os embeds do Instagram serão publicados */
  channelId: requireEnv("DISCORD_CHANNEL_ID"),

  /** nome de utilizador do Instagram a monitorizar (sem @) */
  instagramUsername: requireEnv("INSTAGRAM_USERNAME"),

  /** provider de dados do Instagram: "graphapi" ou "ifttt" */
  instagramProvider: (process.env.INSTAGRAM_PROVIDER ?? "graphapi") as ProviderType,

  /** frequência de verificação do Instagram em minutos (só para modo poll) */
  pollIntervalMinutes: parseInt(process.env.POLL_INTERVAL_MINUTES ?? "5", 10),

  // ---- Graph API ----

  /** token de longa duração da Graph API do Instagram */
  instagramAccessToken: process.env.INSTAGRAM_ACCESS_TOKEN ?? "",

  /** id de utilizador da Graph API do Instagram (resolvido automaticamente se não definido) */
  instagramUserId: process.env.INSTAGRAM_USER_ID ?? "",

  // ---- IFTTT Webhook ----

  /** porta do servidor HTTP para receber webhooks (default: 3000) */
  webhookPort: parseInt(process.env.WEBHOOK_PORT ?? "3000", 10),

  /** segredo para autenticar pedidos de webhook */
  webhookSecret: process.env.WEBHOOK_SECRET ?? "",

  // ---- Birthdays ----

  /** id do canal onde as mensagens de aniversário serão enviadas */
  birthdayChannelId: requireEnv("BIRTHDAY_CHANNEL_ID"),

  // ---- Google Calendar ----

  /** chave de API da Google para aceder a calendários públicos */
  googleApiKey: requireEnv("GOOGLE_API_KEY"),

  /** ID do calendário público do Google (ex: xxxx@group.calendar.google.com) */
  googleCalendarId: requireEnv("GOOGLE_CALENDAR_ID"),
};

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    console.error(`❌ Missing required environment variable: ${key}`);
    process.exit(1);
  }
  return value;
}
