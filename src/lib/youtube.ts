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
 * O que se sabe de um link só de olhar para ele. `url` é a forma canônica com a orientação que o
 * próprio link diz: em pé se veio como `/shorts/`, deitado em qualquer outro formato.
 */
export type YoutubeLink = { ok: true; id: string; url: string } | Refused;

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

/** O trecho do endereço onde cada formato traz o ID, e se o formato é o de Short. */
function findId({ host, pathname, searchParams }: URL): { id: string | null; short: boolean } {
  const [, first, second, ...rest] = pathname.split("/");
  if (host === "youtu.be" && second === undefined) return { id: first, short: false };
  if (YOUTUBE_HOSTS.has(host) && pathname === "/watch") return { id: searchParams.get("v"), short: false };
  const formats = YOUTUBE_HOSTS.has(host) ? ["shorts", "embed", "live"] : NOCOOKIE_HOSTS.has(host) ? ["embed"] : [];
  if (formats.includes(first) && second !== undefined && rest.length === 0) {
    return { id: second, short: first === "shorts" };
  }
  return { id: null, short: false };
}

/** Lê o link de um vídeo do YouTube, em qualquer formato que o YouTube dá; recusa todo o resto. */
export function readYoutubeLink(text: string): YoutubeLink {
  const url = parseUrl(text);
  const { id, short } = url ? findId(url) : { id: null, short: false };
  if (!id || !VIDEO_ID.test(id) || NOT_IDS.has(id)) return { ok: false, message: NOT_A_VIDEO };
  return { ok: true, id, url: short ? shortUrl(id) : landscapeUrl(id) };
}

/**
 * Endereço da consulta ao oEmbed, o serviço público do YouTube que devolve as medidas de um vídeo
 * ou um código de erro. A pergunta vai sempre na forma `/shorts/`, a única em que a resposta diz se
 * o vídeo é Short: com `/watch` ou `youtu.be`, ela vem 200×113 até para Short. Este módulo só monta
 * o endereço; quem consulta é o painel e os scripts.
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

/** Um link conferido no YouTube. Com `warning`, o YouTube não respondeu e a orientação é a do link colado. */
export type CheckedLink = { ok: true; id: string; url: string; warning?: string } | Refused;

/**
 * O link colado, depois da consulta ao oEmbed. Limite conhecido: um vídeo em pé com mais de 3
 * minutos não é Short, o oEmbed o informa como deitado, e ele fica na forma `youtu.be`.
 */
export function readOembed(text: string, result: OembedResult): CheckedLink {
  const link = readYoutubeLink(text);
  if (!link.ok) return link;
  if (result === "network-failure") return { ...link, warning: NOT_CHECKED };
  const refusal = OEMBED_REFUSALS.get(result.status);
  if (refusal) return { ok: false, message: refusal };
  const { status, width, height } = result;
  if (status !== 200 || width === undefined || height === undefined) return { ...link, warning: NOT_CHECKED };
  return { ...link, url: height > width ? shortUrl(link.id) : landscapeUrl(link.id) };
}
