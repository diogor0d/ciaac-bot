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

/**
 * interface que todos os providers de dados do Instagram devem implementar.
 *
 * existem dois modos de operação:
 *  - **polling**: o provider implementa `fetchLatestPosts` e o bot chama-o periodicamente.
 *  - **push**: o provider implementa `startListening` e notifica o bot via callback.
 */
export interface InstagramProvider {
  /** nome legível do provider (para logs) */
  readonly name: string;

  /** modo de operação — `poll` para verificações periódicas, `push` para webhooks */
  readonly mode: "poll" | "push";

  /**
   * (modo poll) obtém as publicações mais recentes.
   * só é chamado se `mode === "poll"`.
   */
  fetchLatestPosts?(): Promise<InstagramPost[]>;

  /**
   * (modo push) inicia a escuta de eventos (ex.: servidor HTTP para webhooks).
   * chama `onNewPost` sempre que uma nova publicação é detetada.
   * só é chamado se `mode === "push"`.
   */
  startListening?(onNewPost: (post: InstagramPost) => Promise<void>): Promise<void>;

  /**
   * (modo push) para a escuta de eventos e limpa recursos.
   */
  stopListening?(): Promise<void>;
}
