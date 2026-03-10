import * as http from "http";
import { config } from "../config";
import type { InstagramPost, InstagramProvider } from "./types";

/**
 * provider que recebe webhooks do IFTTT (modo push).
 *
 * funciona assim:
 *  1. o bot abre um servidor HTTP na porta configurada (WEBHOOK_PORT).
 *  2. no IFTTT, cria-se um applet: Instagram "any new photo by you" -> Webhooks "make a web request".
 *  3. o IFTTT faz POST para http://<teu-ip>:<porta>/webhook/ifttt com os dados da publicação.
 *  4. o bot formata o embed personalizado e publica no Discord.
 *
 * o webhook aceita JSON com os campos que o IFTTT envia (ou custom JSON).
 * um segredo (WEBHOOK_SECRET) protege o endpoint contra acessos não autorizados.
 */
export class IftttProvider implements InstagramProvider {
  readonly name = "IFTTT Webhook";
  readonly mode = "push" as const;

  private server: http.Server | null = null;

  async startListening(onNewPost: (post: InstagramPost) => Promise<void>): Promise<void> {
    const port = config.webhookPort;
    const secret = config.webhookSecret;

    this.server = http.createServer(async (req, res) => {
      // --- health check ---
      if (req.method === "GET" && req.url === "/health") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ status: "ok", provider: "ifttt" }));
        return;
      }

      // --- webhook endpoint ---
      if (req.method === "POST" && req.url === "/webhook/ifttt") {
        // verificar segredo via query param ou header
        const url = new URL(req.url, `http://localhost:${port}`);
        const querySecret = url.searchParams.get("secret");
        const headerSecret = req.headers["x-webhook-secret"] as string | undefined;

        if (secret && querySecret !== secret && headerSecret !== secret) {
          console.warn("[ifttt] webhook rejeitado — segredo inválido.");
          res.writeHead(401, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "segredo inválido" }));
          return;
        }

        try {
          const body = await readBody(req);
          const data = JSON.parse(body);
          const post = this.parseIftttPayload(data);

          console.log(`[ifttt] nova publicação recebida: ${post.shortcode}`);

          // responder ao IFTTT rapidamente antes de processar
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ success: true }));

          // processar assincronamente
          await onNewPost(post);
        } catch (err) {
          console.error("[ifttt] erro ao processar webhook:", err);
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "payload inválido" }));
        }
        return;
      }

      // --- manual post (para testes) ---
      if (req.method === "POST" && req.url?.startsWith("/webhook/manual")) {
        const url = new URL(req.url, `http://localhost:${port}`);
        const querySecret = url.searchParams.get("secret");
        const headerSecret = req.headers["x-webhook-secret"] as string | undefined;

        if (secret && querySecret !== secret && headerSecret !== secret) {
          res.writeHead(401, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "segredo inválido" }));
          return;
        }

        try {
          const body = await readBody(req);
          const data = JSON.parse(body);

          // aceita formato direto InstagramPost
          const post: InstagramPost = {
            id: data.id ?? `manual-${Date.now()}`,
            shortcode: data.shortcode ?? `manual-${Date.now()}`,
            caption: data.caption ?? "",
            imageUrl: data.imageUrl ?? data.image_url ?? "",
            timestamp: data.timestamp ?? Math.floor(Date.now() / 1000),
            permalink: data.permalink ?? "",
            isVideo: data.isVideo ?? data.is_video ?? false,
            likes: data.likes,
          };

          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ success: true }));

          await onNewPost(post);
        } catch (err) {
          console.error("[ifttt] erro no webhook manual:", err);
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "payload inválido" }));
        }
        return;
      }

      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "endpoint não encontrado" }));
    });

    return new Promise((resolve) => {
      this.server!.listen(port, () => {
        console.log(`[ifttt] servidor webhook a escutar na porta ${port}`);
        console.log(`[ifttt] endpoint: POST http://localhost:${port}/webhook/ifttt?secret=<segredo>`);
        console.log(`[ifttt] health:   GET  http://localhost:${port}/health`);
        resolve();
      });
    });
  }

  async stopListening(): Promise<void> {
    return new Promise((resolve) => {
      if (this.server) {
        this.server.close(() => {
          console.log("[ifttt] servidor webhook encerrado.");
          resolve();
        });
      } else {
        resolve();
      }
    });
  }

  /**
   * converte o payload do IFTTT para o formato InstagramPost.
   *
   * campos disponíveis no IFTTT para o trigger "any new photo by you":
   *  - {{Caption}}      — legenda
   *  - {{Url}}          — permalink
   *  - {{SourceUrl}}    — url direto da imagem
   *  - {{CreatedAt}}    — data (ex.: "February 28, 2026 at 03:45PM")
   *  - {{EmbedCode}}    — código HTML de embed (útil para extrair imagem)
   *
   * no IFTTT, configura o webhook assim:
   *  URL:    http://<teu-ip>:<porta>/webhook/ifttt?secret=<segredo>
   *  Method: POST
   *  Content-Type: application/json
   *  Body:
   *  {
   *    "caption": "{{Caption}}",
   *    "url": "{{Url}}",
   *    "sourceUrl": "{{SourceUrl}}",
   *    "createdAt": "{{CreatedAt}}"
   *  }
   */
  private parseIftttPayload(data: any): InstagramPost {
    const permalink: string = data.url ?? data.Url ?? data.permalink ?? "";
    const sourceUrl: string = data.sourceUrl ?? data.SourceUrl ?? data.source_url ?? data.imageUrl ?? "";
    const caption: string = data.caption ?? data.Caption ?? "";
    const createdAt: string = data.createdAt ?? data.CreatedAt ?? data.created_at ?? "";

    // extrair shortcode do permalink
    const shortcodeMatch = permalink.match(/\/p\/([^/?]+)/);
    const shortcode = shortcodeMatch?.[1] ?? `ifttt-${Date.now()}`;

    // converter data do IFTTT para timestamp Unix
    let timestamp = Math.floor(Date.now() / 1000);
    if (createdAt) {
      const parsed = new Date(createdAt);
      if (!isNaN(parsed.getTime())) {
        timestamp = Math.floor(parsed.getTime() / 1000);
      }
    }

    // tentar extrair url da imagem do EmbedCode se sourceUrl estiver vazio
    let imageUrl = sourceUrl;
    if (!imageUrl && data.embedCode) {
      const imgMatch = (data.embedCode as string).match(/src=["']([^"']+)["']/);
      if (imgMatch) imageUrl = imgMatch[1];
    }

    return {
      id: shortcode,
      shortcode,
      caption,
      imageUrl,
      timestamp,
      permalink,
      isVideo: false, // IFTTT "any new photo" trigger é só fotos
      likes: undefined,
    };
  }
}

// ---------------------------------------------------------------------------
// utilitários
// ---------------------------------------------------------------------------

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}
