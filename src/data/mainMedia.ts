import type { Accordion, CheckinCard, ItemPatch } from "@/data/types";
import { accordionId, deepEqual, diffItems, isEmptyPatch, sameContent, uniqueIds } from "@/data/itemMerge";
import {
  accordionFromContent,
  type AccordionInput,
  type CheckinCardInput,
  type MainMediaState,
} from "@/data/sectionContent";
import { readMedia } from "@/lib/mediaKind";

/**
 * A mídia principal de um item herdado do prédio (ver "Ajuste" no CONTEXT.md): o Vídeo do cartão de
 * check-in, com a legenda do botão, e a foto ou o vídeo do Equipamento. Num item editado ela tem três
 * estados, ditos pela chave (`video` ou `media`): ausente segue o prédio; nula foi removida;
 * preenchida é própria do apartamento. As outras listas e os outros campos não passam por aqui.
 */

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
function withoutMedia<T extends object>(item: T, { key }: { key: string }): T {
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
    const source = stored === undefined ? byId.get(id) : item;
    return [id, withMedia(item, main, source && mediaOf(source, main))];
  });
  return { ...patch, edited: Object.fromEntries(edited) } as ItemPatch<T>;
}

/** Os itens do formulário com o estado da mídia principal de cada item herdado. */
export function withMediaStates<In extends { id?: string; mediaState?: MainMediaState }, T>(
  items: In[],
  model: T[],
  patch: ItemPatch<unknown, object> | undefined,
  getId: (item: T) => string,
  { key }: { key: string },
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
  Edited extends { id?: string },
  Out extends Edited,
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
  const { edited = {}, ...patch }: ItemPatch<Out> =
    diffItems(
      modelIn.map(rest),
      currentIn.map((cur) => (cur.id && modelById.has(cur.id) ? rest(cur) : cur)),
      toContent,
      previousRest as ItemPatch<Out> | undefined,
    ) ?? {};

  for (const cur of currentIn) {
    const building = modelById.get(cur.id);
    if (!cur.id || !building) continue;
    const content = toContent(cur);
    // Título vazio: `diffItems` já pôs o item entre os removidos.
    if (!content) continue;
    const decision = decide(cur, content, building, main);
    if (decision === undefined && deepEqual(rest(building), rest(cur))) {
      delete edited[cur.id];
    } else {
      const item = edited[cur.id] ?? { ...content, id: cur.id };
      edited[cur.id] = withMedia(item, main, decision);
    }
  }
  const result = Object.keys(edited).length ? { ...patch, edited } : patch;
  return isEmptyPatch(result) ? undefined : result;
}

/**
 * A chave de um item herdado. `cur` é o item do formulário, de onde sai a comparação (nele a legenda
 * vazia ainda é vazia), e `content`, o mesmo item como vai ser gravado. Item sem estado, como o que
 * ninguém tocou num editor aberto antes de o prédio ser escolhido ou a cópia do Modo antigo, vale pela
 * mídia que tem.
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
  const lost = mediaOf(copy, main) === undefined && mediaOf(building, main) !== undefined;
  const decision = lost ? null : decide(copy, copy, building, main);
  const sameRest = sameContent(withoutMedia(building, main), withoutMedia(copy, main));
  return decision === undefined && sameRest ? undefined : withMedia(copy, main, decision);
}

/* ------------------------------------------------------------------ */
/* Os gestos do editor                                                 */
/* ------------------------------------------------------------------ */

/*
 * Cada gesto põe também o estado, em qualquer item: o editor pode ter sido aberto antes de o prédio ser
 * escolhido, e aí não se sabe quais itens são herdados. Quem grava só lê o estado do item herdado.
 */

/** Põe um vídeo no cartão, ou muda a legenda dele; sem vídeo, é o "Remover vídeo". */
export function setCardVideo(card: CheckinCardInput, video: CheckinCardInput["video"]): CheckinCardInput {
  return { ...card, video, mediaState: video ? "own" : "removed" };
}

/** Põe a foto ou o vídeo no Equipamento; vazio é o "Remover foto/vídeo". */
export function setEquipmentMedia(equipment: AccordionInput, media: string): AccordionInput {
  return { ...equipment, media, mediaState: media ? "own" : "removed" };
}

/**
 * Preenche o Equipamento com um da biblioteca. A mídia do escolhido entra como se tivesse sido posta
 * no campo. Escolhido sem mídia deixa o item seguindo o prédio, e o campo mostra a do Equipamento do
 * prédio de mesmo id, a que o hóspede vê; `inherited` são os Equipamentos do prédio.
 */
export function pickEquipment(
  equipment: AccordionInput,
  picked: Accordion,
  inherited: Accordion[],
): AccordionInput {
  const own = picked.media?.trim();
  const ids = uniqueIds(inherited, accordionId);
  const building = inherited.find((_, i) => ids[i] === equipment.id);
  return {
    ...accordionFromContent(picked, equipment.id),
    media: own || building?.media || "",
    mediaState: own ? "own" : "building",
  };
}
