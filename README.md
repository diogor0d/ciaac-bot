<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&height=210&text=CIAAC%20Bot&fontSize=68&fontAlignY=36&desc=Instagram%20%E2%86%92%20Discord%20Bridge&descSize=17&descAlignY=56&color=gradient:833AB4,E1306C,F77737,FCAF45&animation=fadeIn&section=header" width="100%" alt="CIAAC Bot" />

<!-- badges -->

[![CI](https://img.shields.io/github/actions/workflow/status/diogor0d/ciaac-bot/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/diogor0d/ciaac-bot/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-22.x-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/typescript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![discord.js](https://img.shields.io/badge/discord.js-v14-5865F2?style=flat-square&logo=discord&logoColor=white)
![Docker](https://img.shields.io/badge/docker-compose%20pronto-2496ED?style=flat-square&logo=docker&logoColor=white)
![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-3DA639?style=flat-square)

**Monitoriza uma conta pública de Instagram e publica automaticamente novos posts como embeds num canal de Discord.**

Providers alternáveis · comandos slash para embeds personalizados · aniversários · calendário escolar

[✨ Funcionalidades](#-funcionalidades) · [🖼️ Pré-visualização](#-pré-visualização) · [🏗️ Arquitetura](#-arquitetura) · [🚀 Primeiros passos](#-primeiros-passos) · [⚙️ Configuração](#%EF%B8%8F-configura%C3%A7%C3%A3o) · [🤖 Comandos](#-comandos-slash)

</div>

<br />

---

## ✨ Funcionalidades

| | Funcionalidade | Descrição |
|---|---|---|
| 📸 | **Detecção de posts** | Fotos, carrosséis e reels numa conta pública de Instagram |
| 🔌 | **Provider alternável** | Graph API (polling) ou IFTTT (webhook push) — muda com uma variável |
| 💬 | **Embeds ricos** | Imagem, legenda, likes e link direto para o post |
| 🎂 | **Aniversários** | Registo por slash command e envio automático à meia-noite |
| 📅 | **Calendário** | Consulta dos próximos eventos de um Google Calendar público |
| 🛠️ | **Comandos slash** | `/embed`, `/quickembed`, `/editembed`, `/announce`, `/birthday`, `/events`, `/help` |
| ⏱️ | **Polling configurável** | Intervalo de verificação ajustável (1–59 min, modo Graph API) |
| 💾 | **Persistência** | IDs de posts já vistos guardados em disco (volume Docker) |
| 🔄 | **Retry automático** | Backoff exponencial em chamadas à Graph API, Google Calendar e Discord |
| ⏰ | **Timezone correta** | Crons e data "hoje" respeitam `CRON_TIMEZONE` (default `Europe/Lisbon`) |
| 🔐 | **Webhook protegido** | Segredo obrigatório com comparação timing-safe — o bot recusa arrancar sem ele |
| ⚙️ | **Feature toggles** | Ativa/desativa Instagram, aniversários e calendário via `.env` |

## 🖼️ Pré-visualização

O que chega ao teu canal em cada novo post:

```
╭───────────────────────────────────────────────╮
│ 🟣 @ciaacoimbra                               │
│                                               │
│ 📸 Novo Post                                  │
│                                               │
│ Já está tudo pronto para a receção de         │
│ amanhã! 🎉                                    │
│                                               │
│ ❤️ Likes: 214                                 │
│ ┌───────────────────────────────────────────┐ │
│ │                                           │ │
│ │              [ imagem do post ]           │ │
│ │                                           │ │
│ └───────────────────────────────────────────┘ │
│ Instagram — hoje às 14:32                     │
╰───────────────────────────────────────────────╯
```

## 🏗️ Arquitetura

```mermaid
flowchart LR
    subgraph fontes["📡 Fontes de dados"]
        G["📸 Instagram<br/>Graph API"]
        I["🔗 IFTTT<br/>Webhook"]
    end

    C["🤖 CIAAC Bot<br/><i>bot.ts</i>"]
    S[("💾 data/*.json")]
    D["💬 Discord<br/>#canal"]

    G -- "poll · cron" --> C
    I -- "push · HTTP POST" --> C
    C -- "embeds" --> D
    C --- S
```

Escolhe o provider com `INSTAGRAM_PROVIDER` no `.env`:

| Provider | Modo | Como funciona | Ideal quando… |
|----------|------|---------------|----------------|
| **Graph API** | Poll | Consulta a API oficial do Instagram a cada N minutos | Tens conta Meta Developer e a IG é Business/Creator |
| **IFTTT** | Push | O IFTTT faz POST num endpoint HTTP sempre que deteta um post novo | Queres zero dependências da Meta |

## 🚀 Primeiros passos

> [!IMPORTANT]
> Docker é **obrigatório**: [instalar Docker](https://docs.docker.com/get-docker/) + [Docker Compose](https://docs.docker.com/compose/).

<details>
<summary><b>Passo 1 — Criar o Bot no Discord</b></summary>

1. Ir ao [Discord Developer Portal](https://discord.com/developers/applications)
2. Clicar **New Application** → dar nome → **Create**
3. Na página **General Information**, copiar o **Application ID**
4. Ir a **Bot** → clicar **Reset Token** → copiar o **Token**
5. Ir a **OAuth2 → URL Generator**:
   - Scopes: **`bot`**, **`applications.commands`**
   - Bot Permissions: `Send Messages`, `Embed Links`, `Manage Messages`, `Read Message History`
6. Copiar o URL gerado e abri-lo para **convidar o bot** ao servidor

</details>

<details>
<summary><b>Passo 2 — Obter o Channel ID</b></summary>

1. No Discord: **User Settings → Advanced → Enable Developer Mode**
2. Clicar com botão direito no canal de texto pretendido → **Copy Channel ID**

</details>

<details open>
<summary><b>Passo 3 — Configurar o Provider Instagram</b></summary>

Escolhe **um** dos providers abaixo:

<details>
<summary><b>Opção A: IFTTT (recomendado — sem conta Meta Developer)</b></summary>

1. Criar conta em [ifttt.com](https://ifttt.com)
2. Criar nova **Applet**:
   - **IF**: Instagram → *"Any new photo by a specific user"* → preencher o username (ex: `ciaacoimbra`)
   - **THEN**: Webhooks → *"Make a web request"*
3. Configurar o webhook:

   | Campo | Valor |
   |-------|-------|
   | **URL** | `http://SEU_IP:3000/webhook/ifttt?secret=o_teu_segredo` |
   | **Method** | `POST` |
   | **Content Type** | `application/json` |
   | **Body** | ver abaixo |

   ```json
   {
     "Caption": "{{Caption}}",
     "Url": "{{Url}}",
     "SourceUrl": "{{SourceUrl}}",
     "CreatedAt": "{{CreatedAt}}",
     "EmbedCode": "{{EmbedCode}}"
   }
   ```

> [!WARNING]
> O `WEBHOOK_SECRET` é **obrigatório** neste modo — sem ele o bot recusa-se a arrancar, porque o endpoint fica exposto à internet.

> [!TIP]
> Para testes locais podes usar [ngrok](https://ngrok.com): `ngrok http 3000`

> Para testar manualmente o fluxo webhook, ativa `ENABLE_MANUAL_WEBHOOK=true` e faz POST para `/webhook/manual?secret=<segredo>` com um JSON no formato `InstagramPost`. Deixa desativado em produção.

</details>

<details>
<summary><b>Opção B: Instagram Graph API (oficial Meta)</b></summary>

1. A conta Instagram precisa de ser **Business** ou **Creator** e estar ligada a uma **Facebook Page**
2. Ir a [developers.facebook.com](https://developers.facebook.com) → **My Apps** → **Create App**
3. Adicionar o produto **Instagram Graph API**
4. No **Graph API Explorer**, pedir permissões `instagram_basic`, `pages_show_list`, `pages_read_engagement`
5. Gerar **User Access Token** e [trocar por long-lived token](https://developers.facebook.com/docs/instagram-basic-display-api/guides/long-lived-access-tokens/) (60 dias)

</details>

</details>

### Passo 4 — Configurar variáveis de ambiente

```bash
cp .env.example .env
```

Editar `.env` (referência completa na secção [⚙️ Configuração](#%EF%B8%8F-configura%C3%A7%C3%A3o)):

```env
DISCORD_BOT_TOKEN=o_teu_token
DISCORD_APP_ID=o_teu_application_id
DISCORD_CHANNEL_ID=o_id_do_canal
INSTAGRAM_USERNAME=ciaacoimbra

# Feature toggles (true/false — default: true)
ENABLE_INSTAGRAM=true
ENABLE_BIRTHDAYS=true
ENABLE_CALENDAR=true

# "ifttt" ou "graphapi" (só se ENABLE_INSTAGRAM=true)
INSTAGRAM_PROVIDER=ifttt

# só relevante para ifttt (WEBHOOK_SECRET é OBRIGATÓRIO neste modo)
WEBHOOK_PORT=3000
WEBHOOK_SECRET=um_segredo_qualquer

# só relevante para graphapi
POLL_INTERVAL_MINUTES=5
# INSTAGRAM_ACCESS_TOKEN=o_teu_long_lived_token
# INSTAGRAM_USER_ID=o_teu_ig_user_id

# canal onde os embeds de aniversário são enviados (só se ENABLE_BIRTHDAYS=true)
BIRTHDAY_CHANNEL_ID=o_id_do_canal_aniversarios

# Google Calendar (só se ENABLE_CALENDAR=true)
GOOGLE_API_KEY=a_tua_chave_api_google
GOOGLE_CALENDAR_ID=o_id_do_calendario@group.calendar.google.com
```

### Passo 5 — Executar

```bash
# Desenvolvimento (hot reload — src/ montado como volume)
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build

# Produção
docker compose up -d --build

# Logs
docker compose logs -f

# Parar
docker compose down
```

```bash
# Atualizar para nova versão
git pull && docker compose up -d --build
```

> [!NOTE]
> Os dados de persistência (`seen-posts.json`, `birthdays.json`) ficam no volume Docker `bot-data` e sobrevivem a reinicializações e atualizações da imagem.

## ⚙️ Configuração

Referência completa das variáveis do `.env`:

| Variável | Default | Descrição |
|----------|---------|-----------|
| `DISCORD_BOT_TOKEN` | — | Token do bot (**obrigatório**) |
| `DISCORD_APP_ID` | — | Application ID (**obrigatório**) |
| `DISCORD_CHANNEL_ID` | — | Canal de destino dos posts do Instagram |
| `ENABLE_INSTAGRAM` | `true` | Liga/desliga a integração Instagram |
| `ENABLE_BIRTHDAYS` | `true` | Liga/desliga os aniversários |
| `ENABLE_CALENDAR` | `true` | Liga/desliga o Google Calendar |
| `INSTAGRAM_USERNAME` | — | Conta a monitorizar (sem `@`) |
| `INSTAGRAM_PROVIDER` | `graphapi` | `"graphapi"` ou `"ifttt"` |
| `BACKFILL_ON_START` | `false` | `true` = na 1.ª execução publica o histórico existente |
| `POLL_INTERVAL_MINUTES` | `5` | Intervalo de polling em minutos (1–59, modo graphapi) |
| `INSTAGRAM_ACCESS_TOKEN` | — | Long-lived token (obrigatório no modo graphapi) |
| `INSTAGRAM_USER_ID` | auto | IG user ID (auto-detectado se omitido) |
| `WEBHOOK_PORT` | `3000` | Porta do servidor webhook (modo ifttt) |
| `WEBHOOK_SECRET` | — | Segredo do webhook (**obrigatório** no modo ifttt) |
| `ENABLE_MANUAL_WEBHOOK` | `false` | Expõe `/webhook/manual` para testes |
| `CRON_TIMEZONE` | `Europe/Lisbon` | Timezone dos crons e da data "hoje" |
| `BIRTHDAY_CHANNEL_ID` | — | Canal das mensagens de aniversário |
| `GOOGLE_API_KEY` | — | Chave de API Google (calendário público) |
| `GOOGLE_CALENDAR_ID` | — | ID do calendário (`xxxx@group.calendar.google.com`) |

> As variáveis exigidas por cada feature ativa são validadas no arranque — falta alguma, o bot diz exatamente qual e sai.

## 🤖 Comandos slash

### 🖼️ Embeds & Anúncios

> Requerem permissão **Manage Messages**.

| Comando | Descrição |
|---------|----------|
| `/embed` | Abre um modal para criar um embed personalizado (título, descrição, cor, imagem, rodapé) com pré-visualização antes de enviar |
| `/quickembed` | Cria um embed inline com parâmetros diretos — ideal para uso rápido |
| `/editembed` | Edita um embed já enviado pelo bot (por Message ID), preservando autor, thumbnail e campos |
| `/announce` | Envia um anúncio formatado com opção de mencionar @everyone |

### 🎂 Aniversários

| Comando | Descrição |
|---------|----------|
| `/birthday set <dia> <mes>` | Regista o teu aniversário |
| `/birthday remove` | Remove o teu aniversário |
| `/birthday list` | Mostra todos os aniversários registados |
| `/birthday check` | Verifica os aniversários de hoje |

> Verificação automática todos os dias à meia-noite (`CRON_TIMEZONE`). Aniversários a 29 de fevereiro celebram-se a 28 de fevereiro em anos não bissextos.

### 📅 Calendário

| Comando | Descrição |
|---------|----------|
| `/events` | Mostra os próximos eventos do Google Calendar (default: 5) |
| `/events quantidade:<n>` | Mostra até N eventos (máx. 10) |

### ❓ Utilitários

| Comando | Descrição |
|---------|----------|
| `/help` | Mostra a lista de comandos disponíveis |

## 📁 Estrutura do projeto

```
ciaac-bot/
├── src/
│   ├── providers/
│   │   ├── types.ts       # interfaces InstagramPost & provider (union poll/push)
│   │   ├── graphapi.ts    # provider Graph API (modo poll)
│   │   ├── ifttt.ts       # provider IFTTT webhook (modo push)
│   │   └── index.ts       # barrel export
│   ├── config.ts          # carregamento e validação de variáveis de ambiente
│   ├── retry.ts           # retry com backoff exponencial
│   ├── commands.ts        # definição e registo de slash commands
│   ├── birthday.ts        # sistema de aniversários (store, comandos, cron)
│   ├── calendar.ts        # consulta de eventos do Google Calendar
│   ├── bot.ts             # cliente Discord, routing de interações, envio de embeds
│   ├── store.ts           # persistência JSON de IDs de posts vistos
│   └── index.ts           # entry point — factory de providers + wiring
├── data/                  # criado em runtime — seen-posts.json e birthdays.json
├── .github/workflows/     # CI (typecheck + audit)
├── Dockerfile
├── docker-compose.yml
├── docker-compose.dev.yml
├── .env.example           # template para .env
└── package.json
```

## 🧰 Stack

| Tecnologia | Uso |
|------------|-----|
| [TypeScript](https://www.typescript.org) (strict) | Linguagem, compilado para Node 22 |
| [discord.js](https://discord.js.org) v14 | Gateway, slash commands, modals, buttons, embeds |
| [node-cron](https://github.com/node-cron/node-cron) | Agendamento de polling e verificação de aniversários |
| [cheerio](https://cheerio.js.org) | Parsing de HTML auxiliar |
| [Docker Compose](https://docs.docker.com/compose/) | Empacotamento, volumes e deploy |

## 📄 Licença

[MIT](LICENSE) — usa, modifica e partilha livremente.

<div align="center">
<img src="https://capsule-render.vercel.app/api?type=waving&height=100&section=footer&color=gradient:FCAF45,F77737,E1306C,833AB4" width="100%" />
</div>
