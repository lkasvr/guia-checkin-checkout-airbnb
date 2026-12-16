import { isVideoUrl } from "@/lib/miniatura";
import { readYoutubeLink, type VideoLink } from "@/lib/youtube";

/**
 * Os três tipos de um valor de mídia: `youtube` é o link de um vídeo do YouTube; `videoFile` é o
 * vídeo de arquivo, que aponta pela extensão para um arquivo no Blob ou no próprio site e espera a troca
 * por um link (ADR 0002); `photo` é todo o resto.
 */
export type MediaKind = "youtube" | "videoFile" | "photo";

/** Um valor de mídia já lido: o vídeo do YouTube traz o link; a foto, por que não é um link de vídeo. */
export type MediaRead =
  | { kind: "youtube"; link: VideoLink }
  | { kind: "videoFile" }
  | { kind: "photo"; notVideo: string };

/** Lê um valor de mídia; `undefined` se não houver mídia (valor vazio, nulo ou ausente). */
export function readMedia(value: string | null | undefined): MediaRead | undefined {
  const text = value?.trim();
  if (!text) return undefined;
  const link = readYoutubeLink(text);
  if (link.ok) return { kind: "youtube", link };
  return isVideoUrl(text) ? { kind: "videoFile" } : { kind: "photo", notVideo: link.message };
}

/** Só o tipo de um valor de mídia; `undefined` se não houver mídia. */
export function mediaKind(value: string | null | undefined): MediaKind | undefined {
  return readMedia(value)?.kind;
}
