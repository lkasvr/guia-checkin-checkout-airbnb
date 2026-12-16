import {
  apartmentMedia,
  buildingMedia,
  type MediaPlace,
  type StoredApartmentMedia,
  type StoredBuildingMedia,
} from "../../src/data/storedMedia";
import { mediaKind } from "../../src/lib/mediaKind";
import { readOembed, readYoutubeLink, type OembedResult, type VideoLink } from "../../src/lib/youtube";

/** Os apartamentos e os prédios como estão no banco, com o que os identifica. */
export type Records = {
  apartments: (StoredApartmentMedia & { slug: string; buildingId: string | null })[];
  buildings: (StoredBuildingMedia & { name: string })[];
};

/** Um lugar de mídia e o registro em que ele está: o slug do apartamento ou o nome do prédio. */
export type RecordedPlace = MediaPlace & { record: string };

/** Um vídeo do YouTube que pede atenção: o motivo e os lugares onde o link dele está guardado. */
export type FlaggedVideo = { id: string; reason: string; places: RecordedPlace[] };

export type Audit = {
  videoFiles: RecordedPlace[];
  /** Vídeos que o hóspede não vai ver, ou vai ver com a orientação errada. */
  problems: FlaggedVideo[];
  /** Vídeos cuja consulta ao YouTube falhou: não se sabe se estão bem. */
  unchecked: FlaggedVideo[];
};

function placesOf({ apartments, buildings }: Records): RecordedPlace[] {
  return [
    ...apartments.flatMap((row) => apartmentMedia(row).map((place) => ({ ...place, record: row.slug }))),
    ...buildings.flatMap((row) => buildingMedia(row).map((place) => ({ ...place, record: row.name }))),
  ];
}

/** Os lugares que guardam link do YouTube, com o link já lido, por ID do vídeo. */
function linksByVideo(places: RecordedPlace[]): Map<string, (RecordedPlace & { link: VideoLink })[]> {
  const byId = new Map<string, (RecordedPlace & { link: VideoLink })[]>();
  for (const place of places) {
    const link = readYoutubeLink(place.value);
    if (link.ok) byId.set(link.id, [...(byId.get(link.id) ?? []), { ...place, link }]);
  }
  return byId;
}

/** Os IDs a consultar no oEmbed, uma vez cada um. */
export function videoIdsOf(records: Records): string[] {
  return [...linksByVideo(placesOf(records)).keys()];
}

/** Confere os registros com as respostas do oEmbed, por ID. Vídeo sem resposta conta como não conferido. */
export function audit(records: Records, responses: ReadonlyMap<string, OembedResult>): Audit {
  const places = placesOf(records);
  const result: Audit = {
    videoFiles: places.filter((place) => mediaKind(place.value) === "videoFile"),
    problems: [],
    unchecked: [],
  };
  for (const [id, stored] of linksByVideo(places)) {
    const response = responses.get(id) ?? "network-failure";
    const status = response === "network-failure" ? undefined : `HTTP ${response.status}`;
    // O mesmo vídeo pode estar guardado nas duas formas; para ler a resposta, qualquer uma serve.
    const checked = readOembed(stored[0].link, response);
    if (!checked.ok) {
      result.problems.push({ id, reason: `${status}: ${checked.message}`, places: stored });
    } else if (checked.warning) {
      const reason = status ? `resposta inesperada do YouTube (${status})` : "falha de rede";
      result.unchecked.push({ id, reason, places: stored });
    } else {
      const turned = stored.filter(({ link }) => link.url !== checked.url);
      if (turned.length > 0) {
        const reason = `orientação diferente da guardada: pelo YouTube, o link é ${checked.url}`;
        result.problems.push({ id, reason, places: turned });
      }
    }
  }
  return result;
}

/** Passa sem vídeo de arquivo, sem link com problema e sem link por conferir. */
export function passed({ videoFiles, problems, unchecked }: Audit): boolean {
  return videoFiles.length + problems.length + unchecked.length === 0;
}
