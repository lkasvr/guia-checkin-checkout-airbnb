/**
 * O link do YouTube de um Vídeo do guia (ADR 0002). Este módulo é o único lugar que conhece os
 * formatos de link do YouTube: o painel, o guia, a gravação e os scripts devem usar estas funções.
 * Só funções puras, sem dependências, para rodar igual no navegador, no servidor e nos scripts.
 *
 * O link guardado tem uma de duas formas, e a forma diz a orientação: `https://youtu.be/<ID>` é
 * vídeo deitado, e `https://www.youtube.com/shorts/<ID>` é Short, em pé. Sem campo à parte, a
 * orientação acompanha o link por todos os caminhos de cópia.
 */

const NOT_A_VIDEO =
  "Esse link não é de um vídeo do YouTube. Cole o link de um vídeo (link de playlist ou de canal não serve).";

/** Um link recusado, com a mensagem para quem o colou. */
type Refused = { ok: false; message: string };

/**
 * O que se sabe do link de um vídeo só de olhar para ele. `url` é a forma canônica com a orientação
 * que o próprio link diz: em pé se veio como `/shorts/`, deitado em qualquer outro formato.
 */
export type VideoLink = { ok: true; id: string; url: string };

const VIDEO_ID = /^[\w-]{11}$/;
/** Têm 11 caracteres, mas em `/embed/` não são ID: incorporam uma playlist e a transmissão de um canal. */
const NOT_IDS = new Set(["videoseries", "live_stream"]);

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);
const NOCOOKIE_HOSTS = new Set(["youtube-nocookie.com", "www.youtube-nocookie.com"]);

const landscapeUrl = (id: string) => `https://youtu.be/${id}`;
const shortUrl = (id: string) => `https://www.youtube.com/shorts/${id}`;

/** O endereço colado, com ou sem esquema; `undefined` se não for um endereço http(s) sozinho. */
function parseUrl(text: string): URL | undefined {
  const trimmed = text.trim();
  // O `URL` ignora quebra de linha e codifica espaço: texto em volta do link passaria por parâmetro.
  if (/\s/.test(trimmed)) return undefined;
  const url = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  // Sem `URL.canParse`: o Safari só o tem a partir do 17, e o guia abre em celular mais antigo.
  try {
    return new URL(url);
  } catch {
    return undefined;
  }
}

/** O trecho do endereço onde cada formato traz o ID. */
function findId({ host, pathname, searchParams }: URL): string | null {
  const [, first, second, ...rest] = pathname.split("/");
  if (host === "youtu.be" && second === undefined) return first;
  if (YOUTUBE_HOSTS.has(host) && pathname === "/watch") return searchParams.get("v");
  const formats = YOUTUBE_HOSTS.has(host) ? ["shorts", "embed", "live"] : NOCOOKIE_HOSTS.has(host) ? ["embed"] : [];
  return formats.includes(first) && rest.length === 0 ? second : null;
}

/** Lê o link de um vídeo do YouTube, em qualquer formato que o YouTube dá; recusa todo o resto. */
export function readYoutubeLink(text: string): VideoLink | Refused {
  const url = parseUrl(text);
  const id = url && findId(url);
  if (!id || !VIDEO_ID.test(id) || NOT_IDS.has(id)) return { ok: false, message: NOT_A_VIDEO };
  return { ok: true, id, url: url.pathname.startsWith("/shorts/") ? shortUrl(id) : landscapeUrl(id) };
}

/** Se o texto é um endereço do YouTube, de um vídeo ou não: playlist, canal e ID cortado também são. */
export function isYoutubeAddress(text: string): boolean {
  const host = parseUrl(text)?.host;
  return host !== undefined && (host === "youtu.be" || /(^|\.)youtube(-nocookie)?\.com$/.test(host));
}

/**
 * Endereço da consulta ao oEmbed, o serviço público do YouTube que devolve as medidas de um vídeo
 * ou um código de erro. A pergunta vai sempre na forma `/shorts/`, a única em que a resposta diz se
 * o vídeo é Short: com `/watch` ou `youtu.be`, ela vem 200×113 até para Short. Este módulo só monta
 * o endereço: a consulta é de quem chama.
 */
export function oembedUrl(id: string): string {
  return `https://www.youtube.com/oembed?url=${encodeURIComponent(shortUrl(id))}&format=json`;
}

/** O resultado de uma consulta ao oEmbed: o código HTTP e, no 200, as medidas; ou a falha de rede. */
export type OembedResult = { status: number; width?: number; height?: number } | "network-failure";

const OEMBED_REFUSALS: ReadonlyMap<number, string> = new Map([
  [400, "O YouTube não reconhece esse vídeo. Confira se o link foi copiado inteiro."],
  [
    401,
    "O dono desse vídeo não permite exibi-lo fora do YouTube. Use outro vídeo ou peça a ele que libere a incorporação.",
  ],
  [
    403,
    "Esse vídeo é privado e não toca no guia. No YouTube, mude a visibilidade para Não listado e cole o link de novo.",
  ],
  [404, "Esse vídeo não existe no YouTube ou foi apagado. Confira o link."],
]);

const NOT_CHECKED =
  "Não foi possível consultar o YouTube agora: a orientação do vídeo (deitado ou em pé) não foi conferida. Confira o vídeo no guia depois de salvar.";

/**
 * O que a consulta ao oEmbed diz de um link: aceito e conferido, com a orientação do YouTube; aceito
 * sem conferir (`checked: false`), com a orientação do link colado e um aviso; ou recusado.
 */
export type OembedVerdict =
  | (VideoLink & { checked: true })
  | (VideoLink & { checked: false; warning: string })
  | Refused;

/**
 * Lê a resposta do oEmbed para um link já lido por `readYoutubeLink`. Limite conhecido: um vídeo em
 * pé com mais de 3 minutos não é Short, o oEmbed o informa como deitado, e ele fica na forma
 * `youtu.be`.
 */
export function readOembed(link: VideoLink, result: OembedResult): OembedVerdict {
  const unchecked = { ...link, checked: false as const, warning: NOT_CHECKED };
  if (result === "network-failure") return unchecked;
  const refusal = OEMBED_REFUSALS.get(result.status);
  if (refusal) return { ok: false, message: refusal };
  const { status, width, height } = result;
  if (status !== 200 || width === undefined || height === undefined) return unchecked;
  return { ...link, checked: true, url: height > width ? shortUrl(link.id) : landscapeUrl(link.id) };
}

/** Se o vídeo é Short, em pé; senão, é deitado. Quem diz é a forma canônica. */
export function isShort({ id, url }: VideoLink): boolean {
  return url === shortUrl(id);
}

/** O endereço da Miniatura: a imagem que o YouTube gera para o vídeo, o mesmo que o oEmbed devolve. */
export function youtubeMiniatura({ id }: VideoLink): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

/**
 * O endereço do player, que entra depois do toque na Miniatura e já começa a tocar. `lang` é o idioma
 * do guia ("pt", "en" ou "es"): vale para os menus e para a legenda, que só abre se o hóspede a ligar.
 */
export function youtubePlayerUrl({ id }: VideoLink, lang: string): string {
  const params = new URLSearchParams({ autoplay: "1", playsinline: "1", rel: "0", hl: lang, cc_lang_pref: lang });
  return `https://www.youtube-nocookie.com/embed/${id}?${params}`;
}

/** Largura da imagem genérica que o YouTube põe no lugar da Miniatura de um vídeo privado ou apagado. */
const OFF_AIR_MINIATURA_WIDTH = 120;

/**
 * Se o vídeo saiu do ar, pelo carregamento da Miniatura: a largura com que ela carregou, ou a falha.
 * O endereço de um vídeo fora do ar responde 404 com a imagem genérica, e cada navegador pode
 * tratar isso como falha ou como imagem carregada.
 */
export function videoIsOffAir(miniatura: number | "load-failed"): boolean {
  return miniatura === "load-failed" || miniatura === OFF_AIR_MINIATURA_WIDTH;
}
