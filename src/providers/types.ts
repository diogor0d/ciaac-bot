/** tipo de publicação do Instagram partilhado entre todos os providers */
export interface InstagramPost {
  /** identificador único da publicação */
  id: string;
  /** shortcode da publicação usado nos URLs */
  shortcode: string;
  /** legenda / descrição da publicação */
  caption: string;
  /** url direto para a imagem ou miniatura da publicação */
  imageUrl: string;
  /** timestamp Unix (segundos) de quando a publicação foi feita */
  timestamp: number;
  /** permalink completo para a publicação */
  permalink: string;
  /** indica se a publicação é um vídeo/reel */
  isVideo: boolean;
  /** número de gostos (se disponível) */
  likes?: number;
}

interface ProviderBase {
  readonly name: string;
}

/**
 * provider de modo polling — o bot chama `fetchLatestPosts` periodicamente.
 */
export interface PollProvider extends ProviderBase {
  readonly mode: "poll";
  fetchLatestPosts(): Promise<InstagramPost[]>;
}

/**
 * provider de modo push — notifica o bot via callback (ex.: webhook HTTP).
 */
export interface PushProvider extends ProviderBase {
  readonly mode: "push";
  startListening(onNewPost: (post: InstagramPost) => Promise<void>): Promise<void>;
  stopListening(): Promise<void>;
}

export type InstagramProvider = PollProvider | PushProvider;
