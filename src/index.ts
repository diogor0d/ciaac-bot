import cron from "node-cron";
import { config } from "./config";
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
  console.log(`[poll] a verificar @${config.instagramUsername}…`);

  const posts = await provider.fetchLatestPosts!();

  if (posts.length === 0) {
    console.log("[poll] nenhuma publicação obtida.");
    return;
  }

  // ordenar do mais antigo para o mais recente
  const newPosts = posts
    .filter((p) => store.isNew(p.id))
    .sort((a, b) => a.timestamp - b.timestamp);

  if (newPosts.length === 0) {
    console.log("[poll] sem publicações novas.");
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
  console.log("🤖 CIAAC Bot — Instagram -> Discord");
  console.log(`   conta: @${config.instagramUsername}`);
  console.log(`   provider: ${config.instagramProvider}`);
  console.log();

  // ligar ao Discord e registar slash commands
  await initDiscord();

  const provider = createProvider();

  if (provider.mode === "poll") {
    // modo polling — verificar periodicamente
    console.log(`   intervalo: a cada ${config.pollIntervalMinutes} minuto(s)\n`);

    // verificação inicial imediata
    await pollProvider(provider);

    // agendar verificações periódicas
    const cronExpr = `*/${config.pollIntervalMinutes} * * * *`;
    cron.schedule(cronExpr, () => {
      pollProvider(provider).catch((err) =>
        console.error("[poll] erro não tratado:", err)
      );
    });

    console.log(`[cron] polling agendado a cada ${config.pollIntervalMinutes} minuto(s).`);
  } else {
    // modo push — iniciar servidor webhook
    await provider.startListening!(async (post) => {
      if (store.isNew(post.id)) {
        await sendPostEmbed(post);
        store.markSeen(post.id);
      } else {
        console.log(`[push] publicação ${post.id} já foi enviada, a ignorar.`);
      }
    });
  }

  // encerramento controlado
  const shutdown = async () => {
    console.log("\n👋 a encerrar…");
    if (provider.stopListening) {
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
