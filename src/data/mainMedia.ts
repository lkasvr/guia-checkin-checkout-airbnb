import type { Accordion, CheckinCard, EditedAccordion, EditedCard, ItemPatch } from "@/data/types";
import {
  accordionId,
  cardId,
  deepEqual,
  diffItems,
  editedItem,
  sameContent,
  uniqueIds,
} from "@/data/itemMerge";
import {
  accordionFromContent,
  accordionToContent,
  cardToContent,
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

type WithId = { id?: string };
type FormItem = WithId & { mediaState?: MainMediaState };

/**
 * Uma lista com mídia principal: como identificar e converter os itens, ler e pôr a mídia deles e
 * compará-la com a do prédio. Só `Edited`, o item editado dos Ajustes, aceita a chave nula; `Item`, o do
 * prédio e o do guia, não. `Input` é o item do formulário.
 */
export type MainMedia<Item extends Edited, Edited extends WithId, Input extends FormItem, Media> = {
  getId: (item: Edited) => string;
  toContent: (item: Input) => Item | null;
  /** A mídia, ou nulo se foi removida; em branco conta como ausente. */
  read: (item: Edited | Input) => Media | null | undefined;
  /** O item com esta mídia; sem mídia, sem a chave. */
  write: (item: Edited, media: Media | undefined) => Item;
  /** O item com a mídia removida: a chave nula. */
  remove: (item: Edited) => Edited;
  /** O item do formulário sem a mídia e sem o estado dela. */
  clear: (item: Input) => Input;
  /** O item do formulário com a mídia de outro. */
  copy: (item: Input, from: Input) => Input;
  isBuilding: (own: Media, building: Media | null | undefined) => boolean;
};

type CardVideo = NonNullable<CheckinCard["video"]>;
export const CARD_VIDEO: MainMedia<CheckinCard, EditedCard, CheckinCardInput, CardVideo> = {
  getId: cardId,
  toContent: cardToContent,
  read: ({ video }) => (video?.src.trim() === "" ? undefined : video),
  write: ({ video: _old, ...card }, video) => (void _old, video ? { ...card, video } : card),
  remove: (card) => ({ ...card, video: null }),
  clear: (card) => ({ ...card, video: undefined, mediaState: undefined }),
  copy: (card, { video }) => ({ ...card, video }),
  isBuilding: isBuildingVideo,
};
export const EQUIPMENT_MEDIA: MainMedia<Accordion, EditedAccordion, AccordionInput, string> = {
  getId: accordionId,
  toContent: accordionToContent,
  read: ({ media }) => (media?.trim() === "" ? undefined : media),
  write: ({ media: _old, ...equipment }, media) => (void _old, media ? { ...equipment, media } : equipment),
  remove: (equipment) => ({ ...equipment, media: null }),
  clear: (equipment) => ({ ...equipment, media: undefined, mediaState: undefined }),
  copy: (equipment, { media }) => ({ ...equipment, media }),
  isBuilding: isBuildingEquipmentMedia,
};

/** Os itens do prédio pelo id com que os Ajustes os citam. */
function byItemId<T>(model: T[], getId: (item: T) => string): Map<string, T> {
  const ids = uniqueIds(model, getId);
  return new Map(model.map((item, i) => [ids[i], item]));
}

/* ------------------------------------------------------------------ */
/* Montagem                                                            */
/* ------------------------------------------------------------------ */

/**
 * Os Ajustes de uma lista com a mídia principal resolvida, prontos para `mergeItems`: o item editado
 * com a chave ausente recebe a do item do prédio, e o de chave nula sai sem ela.
 */
export function resolveMainMedia<Item extends Edited, Edited extends WithId, Input extends FormItem, Media>(
  model: Item[],
  patch: ItemPatch<Item, Edited> | undefined,
  main: MainMedia<Item, Edited, Input, Media>,
): ItemPatch<Item> | undefined {
  if (!patch) return undefined;
  const { edited, ...rest } = patch;
  if (!edited) return rest;
  const building = byItemId(model, main.getId);
  const resolved = Object.entries(edited).map(([id, item]): [string, Item] => {
    const stored = main.read(item);
    const inherited = building.get(id);
    const media = stored === undefined && inherited ? main.read(inherited) : stored;
    return [id, main.write(item, media ?? undefined)];
  });
  return { ...rest, edited: Object.fromEntries(resolved) };
}

/** Os itens do formulário com o estado da mídia principal de cada item herdado. */
export function withMediaStates<Item extends Edited, Edited extends WithId, Input extends FormItem, Media>(
  items: Input[],
  model: Item[],
  patch: ItemPatch<Item, Edited> | undefined,
  main: MainMedia<Item, Edited, Input, Media>,
): Input[] {
  const building = byItemId(model, main.getId);
  return items.map((item) => {
    if (!item.id || !building.has(item.id)) return item;
    const edited = patch?.edited?.[item.id];
    const stored = edited && main.read(edited);
    const mediaState = stored === undefined ? "building" : stored === null ? "removed" : "own";
    return { ...item, mediaState };
  });
}

/** Os itens do formulário, com a mídia de cada um que segue o prédio trocada pela do item dele. */
export function withInheritedMedia<Item extends Edited, Edited extends WithId, Input extends FormItem, Media>(
  items: Input[],
  buildingItems: Input[],
  main: MainMedia<Item, Edited, Input, Media>,
): Input[] {
  const building = new Map(buildingItems.map((item) => [item.id, item]));
  return items.map((item) => {
    const inherited = item.mediaState === "building" ? building.get(item.id) : undefined;
    return inherited ? main.copy(item, inherited) : item;
  });
}

/* ------------------------------------------------------------------ */
/* Gravação                                                            */
/* ------------------------------------------------------------------ */

/**
 * `diffItems` para uma lista com mídia principal. O resto de cada item herdado passa pela comparação
 * de sempre, sem a mídia; a chave é decidida à parte, pelo estado do formulário, e vale também quando
 * o resto é regravado como estava no Ajuste anterior. O item em que nada mais difere segue o prédio
 * por inteiro. Item acrescentado pelo apartamento não passa por aqui: a mídia dele é sempre dele.
 */
export function diffItemsWithMedia<Item extends Edited, Edited extends WithId, Input extends FormItem, Media>(
  modelIn: Input[],
  currentIn: Input[],
  previous: ItemPatch<Item, Edited> | undefined,
  main: MainMedia<Item, Edited, Input, Media>,
): ItemPatch<Item, Edited> | undefined {
  const { toContent } = main;
  return diffItems(modelIn, currentIn, toContent, previous, (building, cur, prev) => {
    const media = mediaToStore(building, cur, main);
    const buildingRest = main.clear(building);
    const rest = main.clear(cur);
    if (media === undefined && deepEqual(buildingRest, rest)) return undefined;
    const prevRest = prev && main.write(prev, undefined);
    const item = editedItem(buildingRest, rest, toContent, prevRest) ?? toContent(rest);
    return item && withStoredMedia(item, media, main);
  });
}

/**
 * O que gravar na chave de um item herdado, a partir do formulário: ausente, nulo ou a mídia própria. A
 * comparação usa o item do formulário, porque nele a legenda vazia ainda é vazia; o que se grava é a
 * mídia já convertida. Item sem estado, como o que ninguém tocou num editor aberto antes de o prédio
 * ser escolhido, vale pela mídia que tem.
 */
function mediaToStore<Item extends Edited, Edited extends WithId, Input extends FormItem, Media>(
  building: Input,
  cur: Input,
  main: MainMedia<Item, Edited, Input, Media>,
): Media | null | undefined {
  if (cur.mediaState === "removed") return null;
  const own = main.read(cur);
  if (cur.mediaState === "building" || !own || main.isBuilding(own, main.read(building))) return undefined;
  const content = main.toContent(cur);
  return content ? main.read(content) : undefined;
}

/** O item com a chave como vai ser gravada. */
function withStoredMedia<Item extends Edited, Edited extends WithId, Input extends FormItem, Media>(
  item: Edited,
  media: Media | null | undefined,
  main: MainMedia<Item, Edited, Input, Media>,
): Edited {
  return media === null ? main.remove(item) : main.write(item, media);
}

/**
 * Compara com o item do prédio a cópia inteira que um apartamento do Modo antigo guarda: `undefined`
 * se ela é igual; senão, o item editado. A cópia sem mídia de um item que no prédio tem vira nula,
 * para o hóspede continuar sem ver o que hoje não vê.
 */
export function editedFromCopy<Item extends Edited, Edited extends WithId, Input extends FormItem, Media>(
  building: Item,
  copy: Item,
  main: MainMedia<Item, Edited, Input, Media>,
): Edited | undefined {
  const own = main.read(copy);
  const inherited = main.read(building);
  const lost = !own && !!inherited;
  const media = lost ? null : own && main.isBuilding(own, inherited) ? undefined : own;
  const sameRest = sameContent(main.write(building, undefined), main.write(copy, undefined));
  return media === undefined && sameRest ? undefined : withStoredMedia(copy, media, main);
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
  const building = byItemId(inherited, accordionId).get(equipment.id ?? "");
  return {
    ...accordionFromContent(picked, equipment.id),
    media: own || building?.media || "",
    mediaState: own ? "own" : "building",
  };
}
