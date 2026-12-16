import { isVideoUrl } from "@/lib/miniatura";
import { readYoutubeLink } from "@/lib/youtube";

/**
 * Os três tipos de um valor de mídia: `youtube` é o link de um vídeo do YouTube; `videoFile` é o
 * vídeo de arquivo, que aponta pela extensão para um arquivo no Blob ou no próprio site e espera a troca
 * por um link (ADR 0002); `photo` é todo o resto.
 */
export type MediaKind = "youtube" | "videoFile" | "photo";

/** O tipo de um valor de mídia; `undefined` se não houver mídia (valor vazio, nulo ou ausente). */
export function mediaKind(value: string | null | undefined): MediaKind | undefined {
  const text = value?.trim();
  if (!text) return undefined;
  if (readYoutubeLink(text).ok) return "youtube";
  return isVideoUrl(text) ? "videoFile" : "photo";
}
