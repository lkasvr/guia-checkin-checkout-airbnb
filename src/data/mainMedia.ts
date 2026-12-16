import type { Accordion, CheckinCard, ItemPatch } from "@/data/types";
import { deepEqual, diffItems, sameContent, uniqueIds } from "@/data/itemMerge";
import { accordionFromContent, type AccordionInput, type CheckinCardInput } from "@/data/sectionContent";
import { readMedia } from "@/lib/mediaKind";

/**
 * A mídia principal de um item herdado do prédio (ver "Ajuste" no CONTEXT.md): o Vídeo do cartão de
 * check-in, com a legenda do botão, e a foto ou o vídeo do Equipamento. Num item editado ela tem três
 * estados, ditos pela chave (`video` ou `media`): ausente segue o prédio; nula foi removida;
 * preenchida é própria do apartamento. As outras listas e os outros campos não passam por aqui.
 */

/** O estado da mídia principal no formulário: segue o prédio, própria ou removida. */
export type MainMediaState = "building" | "own" | "removed";

/* ------------------------------------------------------------------ */
/* A comparação com o prédio                                           */
/* ------------------------------------------------------------------ */

/** O endereço que entra na comparação: o link canônico do YouTube ou o próprio valor. */
function comparable(src: string): string {
  const media = readMedia(src);
  return media?.kind === "youtube" ? media.link.url : src.trim();
}

/** Se a mídia de um Equipamento é a do prédio. */
export function isBuildingEquipmentMedia(own: string, building: string | null | undefined): boolean {
  return !!building && comparable(own) === comparable(building);
}

type Video = { src: string; label: { pt: string } };

/**
 * Se o Vídeo do cartão de check-in é o do prédio: o mesmo link e a mesma legenda em português, com os
 * Marcadores do prédio já trocados. Legenda vazia com o link do prédio é a do prédio. As traduções da
 * legenda e a imagem de pré-visualização do vídeo de arquivo não contam.
 */
export function isBuildingVideo(own: Video, building: Video | null | undefined): boolean {
  if (!building || comparable(own.src) !== comparable(building.src)) return false;
  const label = own.label.pt.trim();
  return !label || label === building.label.pt.trim();
}

/** Onde fica a mídia principal de uma lista e como ela se compara com a do prédio. */
export type MainMedia<V> = {
  key: "video" | "media";
  isBlank: (value: V) => boolean;
  isBuilding: (own: V, building: V | undefined) => boolean;
};
export const CARD_VIDEO: MainMedia<NonNullable<CheckinCard["video"]>> = {
  key: "video",
  isBlank: (video) => !video.src.trim(),
  isBuilding: isBuildingVideo,
};
export const EQUIPMENT_MEDIA: MainMedia<string> = {
  key: "media",
  isBlank: (media) => !media.trim(),
  isBuilding: isBuildingEquipmentMedia,
};

/* ------------------------------------------------------------------ */
/* Ler e pôr a chave                                                   */
/* ------------------------------------------------------------------ */

/** O que fica gravado na chave: `undefined` é a chave ausente. */
type Decision<V> = V | null | undefined;

/** O valor da mídia principal; nulo, vazio ou ausente é `undefined`. */
function mediaOf<V>(item: object, { key, isBlank }: MainMedia<V>): V | undefined {
  const value = (item as Record<string, unknown>)[key] as V | null | undefined;
  return value === undefined || value === null || isBlank(value) ? undefined : value;
}

/** O item sem a mídia principal e sem o estado dela no formulário. */
function withoutMedia<T extends object, V>(item: T, { key }: MainMedia<V>): T {
  const rest = { ...item } as Record<string, unknown>;
  delete rest[key];
  delete rest.mediaState;
  return rest as T;
}

/** O item com a chave como foi decidida. */
function withMedia<T extends object, V>(item: T, main: MainMedia<V>, decision: Decision<V>): T {
  const rest = withoutMedia(item, main);
  return decision === undefined ? rest : { ...rest, [main.key]: decision };
}

/* ------------------------------------------------------------------ */
/* Montagem                                                            */
/* ------------------------------------------------------------------ */

/**
 * Os Ajustes de uma lista com a mídia principal resolvida, prontos para `mergeItems`: o item editado
 * com a chave ausente recebe a do item do prédio, e o de chave nula sai sem ela.
 */
export function resolveMainMedia<T extends { id?: string }, E extends { id?: string }, V>(
  model: T[],
  patch: ItemPatch<T, E> | undefined,
  getId: (item: T) => string,
  main: MainMedia<V>,
): ItemPatch<T> | undefined {
  if (!patch?.edited) return patch as ItemPatch<T> | undefined;
  const ids = uniqueIds(model, getId);
  const byId = new Map(model.map((item, i) => [ids[i], item]));
  const edited = Object.entries(patch.edited).map(([id, item]) => {
    const stored = (item as Record<string, unknown>)[main.key];
    const building = byId.get(id);
    const value = stored === undefined ? building && mediaOf(building, main) : mediaOf(item, main);
    return [id, withMedia(item, main, value)];
  });
  return { ...patch, edited: Object.fromEntries(edited) } as ItemPatch<T>;
}

/** Os itens do formulário com o estado da mídia principal de cada item herdado. */
export function withMediaStates<In extends { id?: string; mediaState?: MainMediaState }, T, V>(
  items: In[],
  model: T[],
  patch: ItemPatch<unknown, object> | undefined,
  getId: (item: T) => string,
  { key }: MainMedia<V>,
): In[] {
  const inherited = new Set(uniqueIds(model, getId));
  return items.map((item) => {
    if (!item.id || !inherited.has(item.id)) return item;
    const stored = (patch?.edited?.[item.id] as Record<string, unknown> | undefined)?.[key];
    const mediaState = stored === undefined ? "building" : stored === null ? "removed" : "own";
    return { ...item, mediaState };
  });
}

/* ------------------------------------------------------------------ */
/* Gravação                                                            */
/* ------------------------------------------------------------------ */

/**
 * `diffItems` para uma lista com mídia principal. O resto de cada item herdado passa pela comparação
 * de sempre, sem a mídia; a chave é decidida à parte, pelo estado do formulário, e vale também quando
 * o resto é regravado como estava no Ajuste anterior. O item em que nada mais difere segue o prédio
 * por inteiro. Item acrescentado pelo apartamento não tem estado: a mídia dele é sempre dele.
 */
export function diffItemsWithMedia<
  In extends { id?: string; mediaState?: MainMediaState },
  Out extends { id?: string },
  Edited extends { id?: string },
  V,
>(
  modelIn: In[],
  currentIn: In[],
  toContent: (item: In) => Out | null,
  previous: ItemPatch<Out, Edited> | undefined,
  main: MainMedia<V>,
): ItemPatch<Out, Edited> | undefined {
  const modelById = new Map(modelIn.map((m) => [m.id, m]));
  const rest = (item: In) => withoutMedia(item, main);
  const previousRest = previous && {
    ...previous,
    edited: Object.fromEntries(
      Object.entries(previous.edited ?? {}).map(([id, item]) => [id, withoutMedia(item, main)]),
    ),
  };
  const patch: ItemPatch<Out> =
    diffItems(
      modelIn.map(rest),
      currentIn.map((cur) => (cur.id && modelById.has(cur.id) ? rest(cur) : cur)),
      toContent,
      previousRest as ItemPatch<Out> | undefined,
    ) ?? {};

  const edited: Record<string, Out> = { ...patch.edited };
  for (const cur of currentIn) {
    const building = cur.id ? modelById.get(cur.id) : undefined;
    const content = toContent(cur);
    // Título vazio: `diffItems` já pôs o item entre os removidos.
    if (!cur.id || !building || !content) continue;
    const decision = decide(cur, content, building, main);
    if (decision === undefined && deepEqual(rest(building), rest(cur))) {
      delete edited[cur.id];
    } else {
      const item = edited[cur.id] ?? { ...content, id: cur.id };
      edited[cur.id] = withMedia(item, main, decision);
    }
  }
  delete patch.edited;
  if (Object.keys(edited).length) patch.edited = edited;
  return Object.keys(patch).length ? (patch as unknown as ItemPatch<Out, Edited>) : undefined;
}

/**
 * A chave de um item herdado. `cur` é o item do formulário, de onde sai a comparação (nele a legenda
 * vazia ainda é vazia), e `content`, o mesmo item como vai ser gravado. Item sem estado, como o de um
 * editor aberto antes de o prédio ser escolhido, vale pela mídia que tem.
 */
function decide<V>(
  cur: { mediaState?: MainMediaState },
  content: object,
  building: object,
  main: MainMedia<V>,
): Decision<V> {
  if (cur.mediaState === "removed") return null;
  const own = mediaOf(cur, main);
  if (cur.mediaState === "building" || own === undefined) return undefined;
  return main.isBuilding(own, mediaOf(building, main)) ? undefined : mediaOf(content, main);
}

/**
 * Compara com o item do prédio a cópia inteira que um apartamento do Modo antigo guarda: `undefined`
 * se ela é igual; senão, o item editado. A cópia sem mídia de um item que no prédio tem vira nula,
 * para o hóspede continuar sem ver o que hoje não vê.
 */
export function editedFromCopy<T extends object, V>(
  building: T,
  copy: T,
  main: MainMedia<V>,
): T | undefined {
  const own = mediaOf(copy, main);
  const theirs = mediaOf(building, main);
  const missing = theirs === undefined ? undefined : null;
  const decision = own === undefined ? missing : main.isBuilding(own, theirs) ? undefined : own;
  const sameRest = sameContent(withoutMedia(building, main), withoutMedia(copy, main));
  return decision === undefined && sameRest ? undefined : withMedia(copy, main, decision);
}

/* ------------------------------------------------------------------ */
/* Os gestos do editor                                                 */
/* ------------------------------------------------------------------ */

/** O estado depois de um gesto; fora de item herdado não há estado. */
const stateAfter = (item: { mediaState?: MainMediaState }, state: MainMediaState) =>
  item.mediaState ? { mediaState: state } : {};

/** Põe um vídeo no cartão, ou muda a legenda dele; sem vídeo, é o "Remover vídeo". */
export function setCardVideo(card: CheckinCardInput, video: CheckinCardInput["video"]): CheckinCardInput {
  return { ...card, video, ...stateAfter(card, video ? "own" : "removed") };
}

/** Põe a foto ou o vídeo no Equipamento; vazio é o "Remover foto/vídeo". */
export function setEquipmentMedia(equipment: AccordionInput, media: string): AccordionInput {
  return { ...equipment, media, ...stateAfter(equipment, media ? "own" : "removed") };
}

/**
 * Preenche o Equipamento com um da biblioteca. A mídia do escolhido entra como se tivesse sido posta
 * no campo; escolhido sem mídia deixa o item herdado seguindo o prédio.
 */
export function pickEquipment(equipment: AccordionInput, picked: Accordion): AccordionInput {
  return {
    ...accordionFromContent(picked, equipment.id),
    ...stateAfter(equipment, picked.media?.trim() ? "own" : "building"),
  };
}
