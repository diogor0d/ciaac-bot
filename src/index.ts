import cron from "node-cron";
import { config, validateConfig } from "./config";
import { initDiscord, sendPostEmbed, destroyDiscord } from "./bot";
import { PostStore } from "./store";
import {
  GraphApiProvider,
  IftttProvider,
  type InstagramProvider,
} from "./providers";

const store = new PostStore();

// ---------------------------------------------------------------------------
// criar o provider de acordo com a configuração
// ---------------------------------------------------------------------------

function createProvider(): InstagramProvider {
  switch (config.instagramProvider) {
    case "ifttt":
      console.log("[provider] a usar IFTTT Webhook (modo push).");
      return new IftttProvider();
    case "graphapi":
    default:
      console.log("[provider] a usar Graph API (modo poll).");
      return new GraphApiProvider();
  }
}

// ---------------------------------------------------------------------------
// polling (para providers de modo poll)
// ---------------------------------------------------------------------------

async function pollProvider(provider: InstagramProvider): Promise<void> {
  if (provider.mode !== "poll") return;

  console.log(`[poll] a verificar @${config.instagramUsername}…`);

  const posts = await provider.fetchLatestPosts();

  if (posts.length === 0) {
    console.log("[poll] nenhuma publicação obtida.");
    return;
  }

  // na primeira execução (store vazio), não inundar o canal com histórico
  const isFirstRun = store.size === 0;
  const newPosts = posts
    .filter((p) => store.isNew(p.id))
    .sort((a, b) => a.timestamp - b.timestamp);

  if (newPosts.length === 0) {
    console.log("[poll] sem publicações novas.");
    return;
  }

  if (isFirstRun && !config.backfillOnStart) {
    console.log(
      `[poll] primeira execução: ${newPosts.length} publicação(ões) existente(s) marcada(s) como vista(s) sem publicar.`
    );
    for (const post of newPosts) store.markSeen(post.id);
    return;
  }

  console.log(`[poll] encontradas ${newPosts.length} publicação(ões) nova(s).`);

  for (const post of newPosts) {
    try {
      await sendPostEmbed(post);
      store.markSeen(post.id);
    } catch (err) {
      console.error(`[poll] falha ao enviar publicação ${post.shortcode}:`, err);
    }
  }
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  validateConfig();

  console.log("🤖 CIAAC Bot");
  if (config.enableInstagram) {
    console.log(`   Instagram: @${config.instagramUsername} (${config.instagramProvider})`);
  }
  console.log(`   Aniversários: ${config.enableBirthdays ? "✅" : "❌"}`);
  console.log(`   Calendário:   ${config.enableCalendar ? "✅" : "❌"}`);
  console.log(`   Instagram:   ${config.enableInstagram ? "✅" : "❌"}`);
  console.log(`   Timezone:     ${config.cronTimezone}`);
  console.log();

  // ligar ao Discord e registar slash commands
  await initDiscord();

  let provider: InstagramProvider | undefined;

  if (config.enableInstagram) {
    provider = createProvider();

    if (provider.mode === "poll") {
      console.log(`   intervalo: a cada ${config.pollIntervalMinutes} minuto(s)\n`);

      await pollProvider(provider);

      const pollProviderRef = provider;
      const cronExpr = `*/${config.pollIntervalMinutes} * * * *`;
      cron.schedule(
        cronExpr,
        () => {
          pollProvider(pollProviderRef).catch((err) =>
            console.error("[poll] erro não tratado:", err)
          );
        },
        { timezone: config.cronTimezone }
      );

      console.log(
        `[cron] polling agendado a cada ${config.pollIntervalMinutes} minuto(s) (${config.cronTimezone}).`
      );
    } else {
      await provider.startListening(async (post) => {
        try {
          if (store.isNew(post.id)) {
            await sendPostEmbed(post);
            store.markSeen(post.id);
          } else {
            console.log(`[push] publicação ${post.id} já foi enviada, a ignorar.`);
          }
        } catch (err) {
          console.error(`[push] falha ao processar publicação ${post.shortcode}:`, err);
        }
      });
    }
  }

  // encerramento controlado
  const shutdown = async () => {
    console.log("\n👋 a encerrar…");
    if (provider?.mode === "push") {
      await provider.stopListening();
    }
    destroyDiscord();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("💥 erro fatal:", err);
  process.exit(1);
});
