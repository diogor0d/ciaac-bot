import * as http from "http";
import { timingSafeEqual } from "crypto";
import { config } from "../config";
import type { InstagramPost, PushProvider } from "./types";

const MAX_BODY_BYTES = 64 * 1024;

export class IftttProvider implements PushProvider {
  readonly name = "IFTTT Webhook";
  readonly mode = "push" as const;

  private server: http.Server | null = null;

  async startListening(onNewPost: (post: InstagramPost) => Promise<void>): Promise<void> {
    const port = config.webhookPort;
    const secret = config.webhookSecret;

    if (!secret) {
      throw new Error(
        "WEBHOOK_SECRET não está definido — recusar expor o endpoint webhook sem autenticação."
      );
    }

    this.server = http.createServer(async (req, res) => {
      // --- health check ---
      if (req.method === "GET" && req.url === "/health") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ status: "ok", provider: "ifttt" }));
        return;
      }

      // --- webhook endpoint ---
      if (req.method === "POST" && req.url === "/webhook/ifttt") {
        const url = new URL(req.url, `http://localhost:${port}`);
        if (!isAuthorized(url, req, secret)) {
          console.warn("[ifttt] webhook rejeitado — segredo inválido.");
          respondError(res, 401, "segredo inválido");
          return;
        }

        try {
          const body = await readBody(req);
          const data = JSON.parse(body);
          const post = this.parseIftttPayload(data);

          console.log(`[ifttt] nova publicação recebida: ${post.shortcode}`);

          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ success: true }));

          await onNewPost(post);
        } catch (err) {
          console.error("[ifttt] erro ao processar webhook:", err);
          respondError(res, errorStatus(err), "payload inválido");
        }
        return;
      }

      // --- manual post (para testes; desativado por defeito) ---
      if (
        config.enableManualWebhook &&
        req.method === "POST" &&
        req.url?.startsWith("/webhook/manual")
      ) {
        const url = new URL(req.url, `http://localhost:${port}`);
        if (!isAuthorized(url, req, secret)) {
          respondError(res, 401, "segredo inválido");
          return;
        }

        try {
          const body = await readBody(req);
          const data = JSON.parse(body);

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
          respondError(res, errorStatus(err), "payload inválido");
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
   */
  private parseIftttPayload(data: any): InstagramPost {
    if (typeof data !== "object" || data === null) {
      throw new Error("payload não é um objeto JSON");
    }

    const permalink: string = data.url ?? data.Url ?? data.permalink ?? "";
    const sourceUrl: string =
      data.sourceUrl ?? data.SourceUrl ?? data.source_url ?? data.imageUrl ?? "";
    const caption: string = data.caption ?? data.Caption ?? "";
    const createdAt: string = data.createdAt ?? data.CreatedAt ?? data.created_at ?? "";

    const shortcodeMatch = permalink.match(/\/p\/([^/?]+)/);
    const shortcode = shortcodeMatch?.[1] ?? `ifttt-${Date.now()}`;

    let timestamp = Math.floor(Date.now() / 1000);
    if (createdAt) {
      const parsed = new Date(createdAt);
      if (!isNaN(parsed.getTime())) {
        timestamp = Math.floor(parsed.getTime() / 1000);
      }
    }

    let imageUrl = sourceUrl;
    if (!imageUrl && typeof data.embedCode === "string") {
      const imgMatch = data.embedCode.match(/src=["']([^"']+)["']/);
      if (imgMatch) imageUrl = imgMatch[1];
    }

    if (!permalink && !imageUrl) {
      throw new Error("payload sem permalink nem imagem utilizável");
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

function isAuthorized(url: URL, req: http.IncomingMessage, secret: string): boolean {
  const querySecret = url.searchParams.get("secret") ?? "";
  const headerSecret = (req.headers["x-webhook-secret"] as string | undefined) ?? "";

  if (!querySecret && !headerSecret) return false;

  return safeEqual(querySecret, secret) || safeEqual(headerSecret, secret);
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf-8");
  const bb = Buffer.from(b, "utf-8");

  if (ab.length !== bb.length || ab.length === 0) return false;

  return timingSafeEqual(ab, bb);
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let received = 0;

    req.on("data", (chunk: Buffer) => {
      received += chunk.length;
      if (received > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("payload demasiado grande"), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    req.on("error", reject);
  });
}

function errorStatus(err: unknown): number {
  return (err as { statusCode?: number })?.statusCode ?? 400;
}

function respondError(res: http.ServerResponse, status: number, message: string): void {
  if (res.headersSent || res.writableEnded) return;
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: message }));
}
