"use client";

import Image from "next/image";
import { useState } from "react";
import type { YoutubeShown } from "@/data/guideMedia";
import { useLang } from "@/lib/i18n";
import { isVideoUrl, miniaturaToShow } from "@/lib/miniatura";
import { videoIsOffAir } from "@/lib/youtube";

/**
 * Tamanho do quadro: deitado (16:9) ou em pé (9:16), com no máximo 72% da altura da tela e no mínimo
 * 200×200 px, regra do YouTube. Abaixo de 356 px de largura, o deitado para em 200 px de altura e o
 * player põe as próprias faixas. A largura sai da altura máxima, para a proporção não mudar.
 */
const LANDSCAPE_FRAME = "aspect-video min-h-[200px] w-[min(100%,calc(72svh*16/9))]";
const PORTRAIT_FRAME = "aspect-[9/16] w-[min(100%,max(200px,calc(72svh*9/16)))]";

/**
 * Um Vídeo do guia do YouTube. Até o toque só há a Miniatura e o botão, e nenhum pedido ao YouTube
 * além dela; no toque, os dois saem da página e entra o player. Nada fica sobre o player, e os
 * cantos são pequenos para não cortar os controles: regras do YouTube. `onOffAir` avisa que o vídeo
 * saiu do ar, e quem chama o tira da página com o título.
 */
export function YoutubePlayer({
  video,
  title,
  onOffAir,
}: {
  video: YoutubeShown;
  /** Título do player, para leitor de tela. */
  title: string;
  onOffAir: () => void;
}) {
  const { t } = useLang();
  const [playing, setPlaying] = useState(false);
  const checkMiniatura = (result: Parameters<typeof videoIsOffAir>[0]) => {
    if (videoIsOffAir(result)) onOffAir();
  };
  return (
    <div
      className={`relative mx-auto overflow-hidden rounded-lg bg-black ${video.portrait ? PORTRAIT_FRAME : LANDSCAPE_FRAME}`}
    >
      {playing ? (
        // Atributos do código de incorporação do YouTube. Sem `autoplay`, o Chrome não toca sozinho;
        // sem o cabeçalho Referer, o player mostra o "erro 153" e não toca.
        <iframe
          src={video.playerUrl}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          className="absolute inset-0 h-full w-full border-0"
        />
      ) : (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          aria-label={t({ pt: "Assistir ao vídeo", en: "Watch the video", es: "Ver el video" })}
          className="absolute inset-0 flex h-full w-full cursor-pointer items-center justify-center"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- o otimizador do Next só aceita o Blob e o próprio site, e cobraria uma transformação por Miniatura */}
          <img
            // A imagem que terminou de carregar antes da hidratação não dispara `onLoad` nem `onError`.
            ref={(img) => {
              if (img?.complete) checkMiniatura(img.naturalWidth || "load-failed");
            }}
            src={video.miniatura}
            alt=""
            onLoad={(e) => checkMiniatura(e.currentTarget.naturalWidth)}
            onError={() => checkMiniatura("load-failed")}
            className="absolute inset-0 h-full w-full object-cover"
          />
          {/* eslint-disable-next-line @next/next/no-img-element -- o ícone oficial do YouTube (brand.youtube/youtube-icon), sem alteração; a margem do arquivo é a área livre dele */}
          <img src="/media/youtube-icon.png" alt="" width={1255} height={1075} className="relative h-auto w-[104px]" />
        </button>
      )}
    </div>
  );
}

/**
 * Todo vídeo de arquivo do guia passa por aqui, pra só baixar quando o hóspede aperta o play:
 * `preload="none"` e nenhum fragmento `#t=` no `src` (o salto faz o navegador baixar
 * um pedaço do vídeo só pra achar o quadro). Até o play, o lugar é da Miniatura, que o
 * atributo `poster` pede direto do arquivo (do Blob, ou da pasta pública nos vídeos
 * estáticos), sem passar pelo otimizador de imagens; se o `.jpg` não existir, o player
 * aparece vazio e o vídeo toca igual (ADR 0001). `miniatura` é a explícita dos dados
 * (precedência em `miniaturaToShow`).
 */
export function GuideVideo({
  src,
  miniatura,
  className,
}: {
  src: string;
  miniatura?: string;
  className?: string;
}) {
  return (
    <video
      src={src}
      poster={miniaturaToShow(src, miniatura)}
      controls
      playsInline
      preload="none"
      className={className}
    />
  );
}

/**
 * Foto ou vídeo no mesmo campo — decide sozinho pela extensão do arquivo
 * (sem um campo de "tipo" separado, ver `isVideoUrl`). `fill` reproduz o
 * mesmo preenchimento de `next/image` (o pai precisa de `position: relative`).
 */
export function Media({
  src,
  alt = "",
  fill,
  width,
  height,
  sizes,
  className = "",
}: {
  src: string;
  alt?: string;
  fill?: boolean;
  width?: number;
  height?: number;
  sizes?: string;
  className?: string;
}) {
  if (isVideoUrl(src)) {
    return (
      <GuideVideo
        src={src}
        className={`${fill ? "absolute inset-0 h-full w-full" : ""} ${className}`}
      />
    );
  }
  return (
    <Image
      src={src}
      alt={alt}
      fill={fill}
      width={!fill ? width : undefined}
      height={!fill ? height : undefined}
      sizes={sizes}
      className={className}
    />
  );
}
