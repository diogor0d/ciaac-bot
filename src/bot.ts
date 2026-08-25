import {
  ButtonInteraction,
  Client,
  EmbedBuilder,
  GatewayIntentBits,
  Interaction,
  TextChannel,
} from "discord.js";
import { config } from "./config";
import {
  handleCommand,
  handleEmbedModal,
  handleEditEmbedModal,
  registerCommands,
} from "./commands";
import type { InstagramPost } from "./providers/types";
import { scheduleBirthdayCheck } from "./birthday";
import { withRetry } from "./retry";

let client: Client;
let targetChannel: TextChannel;

/**
 * inicializa o cliente Discord, regista slash commands e autentica.
 * resolve quando o bot estiver pronto e o canal de destino tiver sido validado.
 */
export async function initDiscord(): Promise<void> {
  client = new Client({
    intents: [GatewayIntentBits.Guilds],
  });

  return new Promise((resolve, reject) => {
    client.once("clientReady", async () => {
      console.log(`[discord] logged in as ${client.user?.tag}`);

      try {
        // registar slash commands
        await registerCommands();

        // validar canal de destino (só se Instagram estiver ativo)
        if (config.enableInstagram) {
          const channel = await client.channels.fetch(config.channelId);
          if (!channel || !channel.isTextBased()) {
            reject(
              new Error(
                `Canal ${config.channelId} não é um canal de texto ou não existe.`
              )
            );
            return;
          }

          targetChannel = channel as TextChannel;
          console.log(
            `[discord] canal de destino: #${targetChannel.name} (${targetChannel.guild.name})`
          );
        }

        // agendar verificação diária de aniversários
        if (config.enableBirthdays) {
          scheduleBirthdayCheck(client);
        }

        resolve();
      } catch (err) {
        reject(err);
      }
    });

    // handler de interações (slash commands, modals, buttons)
    client.on("interactionCreate", handleInteraction);

    client.on("error", (err) => {
      console.error("[discord] erro do cliente:", err);
    });

    client.login(config.discordToken).catch(reject);
  });
}

/**
 * router central de interações do Discord.
 */
async function handleInteraction(interaction: Interaction): Promise<void> {
  try {
    // slash commands
    if (interaction.isChatInputCommand()) {
      await handleCommand(interaction);
      return;
    }

    // modals
    if (interaction.isModalSubmit()) {
      if (interaction.customId.startsWith("embed_modal_")) {
        await handleEmbedModal(interaction);
        return;
      }
      if (interaction.customId.startsWith("editembed_modal_")) {
        await handleEditEmbedModal(interaction);
        return;
      }
    }

    // botões de confirmação/cancelamento de embeds
    if (interaction.isButton()) {
      await handleButton(interaction);
      return;
    }
  } catch (err) {
    console.error("[discord] erro ao processar interação:", err);

    if (!interaction.isRepliable()) return;

    const reply = {
      content: "❌ Ocorreu um erro ao processar este comando.",
      ephemeral: true,
    };

    try {
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(reply);
      } else {
        await interaction.reply(reply);
      }
    } catch (replyErr) {
      console.error("[discord] falha ao notificar erro ao utilizador:", replyErr);
    }
  }
}

/**
 * handler para botões (confirmar/cancelar embeds).
 */
async function handleButton(interaction: ButtonInteraction): Promise<void> {
  // cancelar embed
  if (interaction.customId === "embed_cancel") {
    await interaction.update({
      content: "❌ Embed cancelado.",
      embeds: [],
      components: [],
    });
    return;
  }

  // confirmar embed — enviar para o canal
  if (interaction.customId.startsWith("embed_confirm_")) {
    const channelId = interaction.customId.replace("embed_confirm_", "");

    const channel = (await interaction.client.channels.fetch(
      channelId
    )) as TextChannel;

    if (!channel) {
      await interaction.update({
        content: "❌ Canal não encontrado.",
        embeds: [],
        components: [],
      });
      return;
    }

    // obter o embed da pré-visualização
    const previewEmbed = interaction.message.embeds[0];
    if (!previewEmbed) {
      await interaction.update({
        content: "❌ Embed não encontrado na pré-visualização.",
        embeds: [],
        components: [],
      });
      return;
    }

    // reconstruir o embed (para garantir que é mutável)
    const embed = EmbedBuilder.from(previewEmbed);
    await channel.send({ embeds: [embed] });

    await interaction.update({
      content: `✅ Embed enviado para <#${channelId}>.`,
      embeds: [],
      components: [],
    });
  }
}

/**
 * envia um embed rico para uma publicação do Instagram no canal configurado.
 */
export async function sendPostEmbed(post: InstagramPost): Promise<void> {
  const embed = new EmbedBuilder()
    .setColor(0xe1306c) // rosa da marca Instagram
    .setAuthor({
      name: `@${config.instagramUsername}`,
      url: `https://www.instagram.com/${config.instagramUsername}/`,
      iconURL:
        "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/Instagram_icon.png/600px-Instagram_icon.png",
    })
    .setTitle(post.isVideo ? "📹 Novo Reel / Video" : "📸 Novo Post")
    .setURL(post.permalink)
    .setTimestamp(post.timestamp * 1000)
    .setFooter({ text: "Instagram" });

  // adiciona a legenda (embeds do Discord permitem até 4096 caracteres na descrição)
  if (post.caption) {
    const trimmed =
      post.caption.length > 1024
        ? post.caption.slice(0, 1021) + "…"
        : post.caption;
    embed.setDescription(trimmed);
  }

  if (post.imageUrl) {
    embed.setImage(post.imageUrl);
  }

  if (post.likes !== undefined) {
    embed.addFields({
      name: "❤️ Likes",
      value: post.likes.toLocaleString(),
      inline: true,
    });
  }

  await withRetry(() => targetChannel.send({ embeds: [embed] }));
  console.log(`[discord] embed enviado para publicação ${post.shortcode}`);
}

/**
 * encerra o cliente de forma controlada.
 */
export function destroyDiscord(): void {
  client?.destroy();
}
