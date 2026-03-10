#  stage 1: dependências (partilhado por dev e build)
FROM node:22-alpine AS deps

WORKDIR /app

COPY package*.json ./
RUN npm ci

#  stage 2: desenvolvimento (tsx watch + src montado como volume)
FROM node:22-alpine AS dev

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./

# src é montado como volume pelo docker-compose.dev.yml - não copiado aqui
CMD ["npx", "tsx", "watch", "src/index.ts"]

#  stage 3: build
FROM deps AS builder

WORKDIR /app

COPY tsconfig.json ./
COPY src ./src

RUN npm run build

# remove devDependencies para a imagem final ser mais leve
RUN npm prune --omit=dev

#  stage 2: runtime
FROM node:22-alpine AS runner

WORKDIR /app

# utilizador sem privilégios de root
RUN addgroup -S bot && adduser -S bot -G bot

# copiar apenas o necessário
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package.json ./

# diretoria de persistência (montada como volume)
RUN mkdir -p data && chown -R bot:bot /app

USER bot

# porta do webhook IFTTT (não tem efeito se INSTAGRAM_PROVIDER=graphapi)
EXPOSE 3000

CMD ["node", "dist/index.js"]
