# CIAAC Bot — Instagram → Discord Bridge

Bot Discord que monitoriza uma conta pública de Instagram e publica automaticamente novos posts como embeds num canal Discord. Inclui sistema de providers alternáveis (Graph API / IFTTT) e comandos slash para enviar embeds personalizados.

## Funcionalidades

- 📸 Deteta novos posts (fotos, carrosséis, reels) numa conta Instagram
- 🔌 **Provider alternável** — alterna entre Graph API (polling) e IFTTT (webhook push)
- 💬 Embeds ricos com imagem, legenda, likes e link direto
- 🎂 **Aniversários** — registo de aniversários com envio automático de embeds festivos
- � **Calendário** — consulta de próximos eventos de um Google Calendar público
- 🛠️ **Comandos slash** — `/embed`, `/quickembed`, `/editembed`, `/announce`, `/birthday`, `/events`, `/help`
- ⏱️ Intervalo de polling configurável (Graph API)
- 💾 Persistência de IDs de posts já vistos em disco
- 🔄 Retry automático & shutdown gracioso
- ⚙️ **Features selecionaveis com toggles** — ativa/desativa Instagram, aniversários e calendário via `.env`

---

## Pré-requisitos

- Um **Discord Bot Token** + **Application ID** ([criar aqui](https://discord.com/developers/applications))
- Uma conta Instagram **pública** para monitorizar
- (Opcional) Conta [IFTTT](https://ifttt.com) para o provider webhook

- **Docker** (obrigatório): [Docker](https://docs.docker.com/get-docker/) + [Docker Compose](https://docs.docker.com/compose/)

---

## Arquitetura

```
                    ┌────────────────────────────────────────────┐
                    │              CIAAC Bot (Node.js)           │
                    │                                            │
┌──────────┐ poll   │  ┌──────────────┐     ┌───────────────┐   │  embed   ┌──────────┐
│ Graph API│◄───────│──│ GraphAPI     │     │               │   │─────────►│ Discord  │
│ (Meta)   │        │  │ Provider     │────►│   bot.ts      │   │          │ #canal   │
└──────────┘        │  └──────────────┘     │ (embeds +     │   │          └──────────┘
                    │                       │  slash cmds)  │   │
┌──────────┐ push   │  ┌──────────────┐     │               │   │
│  IFTTT   │───────►│──│ IFTTT        │────►│               │   │
│ Webhook  │ HTTP   │  │ Provider     │     └───────────────┘   │
└──────────┘        │  └──────────────┘                         │
                    └────────────────────────────────────────────┘
```

### Providers

| Provider | Modo | Como funciona |
|----------|------|---------------|
| **Graph API** | Poll | Consulta a API oficial do Instagram a cada N minutos |
| **IFTTT** | Push | Recebe webhooks HTTP quando o IFTTT deteta um novo post |

Configura-se com `INSTAGRAM_PROVIDER=graphapi` ou `INSTAGRAM_PROVIDER=ifttt` no `.env`.

---

## Setup

### Passo 1 — Criar o Bot no Discord

1. Ir ao [Discord Developer Portal](https://discord.com/developers/applications)
2. Clicar **New Application** → dar nome → **Create**
3. Na página **General Information**, copiar o **Application ID**
4. Ir a **Bot** → clicar **Reset Token** → copiar o **Token**
5. Ir a **OAuth2 → URL Generator**:
   - Scopes: **`bot`**, **`applications.commands`**
   - Bot Permissions: `Send Messages`, `Embed Links`, `Manage Messages`, `Read Message History`
6. Copiar o URL gerado e abri-lo para **convidar o bot** ao servidor

### Passo 2 — Obter o Channel ID

1. No Discord: **User Settings → Advanced → Enable Developer Mode**
2. Clicar com botão direito no canal de texto pretendido → **Copy Channel ID**

### Passo 3 — Configurar o Provider Instagram

Escolhe **um** dos providers abaixo e segue as instruções correspondentes.

#### Opção A: IFTTT (recomendado — sem necessidade de conta Meta Developer)

1. Criar conta em [ifttt.com](https://ifttt.com)
2. Criar nova **Applet**:
   - **IF**: Instagram → "Any new photo by a specific user" → preencher o username (ex: `ciaacoimbra`)
   - **THEN**: Webhooks → "Make a web request"
3. Configurar o webhook:
   - **URL**: `http://SEU_IP:3000/webhook/ifttt?secret=o_teu_segredo`
   - **Method**: `POST`
   - **Content Type**: `application/json`
   - **Body**:
     ```json
     {
       "Caption": "{{Caption}}",
       "Url": "{{Url}}",
       "SourceUrl": "{{SourceUrl}}",
       "CreatedAt": "{{CreatedAt}}",
       "EmbedCode": "{{EmbedCode}}"
     }
     ```

> O servidor precisa de estar acessível pela internet. Para testes locais podes usar [ngrok](https://ngrok.com): `ngrok http 3000`

#### Opção B: Instagram Graph API (oficial Meta)

1. A conta Instagram precisa de ser **Business** ou **Creator** e estar ligada a uma **Facebook Page**
2. Ir a [developers.facebook.com](https://developers.facebook.com) → **My Apps** → **Create App**
3. Adicionar o produto **Instagram Graph API**
4. No **Graph API Explorer**, pedir permissões `instagram_basic`, `pages_show_list`, `pages_read_engagement`
5. Gerar **User Access Token** e [trocar por long-lived token](https://developers.facebook.com/docs/instagram-basic-display-api/guides/long-lived-access-tokens/) (60 dias)

### Passo 4 — Configurar variáveis de ambiente

```bash
cp .env.example .env
```

Editar `.env`:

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

# só relevante para graphapi
POLL_INTERVAL_MINUTES=5

# só relevante para ifttt
WEBHOOK_PORT=3000
WEBHOOK_SECRET=um_segredo_qualquer

# só relevante para graphapi
# INSTAGRAM_ACCESS_TOKEN=o_teu_long_lived_token
# INSTAGRAM_USER_ID=o_teu_ig_user_id

# canal onde os embeds de aniversário são enviados (só se ENABLE_BIRTHDAYS=true)
BIRTHDAY_CHANNEL_ID=o_id_do_canal_aniversarios

# Google Calendar (só se ENABLE_CALENDAR=true)
GOOGLE_API_KEY=a_tua_chave_api_google
GOOGLE_CALENDAR_ID=o_id_do_calendario@group.calendar.google.com
```

### Passo 5 — Executar

#### Desenvolvimento (hot reload)

O código-fonte é montado como volume — qualquer alteração em `src/` reinicia o bot automaticamente:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

#### Produção

```bash
docker compose up -d --build
```

Logs:
```bash
docker compose logs -f
```

Parar:
```bash
docker compose down
```

Os dados de persistência (`seen-posts.json`) ficam guardados num volume Docker `bot-data` que sobrevive a reinicializações e atualizações da imagem.

Atualizar para nova versão:
```bash
git pull
docker compose up -d --build
```

---

## Comandos Slash

### Embeds & Anúncios

| Comando | Descrição |
|---------|----------|
| `/embed` | Abre um modal para criar embed personalizado (título, descrição, cor, imagem, thumbnail, rodapé). Mostra preview antes de enviar. |
| `/quickembed` | Cria embed inline com parâmetros diretos. Ideal para uso rápido. |
| `/editembed` | Edita um embed existente enviado pelo bot (por Message ID). Pré-preenche o modal. |
| `/announce` | Envia anúncio formatado com título e mensagem. Opção de mencionar @everyone. |

> Os comandos acima requerem permissão **Manage Messages**.

### Aniversários

| Comando | Descrição |
|---------|----------|
| `/birthday set <dia> <mes>` | Regista o teu aniversário. |
| `/birthday remove` | Remove o teu aniversário do sistema. |
| `/birthday list` | Mostra todos os aniversários registados. |
| `/birthday check` | Verifica se há aniversários hoje. |

> O bot verifica automaticamente os aniversários todos os dias à meia-noite e envia um embed festivo no canal configurado por `BIRTHDAY_CHANNEL_ID`.

### Calendário

| Comando | Descrição |
|---------|----------|
| `/events` | Mostra os próximos eventos do Google Calendar configurado (default: 5). |
| `/events quantidade:<n>` | Mostra até N eventos (máx. 10). |

### Utilitários

| Comando | Descrição |
|---------|----------|
| `/help` | Mostra a lista de comandos disponíveis do bot. |

---

## Estrutura do Projeto

```
ciaac-bot/
├── src/
│   ├── providers/
│   │   ├── types.ts       # interfaces InstagramPost & InstagramProvider
│   │   ├── graphapi.ts    # provider Graph API (modo poll)
│   │   ├── ifttt.ts       # provider IFTTT webhook (modo push)
│   │   └── index.ts       # barrel export
│   ├── config.ts          # carregamento e validação de variáveis de ambiente
│   ├── commands.ts        # definição e registo de slash commands
│   ├── birthday.ts        # sistema de aniversários (store, comandos, cron)
│   ├── calendar.ts        # consulta de eventos do Google Calendar
│   ├── bot.ts             # cliente Discord, routing de interações, envio de embeds
│   ├── store.ts           # persistência JSON de IDs de posts vistos
│   └── index.ts           # entry point — factory de providers + wiring
├── data/                  # criado em runtime — guarda seen-posts.json e birthdays.json
├── Dockerfile
├── docker-compose.yml
├── docker-compose.dev.yml
├── .env                   # segredos (git-ignored)
├── .env.example           # template para .env
├── package.json
├── tsconfig.json
└── README.md
```

---

## Licença

MIT
