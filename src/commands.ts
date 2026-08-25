import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  ChatInputCommandInteraction,
  ColorResolvable,
  EmbedBuilder,
  ModalBuilder,
  ModalSubmitInteraction,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuInteraction,
  TextChannel,
  TextInputBuilder,
  TextInputStyle,
} from "discord.js";
import { config } from "./config";
import { birthdayCommand, handleBirthdayCommand } from "./birthday";
import { eventsCommand, handleEventsCommand } from "./calendar";

// ---------------------------------------------------------------------------
// definição dos slash commands
// ---------------------------------------------------------------------------

export const commands = [
  ...(config.enableBirthdays ? [birthdayCommand] : []),
  ...(config.enableCalendar ? [eventsCommand] : []),

  // /help — mostra a lista de comandos
  new SlashCommandBuilder()
    .setName("help")
    .setDescription("Mostra a lista de comandos disponíveis"),
  // /embed — criar e enviar um embed personalizado via modal
  new SlashCommandBuilder()
    .setName("embed")
    .setDescription("Criar e enviar uma mensagem embed personalizada")
    .addChannelOption((opt) =>
      opt
        .setName("canal")
        .setDescription("Canal onde enviar o embed (default: canal atual)")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  // /quickembed — embed rápido com parâmetros inline
  new SlashCommandBuilder()
    .setName("quickembed")
    .setDescription("Enviar um embed rápido com título, descrição e cor")
    .addStringOption((opt) =>
      opt.setName("titulo").setDescription("Título do embed").setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName("descricao")
        .setDescription("Descrição do embed")
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("cor")
        .setDescription("Cor em hex (ex: #FF5733) ou nome (Red, Blue, etc.)")
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("imagem")
        .setDescription("URL da imagem")
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("thumbnail")
        .setDescription("URL da thumbnail")
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("rodape")
        .setDescription("Texto do rodapé")
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName("canal")
        .setDescription("Canal onde enviar (default: canal atual)")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  // /editembed — editar um embed já enviado pelo bot
  new SlashCommandBuilder()
    .setName("editembed")
    .setDescription("Editar um embed enviado pelo bot (por ID de mensagem)")
    .addStringOption((opt) =>
      opt
        .setName("mensagem_id")
        .setDescription("ID da mensagem do embed a editar")
        .setRequired(true)
    )
    .addChannelOption((opt) =>
      opt
        .setName("canal")
        .setDescription("Canal onde está a mensagem (default: canal atual)")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  // /announce — enviar um anúncio formatado
  new SlashCommandBuilder()
    .setName("announce")
    .setDescription("Enviar um anúncio bonito com menção opcional")
    .addStringOption((opt) =>
      opt.setName("titulo").setDescription("Título do anúncio").setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName("mensagem").setDescription("Corpo do anúncio").setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName("cor")
        .setDescription("Cor do anúncio (hex ou nome)")
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName("imagem")
        .setDescription("URL de imagem para o anúncio")
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName("mencionar")
        .setDescription("Mencionar @everyone? (default: não)")
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName("canal")
        .setDescription("Canal onde enviar (default: canal atual)")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
];

// ---------------------------------------------------------------------------
// registo dos comandos na API do Discord
// ---------------------------------------------------------------------------

export async function registerCommands(): Promise<void> {
  const rest = new REST({ version: "10" }).setToken(config.discordToken);

  const body = commands.map((cmd) => cmd.toJSON());

  console.log(`[commands] a registar ${body.length} slash command(s)…`);

  await rest.put(Routes.applicationCommands(config.discordAppId), { body });

  console.log("[commands] slash commands registados com sucesso.");
}

// ---------------------------------------------------------------------------
// handlers de interação
// ---------------------------------------------------------------------------

export async function handleCommand(
  interaction: ChatInputCommandInteraction
): Promise<void> {
  switch (interaction.commandName) {
    case "embed":
      return handleEmbedCommand(interaction);
    case "quickembed":
      return handleQuickEmbedCommand(interaction);
    case "editembed":
      return handleEditEmbedCommand(interaction);
    case "announce":
      return handleAnnounceCommand(interaction);
    case "birthday":
      if (config.enableBirthdays) return handleBirthdayCommand(interaction);
      break;
    case "events":
      if (config.enableCalendar) return handleEventsCommand(interaction);
      break;
    case "help":
      return handleHelpCommand(interaction);
  }
}

// --- /embed (modal) --------------------------------------------------------

async function handleEmbedCommand(
  interaction: ChatInputCommandInteraction
): Promise<void> {
  const targetChannel = interaction.options.getChannel("canal");
  const channelId = targetChannel?.id ?? interaction.channelId;

  const modal = new ModalBuilder()
    .setCustomId(`embed_modal_${channelId}`)
    .setTitle("Criar Embed Personalizado");

  const titleInput = new TextInputBuilder()
    .setCustomId("embed_title")
    .setLabel("Título")
    .setStyle(TextInputStyle.Short)
    .setMaxLength(256)
    .setRequired(true);

  const descInput = new TextInputBuilder()
    .setCustomId("embed_description")
    .setLabel("Descrição")
    .setStyle(TextInputStyle.Paragraph)
    .setMaxLength(4000)
    .setRequired(false);

  const colorInput = new TextInputBuilder()
    .setCustomId("embed_color")
    .setLabel("Cor (hex: #FF5733)")
    .setStyle(TextInputStyle.Short)
    .setMaxLength(20)
    .setRequired(false)
    .setPlaceholder("#5865F2");

  const imageInput = new TextInputBuilder()
    .setCustomId("embed_image")
    .setLabel("URL da imagem")
    .setStyle(TextInputStyle.Short)
    .setRequired(false);

  const footerInput = new TextInputBuilder()
    .setCustomId("embed_footer")
    .setLabel("Rodapé")
    .setStyle(TextInputStyle.Short)
    .setMaxLength(2048)
    .setRequired(false);

  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(titleInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(descInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(colorInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(imageInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(footerInput)
  );

  await interaction.showModal(modal);
}

export async function handleEmbedModal(
  interaction: ModalSubmitInteraction
): Promise<void> {
  // extrair o channelId do customId
  const channelId = interaction.customId.replace("embed_modal_", "");

  const title = interaction.fields.getTextInputValue("embed_title");
  const description =
    interaction.fields.getTextInputValue("embed_description") || null;
  const colorRaw =
    interaction.fields.getTextInputValue("embed_color") || null;
  const imageUrl =
    interaction.fields.getTextInputValue("embed_image") || null;
  const footer =
    interaction.fields.getTextInputValue("embed_footer") || null;

  const embed = new EmbedBuilder().setTitle(title).setTimestamp();

  if (description) embed.setDescription(description);
  if (colorRaw) {
    try {
      embed.setColor(parseColor(colorRaw));
    } catch {
      embed.setColor(0x5865f2); // blurple por defeito
    }
  } else {
    embed.setColor(0x5865f2);
  }
  if (imageUrl) embed.setImage(imageUrl);
  if (footer) embed.setFooter({ text: footer });

  // pré-visualização com botões confirmar/cancelar
  const confirmRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`embed_confirm_${channelId}`)
      .setLabel("✅ Enviar")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId("embed_cancel")
      .setLabel("❌ Cancelar")
      .setStyle(ButtonStyle.Danger)
  );

  await interaction.reply({
    content: "**Pré-visualização do embed:**",
    embeds: [embed],
    components: [confirmRow],
    ephemeral: true,
  });
}

// --- /quickembed -----------------------------------------------------------

async function handleQuickEmbedCommand(
  interaction: ChatInputCommandInteraction
): Promise<void> {
  const title = interaction.options.getString("titulo", true);
  const description = interaction.options.getString("descricao");
  const colorRaw = interaction.options.getString("cor");
  const imageUrl = interaction.options.getString("imagem");
  const thumbnailUrl = interaction.options.getString("thumbnail");
  const footer = interaction.options.getString("rodape");
  const targetChannel = (interaction.options.getChannel("canal") ??
    interaction.channel) as TextChannel;

  const embed = new EmbedBuilder().setTitle(title).setTimestamp();

  if (description) embed.setDescription(description);
  if (colorRaw) {
    try {
      embed.setColor(parseColor(colorRaw));
    } catch {
      embed.setColor(0x5865f2);
    }
  } else {
    embed.setColor(0x5865f2);
  }
  if (imageUrl) embed.setImage(imageUrl);
  if (thumbnailUrl) embed.setThumbnail(thumbnailUrl);
  if (footer) embed.setFooter({ text: footer });

  await targetChannel.send({ embeds: [embed] });

  await interaction.reply({
    content: `✅ Embed enviado para ${targetChannel}.`,
    ephemeral: true,
  });
}

// --- /editembed ------------------------------------------------------------

async function handleEditEmbedCommand(
  interaction: ChatInputCommandInteraction
): Promise<void> {
  const messageId = interaction.options.getString("mensagem_id", true);
  const targetChannel = (interaction.options.getChannel("canal") ??
    interaction.channel) as TextChannel;

  try {
    const message = await targetChannel.messages.fetch(messageId);

    if (message.author.id !== interaction.client.user?.id) {
      await interaction.reply({
        content: "❌ Só posso editar mensagens que eu tenha enviado.",
        ephemeral: true,
      });
      return;
    }

    if (message.embeds.length === 0) {
      await interaction.reply({
        content: "❌ Essa mensagem não contém nenhum embed.",
        ephemeral: true,
      });
      return;
    }

    // abrir modal pré-preenchido com o conteúdo atual
    const existingEmbed = message.embeds[0];

    const modal = new ModalBuilder()
      .setCustomId(`editembed_modal_${targetChannel.id}_${messageId}`)
      .setTitle("Editar Embed");

    const titleInput = new TextInputBuilder()
      .setCustomId("embed_title")
      .setLabel("Título")
      .setStyle(TextInputStyle.Short)
      .setMaxLength(256)
      .setValue(existingEmbed.title ?? "")
      .setRequired(true);

    const descInput = new TextInputBuilder()
      .setCustomId("embed_description")
      .setLabel("Descrição")
      .setStyle(TextInputStyle.Paragraph)
      .setMaxLength(4000)
      .setValue(existingEmbed.description ?? "")
      .setRequired(false);

    const colorInput = new TextInputBuilder()
      .setCustomId("embed_color")
      .setLabel("Cor (hex: #FF5733)")
      .setStyle(TextInputStyle.Short)
      .setMaxLength(20)
      .setValue(
        existingEmbed.hexColor ?? "#5865F2"
      )
      .setRequired(false);

    const imageInput = new TextInputBuilder()
      .setCustomId("embed_image")
      .setLabel("URL da imagem")
      .setStyle(TextInputStyle.Short)
      .setValue(existingEmbed.image?.url ?? "")
      .setRequired(false);

    const footerInput = new TextInputBuilder()
      .setCustomId("embed_footer")
      .setLabel("Rodapé")
      .setStyle(TextInputStyle.Short)
      .setMaxLength(2048)
      .setValue(existingEmbed.footer?.text ?? "")
      .setRequired(false);

    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(titleInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(descInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(colorInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(imageInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(footerInput)
    );

    await interaction.showModal(modal);
  } catch {
    await interaction.reply({
      content: "❌ Não consegui encontrar essa mensagem. Verifica o ID e o canal.",
      ephemeral: true,
    });
  }
}

export async function handleEditEmbedModal(
  interaction: ModalSubmitInteraction
): Promise<void> {
  // customId formato: editembed_modal_<channelId>_<messageId>
  const parts = interaction.customId.replace("editembed_modal_", "").split("_");
  const channelId = parts[0];
  const messageId = parts[1];

  const title = interaction.fields.getTextInputValue("embed_title");
  const description =
    interaction.fields.getTextInputValue("embed_description") || null;
  const colorRaw =
    interaction.fields.getTextInputValue("embed_color") || null;
  const imageUrl =
    interaction.fields.getTextInputValue("embed_image") || null;
  const footer =
    interaction.fields.getTextInputValue("embed_footer") || null;

  try {
    const channel = (await interaction.client.channels.fetch(
      channelId
    )) as TextChannel;
    const message = await channel.messages.fetch(messageId);
    const existing = message.embeds[0];

    const embed = new EmbedBuilder().setTitle(title).setTimestamp();

    if (description) embed.setDescription(description);
    if (colorRaw) {
      try {
        embed.setColor(parseColor(colorRaw));
      } catch {
        embed.setColor(0x5865f2);
      }
    } else {
      embed.setColor(0x5865f2);
    }
    if (imageUrl) embed.setImage(imageUrl);
    if (footer) embed.setFooter({ text: footer });

    // preservar partes que o modal não edita
    if (existing?.author) embed.setAuthor(existing.author);
    if (existing?.thumbnail) embed.setThumbnail(existing.thumbnail.url);
    if (existing?.url) embed.setURL(existing.url);
    if (existing?.fields.length) {
      embed.addFields(
        existing.fields.map((f) => ({
          name: f.name,
          value: f.value,
          inline: f.inline,
        }))
      );
    }

    await message.edit({ embeds: [embed] });

    await interaction.reply({
      content: "✅ Embed atualizado com sucesso.",
      ephemeral: true,
    });
  } catch (err) {
    console.error("[commands] erro ao editar embed:", err);
    await interaction.reply({
      content: "❌ Erro ao editar o embed.",
      ephemeral: true,
    });
  }
}

// --- /announce -------------------------------------------------------------

async function handleAnnounceCommand(
  interaction: ChatInputCommandInteraction
): Promise<void> {
  const title = interaction.options.getString("titulo", true);
  const message = interaction.options.getString("mensagem", true);
  const colorRaw = interaction.options.getString("cor");
  const imageUrl = interaction.options.getString("imagem");
  const mention = interaction.options.getBoolean("mencionar") ?? false;
  const targetChannel = (interaction.options.getChannel("canal") ??
    interaction.channel) as TextChannel;

  const embed = new EmbedBuilder()
    .setTitle(`📢 ${title}`)
    .setDescription(message)
    .setColor(colorRaw ? parseColor(colorRaw) : 0xfee75c) // amarelo por defeito para anúncios
    .setTimestamp()
    .setFooter({ text: `Anunciado por ${interaction.user.displayName}` });

  if (imageUrl) embed.setImage(imageUrl);

  const content = mention ? "@everyone" : undefined;
  await targetChannel.send({ content, embeds: [embed] });

  await interaction.reply({
    content: `✅ Anúncio enviado para ${targetChannel}.`,
    ephemeral: true,
  });
}

// --- /help -----------------------------------------------------------------

async function handleHelpCommand(
  interaction: ChatInputCommandInteraction
): Promise<void> {
  const embed = new EmbedBuilder()
    .setTitle("📋 Comandos do CIAAC Bot")
    .setColor(0x5865f2)
    .setDescription(
      "Aqui estão todos os comandos disponíveis.\n" +
      "Para mais detalhes, consulta o [README](https://github.com/diogor0d/ciaac-bot/blob/main/README.md)."
    )
    .addFields(
      {
        name: "🖼️ Embeds & Anúncios",
        value: [
          "`/embed` — Criar embed personalizado via modal (com preview)",
          "`/quickembed` — Embed rápido com parâmetros inline",
          "`/editembed` — Editar um embed já enviado pelo bot",
          "`/announce` — Enviar anúncio formatado (com @everyone opcional)",
        ].join("\n"),
      },
    );

  if (config.enableBirthdays) {
    embed.addFields({
      name: "🎂 Aniversários",
      value: [
        "`/birthday set <dia> <mes>` — Registar o teu aniversário",
        "`/birthday remove` — Remover o teu aniversário",
        "`/birthday list` — Ver todos os aniversários registados",
        "`/birthday check` — Verificar aniversários de hoje",
      ].join("\n"),
    });
  }

  if (config.enableCalendar) {
    embed.addFields({
      name: "📅 Calendário",
      value: [
        "`/events` — Ver próximos eventos do calendário",
        "`/events quantidade:<n>` — Mostrar até N eventos (max 10)",
      ].join("\n"),
    });
  }

  embed.addFields({
    name: "❓ Utilitários",
    value: "`/help` — Mostra esta mensagem",
  });

  embed.setFooter({ text: "CIAAC Bot" }).setTimestamp();

  await interaction.reply({ embeds: [embed], ephemeral: true });
}

// ---------------------------------------------------------------------------
// utilitários
// ---------------------------------------------------------------------------

function parseColor(input: string): ColorResolvable {
  const trimmed = input.trim();

  // hex (#FF5733 ou FF5733)
  const hexMatch = trimmed.match(/^#?([0-9a-fA-F]{6})$/);
  if (hexMatch) {
    return parseInt(hexMatch[1], 16);
  }

  // nomes de cor comuns
  const colorNames: Record<string, number> = {
    red: 0xff0000,
    green: 0x00ff00,
    blue: 0x0000ff,
    yellow: 0xffff00,
    purple: 0x800080,
    orange: 0xff8c00,
    pink: 0xff69b4,
    white: 0xffffff,
    black: 0x000000,
    blurple: 0x5865f2,
    instagram: 0xe1306c,
  };

  const lower = trimmed.toLowerCase();
  if (lower in colorNames) {
    return colorNames[lower];
  }

  return 0x5865f2; // blurple por defeito
}
