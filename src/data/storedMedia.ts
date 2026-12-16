import type { ItemPatches } from "@/data/types";
import type { ApartmentOverrides } from "@/data/buildingModel";
import {
  accordionId,
  amenityId,
  cardId,
  placeId,
  ruleId,
  slideId,
  stepId,
  uniqueIds,
} from "@/data/itemMerge";
import { mediaKind } from "@/lib/mediaKind";

/**
 * Onde há mídia num apartamento ou num prédio como está no banco: o conteúdo cru das nove colunas
 * que guardam mídia, sem passar pelos conversores do painel nem pela montagem do guia. Só funções
 * puras: quem lê o banco é quem chama.
 */

/** O campo de foto, com o nome dele em português, para as mensagens e os relatórios. */
export type PhotoField =
  | "Capa"
  | "Foto de despedida"
  | "Destaques"
  | "Foto de banner"
  | "Foto com itens numerados"
  | "Lazer"
  | "Brasília"
  | "Onde Comer"
  | "Capa padrão"
  | "Foto de despedida padrão";

/**
 * O que um lugar de mídia é. `checkinVideoPoster` é a imagem de pré-visualização gravada ao lado do
 * Vídeo do cartão de check-in, que só o player de vídeo de arquivo usa. `otherText` é um vídeo
 * achado num texto que não é lugar de mídia: um campo de formato antigo, ou um link do YouTube posto
 * num campo comum, como o site de um restaurante.
 */
type PlaceType =
  | { placeKind: "tour" | "checkinVideo" | "checkinVideoPoster" | "equipment" | "otherText" }
  | { placeKind: "photo"; field: PhotoField };

export type MediaPlace = PlaceType & {
  table: "Apartment" | "Building";
  column: keyof StoredApartmentMedia | keyof StoredBuildingMedia;
  /** Do topo da coluna até o valor: campos, posições nas listas e, no item editado do Ajuste, o id. */
  path: readonly (string | number)[];
  /** O id do item de lista em que o lugar fica, o mesmo que o Ajuste usa (ver `itemMerge.ts`). */
  itemId?: string;
  /** O valor como está gravado. */
  value: string;
};

/** As colunas do apartamento que guardam mídia. */
export type StoredApartmentMedia = { content: unknown; overrides: unknown };
/** As colunas do prédio que guardam mídia. */
export type StoredBuildingMedia = {
  home: unknown;
  checkinTemplate: unknown;
  amenities: unknown;
  tourism: unknown;
  dining: unknown;
  defaultHeroImg: unknown;
  defaultFooterImg: unknown;
};

/* ------------------------------------------------------------------ */
/* Os lugares conhecidos                                               */
/* ------------------------------------------------------------------ */

/** Uma lista de itens com id: a forma de cada item e a identidade dele. */
type List = { item: Shape; getId: (item: never) => string };
/** O que se espera achar num valor gravado: um lugar de mídia ou o caminho até ele. */
type Shape = {
  place?: PlaceType;
  fields?: Record<string, Shape>;
  list?: List;
  /** Um objeto cujas chaves são ids de itens (os itens editados do Ajuste). */
  byId?: Shape;
};

const photo = (field: PhotoField): Shape => ({ place: { placeKind: "photo", field } });
const photoItem = (field: PhotoField): Shape => ({ fields: { img: photo(field) } });

/** Cada lista que aceita Ajuste, com ou sem mídia nos itens. */
const LISTS: Record<keyof ItemPatches, List> = {
  rules: { getId: ruleId, item: {} },
  slides: { getId: slideId, item: photoItem("Destaques") },
  accordions: {
    getId: accordionId,
    item: {
      fields: {
        media: { place: { placeKind: "equipment" } },
        diagram: photoItem("Foto com itens numerados"),
      },
    },
  },
  amenities: { getId: amenityId, item: photoItem("Lazer") },
  tourism: { getId: placeId, item: photoItem("Brasília") },
  dining: { getId: placeId, item: photoItem("Onde Comer") },
  services: { getId: placeId, item: {} },
  checkin: {
    getId: cardId,
    item: {
      fields: {
        banner: photo("Foto de banner"),
        video: {
          fields: {
            src: { place: { placeKind: "checkinVideo" } },
            poster: { place: { placeKind: "checkinVideoPoster" } },
          },
        },
      },
    },
  },
  checkout: { getId: stepId, item: {} },
};

const TOUR: Shape = { place: { placeKind: "tour" } };
const HOME_LISTS = { slides: { list: LISTS.slides }, accordions: { list: LISTS.accordions } };
const HOME: Shape = { fields: { video: TOUR, ...HOME_LISTS } };
const AMENITIES: Shape = { fields: { items: { list: LISTS.amenities } } };
const TOURISM: Shape = { fields: { items: { list: LISTS.tourism } } };
const DINING: Shape = { fields: { items: { list: LISTS.dining } } };
const CHECKIN: Shape = { fields: { cards: { list: LISTS.checkin } } };

/** O conteúdo de um apartamento; `home` é A Casa, que só às vezes tem Tour (ver `homeHasTour`). */
const contentShape = (home: Shape): Shape => ({
  fields: {
    hero: photoItem("Capa"),
    homeVideo: TOUR,
    checkin: CHECKIN,
    checkout: { fields: { steps: { list: LISTS.checkout } } },
    rules: { fields: { items: { list: LISTS.rules } } },
    home,
    amenities: AMENITIES,
    tourism: TOURISM,
    dining: DINING,
    services: { fields: { items: { list: LISTS.services } } },
    footer: photoItem("Foto de despedida"),
  },
});

const BUILDING: Record<keyof StoredBuildingMedia, Shape> = {
  home: HOME,
  checkinTemplate: CHECKIN,
  amenities: AMENITIES,
  tourism: TOURISM,
  dining: DINING,
  defaultHeroImg: photo("Capa padrão"),
  defaultFooterImg: photo("Foto de despedida padrão"),
};

const OVERRIDES: Shape = {
  fields: {
    patches: {
      fields: Object.fromEntries(
        Object.entries(LISTS).map(([key, list]) => [key, { fields: { edited: { byId: list.item }, added: { list } } }]),
      ),
    },
  },
};

/* ------------------------------------------------------------------ */
/* O percurso                                                          */
/* ------------------------------------------------------------------ */

type Found = PlaceType & Pick<MediaPlace, "path" | "itemId" | "value">;

/** Os ids de uma lista gravada; o item sem id nem título legível fica sem, e não derruba a lista. */
function itemIds(items: unknown[], getId: List["getId"]): (string | undefined)[] {
  const own = items.map((item) => {
    try {
      return getId(item as never);
    } catch {
      return undefined;
    }
  });
  const unique = uniqueIds(own, (id) => id ?? "");
  return own.map((id, i) => (id === undefined ? undefined : unique[i]));
}

/**
 * Os lugares de mídia de um valor gravado. Passa por todos os textos, em qualquer profundidade: nos
 * lugares conhecidos entra todo valor; fora deles, só o que a classificação diz ser vídeo.
 */
function* walk(value: unknown, shape: Shape, path: MediaPlace["path"], itemId?: string): Generator<Found> {
  if (typeof value === "string") {
    const media = mediaKind(value);
    const place = shape.place ?? (media === "photo" ? undefined : { placeKind: "otherText" as const });
    if (media && place) {
      yield { ...place, path, ...(itemId === undefined ? {} : { itemId }), value };
    }
  } else if (Array.isArray(value)) {
    const ids = shape.list ? itemIds(value, shape.list.getId) : [];
    for (const [i, item] of value.entries()) {
      yield* walk(item, shape.list?.item ?? {}, [...path, i], ids[i] ?? itemId);
    }
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      yield* walk(child, shape.fields?.[key] ?? shape.byId ?? {}, [...path, key], shape.byId ? key : itemId);
    }
  }
}

/** Os lugares de mídia de um registro, coluna por coluna. */
function placesOf<Column extends MediaPlace["column"]>(
  table: MediaPlace["table"],
  row: Record<NoInfer<Column>, unknown>,
  shapes: Record<Column, Shape>,
): MediaPlace[] {
  return (Object.keys(shapes) as Column[]).flatMap((column) =>
    Array.from(walk(row[column], shapes[column], []), (place) => ({ table, column, ...place })),
  );
}

/**
 * Se o vídeo de A Casa no conteúdo do apartamento é o Tour. Sem prédio, é. Com prédio, A Casa vem
 * dele, e esse é o campo antigo, que o painel de hoje não grava mais; a exceção é o Modo antigo com
 * a seção A Casa inteira do apartamento, em que o guia ainda o mostra.
 */
function homeHasTour(buildingId: string | null, overrides: unknown): boolean {
  if (!buildingId) return true;
  const { home, patches } = (overrides ?? {}) as ApartmentOverrides;
  return !patches && !!home;
}

/**
 * Os lugares de mídia de um apartamento, com ou sem prédio (`buildingId` nulo). Entra o que está
 * gravado, mesmo o que o guia não mostra porque a seção vem do prédio.
 */
export function apartmentMedia(row: StoredApartmentMedia & { buildingId: string | null }): MediaPlace[] {
  const home = homeHasTour(row.buildingId, row.overrides) ? HOME : { fields: HOME_LISTS };
  return placesOf("Apartment", row, { content: contentShape(home), overrides: OVERRIDES });
}

/** Os lugares de mídia de um prédio. */
export function buildingMedia(row: StoredBuildingMedia): MediaPlace[] {
  return placesOf("Building", row, BUILDING);
}
