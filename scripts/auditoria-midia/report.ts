import { passed, type Audit, type FlaggedLink, type PlaceInRecord } from "./audit";

const TABLES = { Apartment: "apartamento", Building: "prédio" };

/** O caminho como se lê em código: `overrides.patches.checkin.edited["t:chegou-de-carro"].video.src`. */
function formatPath({ column, path }: PlaceInRecord): string {
  return path.reduce<string>((text, key) => {
    if (typeof key === "number") return `${text}[${key}]`;
    return /^[a-z_]\w*$/i.test(key) ? `${text}.${key}` : `${text}[${JSON.stringify(key)}]`;
  }, column);
}

/** Onde o valor está e, sozinho na linha de baixo, o valor como está gravado, pronto para copiar. */
function formatPlace(place: PlaceInRecord, indent: string): string[] {
  return [`${indent}${TABLES[place.table]} ${place.record} · ${formatPath(place)}`, `${indent}  ${place.value}`];
}

const formatLink = ({ id, reason, places }: FlaggedLink): string[] => [
  `  ${id === undefined ? "" : `${id} · `}${reason}`,
  ...places.flatMap((place) => formatPlace(place, "    ")),
];

/** O relatório que o script imprime; a última linha é o veredito. */
export function formatReport(audit: Audit): string {
  const { videoFiles, problems, unchecked } = audit;
  return [
    `Vídeos de arquivo: ${videoFiles.length}`,
    ...videoFiles.flatMap((place) => formatPlace(place, "  ")),
    "",
    `Links do YouTube com problema: ${problems.length}`,
    ...problems.flatMap(formatLink),
    "",
    `Links do YouTube não conferidos: ${unchecked.length}`,
    ...unchecked.flatMap(formatLink),
    "",
    passed(audit)
      ? "A auditoria passou: nenhum vídeo de arquivo e nenhum link do YouTube com problema."
      : `A auditoria não passou: ${videoFiles.length} vídeos de arquivo, ${problems.length} links do YouTube com problema e ${unchecked.length} não conferidos.`,
  ].join("\n");
}
