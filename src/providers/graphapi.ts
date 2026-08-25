import { config } from "../config";
import { withRetry } from "../retry";
import type { InstagramPost, PollProvider } from "./types";

/**
 * provider que usa a Graph API oficial do Instagram (modo polling).
 * requer INSTAGRAM_ACCESS_TOKEN no .env.
 */
export class GraphApiProvider implements PollProvider {
  readonly name = "Graph API";
  readonly mode = "poll" as const;

  async fetchLatestPosts(): Promise<InstagramPost[]> {
    const token = config.instagramAccessToken;
    if (!token) throw new Error("INSTAGRAM_ACCESS_TOKEN não está definido.");

    const igUserId = config.instagramUserId || (await this.resolveUserId(token));

    const fields =
      "id,caption,media_type,media_url,permalink,timestamp,thumbnail_url,like_count";
    const url = `https://graph.instagram.com/v21.0/${igUserId}/media?fields=${fields}&limit=12`;

    const json = await withRetry(async () => {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const body = await res.text();
        throw new Error(`HTTP ${res.status}: ${body.slice(0, 200)}`);
      }
      return (await res.json()) as any;
    });

    const items: any[] = json.data ?? [];

    console.log(`[graphapi] obtidas ${items.length} publicação(ões).`);

    return items.map(
      (item): InstagramPost => ({
        id: item.id,
        shortcode: this.extractShortcode(item.permalink),
        caption: item.caption ?? "",
        imageUrl: item.media_url ?? item.thumbnail_url ?? "",
        timestamp: Math.floor(new Date(item.timestamp).getTime() / 1000),
        permalink: item.permalink,
        isVideo: item.media_type === "VIDEO",
        likes: item.like_count,
      })
    );
  }

  private async resolveUserId(token: string): Promise<string> {
    const url = "https://graph.instagram.com/v21.0/me?fields=id,username";

    return withRetry(async () => {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new Error(`não foi possível resolver o ID do utilizador IG: HTTP ${res.status}`);
      }
      const json = (await res.json()) as any;
      return json.id as string;
    });
  }

  private extractShortcode(permalink: string): string {
    const match = permalink.match(/\/p\/([^/]+)/);
    return match?.[1] ?? permalink;
  }
}
