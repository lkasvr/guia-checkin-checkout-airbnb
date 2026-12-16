import {
  apartmentMedia,
  buildingMedia,
  type MediaPlace,
  type StoredApartmentMedia,
  type StoredBuildingMedia,
} from "@/data/storedMedia";
import { mediaKind } from "@/lib/mediaKind";
import { readYoutubeLink } from "@/lib/youtube";

/**
 * A validação da mídia ao gravar: recebe o registro novo, como vai ao banco, e o anterior, como está
 * nele (nenhum, na criação). Devolve o registro com os links na forma canônica ou a recusa, que diz
 * o lugar e o motivo. Por enquanto só examina os campos de Tour; os outros lugares passam sem
 * mudança.
 */
export type MediaCheck<Row> = { ok: true; row: Row } | { ok: false; error: string };

const VIDEO_FILE_REFUSED =
  "Arquivo de vídeo não é mais aceito. Suba o vídeo no YouTube como Não listado e cole o link.";

/** O campo de Tour pelo nome que ele tem na tela do painel. */
const tourName = ({ path }: MediaPlace) =>
  path[0] === "homeVideo" ? "Vídeo deste apartamento" : "Vídeo de apresentação de A Casa";

type Path = readonly (string | number)[];

/** O valor gravado num caminho; `undefined` se o caminho não existir. */
function valueAt(source: unknown, path: Path): unknown {
  return path.reduce<unknown>((value, key) => (value as Record<string | number, unknown> | null | undefined)?.[key], source);
}

/** Uma cópia com o valor trocado num caminho que existe; o original não muda. */
function withValueAt<T>(source: T, [key, ...rest]: Path, value: string): T {
  const copy = (Array.isArray(source) ? [...source] : { ...source }) as Record<string | number, unknown>;
  copy[key] = rest.length ? withValueAt(copy[key], rest, value) : value;
  return copy as T;
}

function check<Row>(row: Row, places: MediaPlace[], previous: Row | undefined): MediaCheck<Row> {
  let checked = row;
  for (const place of places) {
    if (place.placeKind !== "tour") continue;
    const path = [place.column, ...place.path];
    const link = readYoutubeLink(place.value);
    if (link.ok) {
      checked = withValueAt(checked, path, link.url);
    } else if (mediaKind(place.value) !== "videoFile") {
      return { ok: false, error: `${tourName(place)}: ${link.message}` };
    } else if (valueAt(previous, path) !== place.value) {
      return { ok: false, error: `${tourName(place)}: ${VIDEO_FILE_REFUSED}` };
    }
  }
  return { ok: true, row: checked };
}

type ApartmentRow = StoredApartmentMedia & { buildingId: string | null };

/** Valida a mídia de um apartamento que vai ser gravado. */
export function checkApartmentMedia<Row extends ApartmentRow>(row: Row, previous?: ApartmentRow): MediaCheck<Row> {
  return check<ApartmentRow>(row, apartmentMedia(row), previous) as MediaCheck<Row>;
}

/** Valida a mídia de um prédio que vai ser gravado. */
export function checkBuildingMedia<Row extends StoredBuildingMedia>(
  row: Row,
  previous?: StoredBuildingMedia,
): MediaCheck<Row> {
  return check<StoredBuildingMedia>(row, buildingMedia(row), previous) as MediaCheck<Row>;
}
