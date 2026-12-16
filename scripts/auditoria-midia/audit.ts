import {
  apartmentMedia,
  buildingMedia,
  type MediaPlace,
  type StoredApartmentMedia,
  type StoredBuildingMedia,
} from "../../src/data/storedMedia";
import { mediaKind } from "../../src/lib/mediaKind";
import {
  isYoutubeAddress,
  readOembed,
  readYoutubeLink,
  type OembedResult,
  type VideoLink,
} from "../../src/lib/youtube";

/** Os apartamentos e os prédios como estão no banco, com o que os identifica. */
export type Records = {
  apartments: (StoredApartmentMedia & { slug: string; buildingId: string | null })[];
  buildings: (StoredBuildingMedia & { name: string })[];
};

/** Um lugar de mídia com o registro em que ele está: o slug do apartamento ou o nome do prédio. */
export type PlaceInRecord = MediaPlace & { record: string };

/** Um lugar que guarda o link de um vídeo do YouTube, com o link já lido. */
type LinkedPlace = PlaceInRecord & { link: VideoLink };

/**
 * Um link do YouTube que pede atenção: o motivo e os lugares onde ele está guardado. Sem `id` quando
 * o endereço não é de um vídeo.
 */
export type FlaggedLink = { id?: string; reason: string; places: PlaceInRecord[] };

export type Audit = {
  videoFiles: PlaceInRecord[];
  /** Links que não tocam no guia, ou tocam com a orientação errada. */
  problems: FlaggedLink[];
  /** Links cuja consulta ao YouTube falhou: não se sabe se estão bem. */
  unchecked: FlaggedLink[];
};

function placesInRecords({ apartments, buildings }: Records): PlaceInRecord[] {
  return [
    ...apartments.flatMap((row) => apartmentMedia(row, !!row.buildingId).map((place) => ({ ...place, record: row.slug }))),
    ...buildings.flatMap((row) => buildingMedia(row).map((place) => ({ ...place, record: row.name }))),
  ];
}

/** Os lugares que guardam link de vídeo do YouTube, por ID do vídeo. */
function linksByVideo(places: PlaceInRecord[]): Map<string, LinkedPlace[]> {
  const linked = places.flatMap((place) => {
    const link = readYoutubeLink(place.value);
    return link.ok ? [{ ...place, link }] : [];
  });
  return Map.groupBy(linked, ({ link }) => link.id);
}

/** Os IDs a consultar no oEmbed, uma vez cada um. */
export function videoIdsOf(records: Records): string[] {
  return [...linksByVideo(placesInRecords(records)).keys()];
}

/**
 * Os endereços do YouTube que não são de um vídeo (playlist, canal, ID cortado), uma vez cada um. A
 * classificação os dá como foto, e o guia não tem o que tocar. Só conta num lugar de mídia: num campo
 * comum, o canal de um restaurante é um link como outro qualquer.
 */
function notVideos(places: PlaceInRecord[]): FlaggedLink[] {
  const flagged = places.flatMap((place) => {
    if (place.placeKind === "otherText" || !isYoutubeAddress(place.value)) return [];
    const link = readYoutubeLink(place.value);
    return link.ok ? [] : [{ place, reason: link.message }];
  });
  return [...Map.groupBy(flagged, ({ place }) => place.value).values()].map((same) => ({
    reason: same[0].reason,
    places: same.map(({ place }) => place),
  }));
}

/** Confere os registros com as respostas do oEmbed, por ID. Vídeo sem resposta conta como não conferido. */
export function audit(records: Records, responses: ReadonlyMap<string, OembedResult>): Audit {
  const places = placesInRecords(records);
  const result: Audit = {
    videoFiles: places.filter((place) => mediaKind(place.value) === "videoFile"),
    problems: notVideos(places),
    unchecked: [],
  };
  for (const [id, stored] of linksByVideo(places)) {
    const response = responses.get(id) ?? "network-failure";
    const answer = response === "network-failure" ? "falha de rede" : `HTTP ${response.status}`;
    // O mesmo vídeo pode estar guardado nas duas formas; para ler a resposta, qualquer uma serve.
    const verdict = readOembed(stored[0].link, response);
    if (!verdict.ok) {
      result.problems.push({ id, reason: `${answer}: ${verdict.message}`, places: stored });
    } else if (!verdict.checked) {
      result.unchecked.push({ id, reason: `sem resposta que sirva do YouTube (${answer})`, places: stored });
    } else {
      const misoriented = stored.filter(({ link }) => link.url !== verdict.url);
      if (misoriented.length > 0) {
        const reason = `orientação diferente da guardada: pelo YouTube, o link é ${verdict.url}`;
        result.problems.push({ id, reason, places: misoriented });
      }
    }
  }
  return result;
}

/** Passa sem vídeo de arquivo, sem link com problema e sem link por conferir. */
export function passed({ videoFiles, problems, unchecked }: Audit): boolean {
  return videoFiles.length + problems.length + unchecked.length === 0;
}
