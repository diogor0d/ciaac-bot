import * as fs from "fs";
import * as path from "path";

const DATA_DIR = path.resolve(process.cwd(), "data");
const STORE_FILE = path.join(DATA_DIR, "seen-posts.json");

/** limite de IDs guardados — evita crescimento indefinido do ficheiro */
const MAX_SEEN_POSTS = 1000;

interface StoreData {
  /** conjunto de IDs de publicações (shortcodes) que já foram enviadas para o Discord */
  seenIds: string[];
}

/**
 * armazenamento simples em ficheiro JSON que regista quais as publicações
 * do Instagram que já foram enviadas para o Discord, evitando mensagens duplicadas.
 */
export class PostStore {
  private seen: Set<string>;

  constructor() {
    this.seen = new Set();
    this.load();
  }

  /** retorna `true` se esta publicação ainda NÃO foi vista. */
  isNew(postId: string): boolean {
    return !this.seen.has(postId);
  }

  /** marca uma publicação como vista e guarda no disco. */
  markSeen(postId: string): void {
    this.seen.add(postId);
    this.prune();
    this.save();
  }

  /** número de publicações que estamos a acompanhar. */
  get size(): number {
    return this.seen.size;
  }

  // ---- persistência --------------------------------------------------------

  private load(): void {
    try {
      if (!fs.existsSync(STORE_FILE)) return;

      const raw = fs.readFileSync(STORE_FILE, "utf-8");
      const data: StoreData = JSON.parse(raw);

      if (Array.isArray(data.seenIds)) {
        this.seen = new Set(data.seenIds);
        console.log(`[store] Loaded ${this.seen.size} seen post(s).`);
      }
    } catch (err) {
      console.warn("[store] Could not load store file, starting fresh.", err);
    }
  }

  private save(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }

      const data: StoreData = { seenIds: [...this.seen] };
      fs.writeFileSync(STORE_FILE, JSON.stringify(data, null, 2), "utf-8");
    } catch (err) {
      console.error("[store] Failed to save store file.", err);
    }
  }

  /** remove os IDs mais antigos (ordem de inserção) quando se ultrapassa o limite. */
  private prune(): void {
    const excess = this.seen.size - MAX_SEEN_POSTS;
    if (excess <= 0) return;

    const iterator = this.seen.values();
    for (let i = 0; i < excess; i++) {
      const oldest = iterator.next().value;
      if (oldest === undefined) break;
      this.seen.delete(oldest);
    }
  }
}
