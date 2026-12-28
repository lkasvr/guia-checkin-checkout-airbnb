import type { Accordion, Apartment, ItemPatches } from "@/data/types";
import { legacyId } from "@/data/itemMerge";
import { EQUIPMENT_MEDIA, resolveMainMedia } from "@/data/mainMedia";

/**
 * Biblioteca de equipamentos: o que já foi escrito em qualquer prédio ou
 * apartamento (título, passos, foto/vídeo, foto com itens numerados e
 * traduções), pra reaproveitar ao cadastrar o mesmo equipamento de novo.
 * Não tem tabela própria: é lida do que já está salvo. Pra cada título vale a
 * versão salva por último.
 */
export type EquipmentModel = {
  /** Título normalizado — o que identifica "o mesmo equipamento". */
  key: string;
  accordion: Accordion;
  /** De onde veio (ex.: "Residencial DF Plaza" ou "Ap 1305C"). */
  source: string;
  updatedAt: string;
};

export type EquipmentSource = {
  label: string;
  updatedAt: Date;
  /** Os equipamentos que o prédio ou o apartamento escreveu, com a mídia que cada um mostra. */
  accordions: Accordion[];
};

/** Só entra na biblioteca o que tem algo pra reaproveitar além do título. */
const hasContent = (a: Accordion): boolean =>
  !!a.title.pt.trim() &&
  (a.steps.some((s) => s.body.pt.trim()) || !!a.diagram?.img?.trim() || !!a.media?.trim());

export const equipmentKey = (title: string): string => legacyId(title);

export function collectEquipment(sources: EquipmentSource[]): EquipmentModel[] {
  const best = new Map<string, EquipmentModel>();
  for (const src of sources) {
    for (const raw of src.accordions) {
      if (!hasContent(raw)) continue;
      const key = equipmentKey(raw.title.pt);
      const current = best.get(key);
      if (current && new Date(current.updatedAt) >= src.updatedAt) continue;
      // O id é de quem gravou; quem reaproveita recebe um id novo.
      const { id: _id, ...accordion } = raw;
      void _id;
      best.set(key, { key, accordion, source: src.label, updatedAt: src.updatedAt.toISOString() });
    }
  }
  return [...best.values()].sort((a, b) => a.accordion.title.pt.localeCompare(b.accordion.title.pt, "pt"));
}

/**
 * Fonte de um apartamento a partir do que está gravado: os equipamentos do conteúdo e os que ele
 * editou ou acrescentou nos Ajustes. `building` é o prédio dele, de onde vem a mídia do editado que
 * segue o prédio, ou `null` no apartamento sem prédio. A Casa do prédio pode estar em branco no banco.
 */
export function apartmentSource(
  apt: { label: string; updatedAt: Date; content: unknown; overrides: unknown },
  building: { home: unknown } | null,
): EquipmentSource {
  const content = apt.content as Apartment;
  const patches = (apt.overrides as { patches?: ItemPatches } | null)?.patches;
  const inherited = (building?.home as Apartment["home"] | null | undefined)?.accordions ?? [];
  const patch = resolveMainMedia(inherited, patches?.accordions, EQUIPMENT_MEDIA);
  // Com prédio e Ajustes, o guia não mostra A Casa gravada no conteúdo: é cópia do modo antigo.
  const showsContentHome = !building || !patches;
  return {
    label: apt.label,
    updatedAt: apt.updatedAt,
    accordions: [
      ...(showsContentHome ? (content?.home?.accordions ?? []) : []),
      ...Object.values(patch?.edited ?? {}),
      ...(patch?.added ?? []),
    ],
  };
}
