import type { Lang } from "@/data/idioma";
import type { Apartment } from "@/data/types";
import { mediaKind } from "@/lib/mediaKind";
import { isShort, readYoutubeLink, youtubeMiniatura, youtubePlayerUrl } from "@/lib/youtube";

/**
 * O que cada lugar de mídia do guia mostra. Os componentes só desenham o que estas funções dizem: o
 * projeto não renderiza componente em teste, então toda decisão de mídia mora aqui.
 */

/** O player do YouTube de um Vídeo do guia; `portrait` é o Short, em pé. */
export type YoutubeShown = { kind: "youtube"; miniatura: string; playerUrl: string; portrait: boolean };
/** Provisório, até o #86: o vídeo de arquivo, que o guia ainda toca no player de vídeo de arquivo. */
export type VideoFileShown = { kind: "videoFile"; src: string };

/** O que aparece no lugar de um Vídeo do guia com o valor dado; `undefined` é nada. */
function videoShown(value: string, lang: Lang): YoutubeShown | VideoFileShown | undefined {
  const link = readYoutubeLink(value);
  if (link.ok) {
    return {
      kind: "youtube",
      miniatura: youtubeMiniatura(link),
      playerUrl: youtubePlayerUrl(link, lang),
      portrait: isShort(link),
    };
  }
  return mediaKind(value) === "videoFile" ? { kind: "videoFile", src: value } : undefined;
}

/** O que o guia montado mostra em cada lugar de mídia, no idioma dado. */
export function guideMedia(guide: Apartment, lang: Lang): { tour?: YoutubeShown | VideoFileShown } {
  // O Tour próprio preenchido vence o do prédio antes de se saber o que ele é: se não for vídeo,
  // o lugar fica vazio.
  const tour = guide.homeVideo?.trim() || guide.home.video?.trim();
  return { tour: tour ? videoShown(tour, lang) : undefined };
}
