import type { Apartment, L, NavItem, Place, ServicesSection } from "@/data/types";

/**
 * "Serviços por perto": onde tomar café da manhã, fazer compras, ir à farmácia,
 * ser atendido num hospital… Cada lugar é um `Place` com uma categoria (`cat`),
 * os minutos até lá (`min` + `mode`), o horário (`hours`/`h24`), um telefone e
 * uma frase de dica (`text`). A lista do prédio mora em `Building.location.services`
 * e o apartamento pode ajustá-la item por item (`overrides.patches.services`).
 */

export type ServiceCategory = { id: string; icon: string; name: L };

/** As categorias, na ordem em que aparecem no guia. */
export const SERVICE_CATEGORIES: readonly ServiceCategory[] = [
  { id: "cafe", icon: "☕", name: { pt: "Café da manhã", en: "Breakfast", es: "Desayuno" } },
  { id: "mercado", icon: "🛒", name: { pt: "Mercado", en: "Groceries", es: "Supermercado" } },
  { id: "farmacia", icon: "💊", name: { pt: "Farmácia", en: "Pharmacy", es: "Farmacia" } },
  {
    id: "saude",
    icon: "🏥",
    name: { pt: "Hospital e pronto atendimento", en: "Hospital and urgent care", es: "Hospital y urgencias" },
  },
  { id: "beleza", icon: "💇", name: { pt: "Salão de beleza", en: "Hair salon", es: "Peluquería" } },
  { id: "dinheiro", icon: "🏧", name: { pt: "Caixa eletrônico e banco", en: "ATM and bank", es: "Cajero y banco" } },
  { id: "lavanderia", icon: "🧺", name: { pt: "Lavanderia", en: "Laundry", es: "Lavandería" } },
];

/** Para o lugar sem categoria (ou com uma que não existe mais). */
export const OTHER_CATEGORY: ServiceCategory = {
  id: "outros",
  icon: "📍",
  name: { pt: "Outros", en: "Other", es: "Otros" },
};

export const BLANK_SERVICES: ServicesSection = { sub: { pt: "", en: "" }, items: [] };

export const SERVICES_NAV: NavItem = {
  href: "#servicos",
  label: { pt: "Serviços", en: "Essentials", es: "Servicios" },
};

export const categoryOf = (cat: string | undefined): ServiceCategory =>
  SERVICE_CATEGORIES.find((c) => c.id === cat) ?? OTHER_CATEGORY;

/** Lugares que o guia mostra: os que têm nome. */
export const shownServices = (items: Place[] | undefined): Place[] =>
  (items ?? []).filter((p) => p.title.trim());

/** A seção só aparece (e só ganha número e atalho) quando há pelo menos um lugar. */
export const hasServices = (ap: Pick<Apartment, "services">): boolean =>
  shownServices(ap.services?.items).length > 0;

/**
 * Distância para ordenar "o mais perto": minutos a pé valem como são; minutos de
 * carro valem 5 vezes mais (um carro anda mais ou menos 5 vezes o que se anda a pé),
 * então 3 min de carro ficam depois de 10 min a pé. Sem minutos, vai para o fim.
 */
export function distanceKey(p: Pick<Place, "min" | "mode">): number {
  if (typeof p.min !== "number" || !(p.min >= 0)) return Number.POSITIVE_INFINITY;
  return p.mode === "car" ? p.min * 5 : p.min;
}

/** Do mais perto para o mais longe; empate fica na ordem em que o anfitrião escreveu. */
export function sortByDistance(items: Place[]): Place[] {
  return items
    .map((p, i) => ({ p, i }))
    .sort((a, b) => distanceKey(a.p) - distanceKey(b.p) || a.i - b.i)
    .map(({ p }) => p);
}

export type ServiceGroup = { category: ServiceCategory; items: Place[] };

/**
 * Os lugares agrupados por categoria, na ordem fixa das categorias (as vazias
 * somem; "Outros" fecha a lista), cada grupo do mais perto para o mais longe.
 */
export function groupServices(items: Place[] | undefined): ServiceGroup[] {
  const shown = shownServices(items);
  const known = new Set(SERVICE_CATEGORIES.map((c) => c.id));
  const groups: ServiceGroup[] = SERVICE_CATEGORIES.map((category) => ({
    category,
    items: sortByDistance(shown.filter((p) => p.cat === category.id)),
  }));
  groups.push({
    category: OTHER_CATEGORY,
    items: sortByDistance(shown.filter((p) => !p.cat || !known.has(p.cat))),
  });
  return groups.filter((g) => g.items.length > 0);
}

/** O mais perto de uma categoria, ou o primeiro se nenhum tem minutos. */
export const nearestService = (items: Place[] | undefined, cat: string): Place | undefined =>
  sortByDistance(shownServices(items).filter((p) => p.cat === cat))[0];

/**
 * Link `tel:` de um telefone digitado do jeito que o anfitrião quiser: números
 * de 10 ou 11 dígitos (com DDD) ganham +55; "+55…" e números curtos (192) ficam como estão.
 */
export function telHref(tel: string | undefined): string | undefined {
  const raw = (tel ?? "").trim();
  if (!raw) return undefined;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return undefined;
  if (raw.startsWith("+")) return `tel:+${digits}`;
  if (digits.length === 10 || digits.length === 11) return `tel:+55${digits}`;
  return `tel:${digits}`;
}

/**
 * O menu do guia com "Serviços" no lugar certo: antes de Lazer (ou, na falta
 * dele, antes de Brasília / Onde Comer, ou depois de A Casa, ou no fim). O menu fica gravado no
 * conteúdo de cada apartamento, e o de antes desta seção não o tem.
 */
export function navWithServices(nav: NavItem[], ap: Pick<Apartment, "services">): NavItem[] {
  if (!hasServices(ap) || nav.some((n) => n.href === SERVICES_NAV.href)) return nav;
  for (const before of ["#lazer", "#turismo", "#comer"]) {
    const at = nav.findIndex((n) => n.href === before);
    if (at >= 0) return [...nav.slice(0, at), SERVICES_NAV, ...nav.slice(at)];
  }
  const casa = nav.findIndex((n) => n.href === "#casa");
  if (casa >= 0) return [...nav.slice(0, casa + 1), SERVICES_NAV, ...nav.slice(casa + 1)];
  return [...nav, SERVICES_NAV];
}

/**
 * O número de cada seção depois de A Casa (5). Com "Serviços" no guia ele é o 6
 * e as seguintes sobem um; sem ele, tudo fica como sempre foi.
 */
export function sectionNumbers(ap: Pick<Apartment, "services">): {
  services: string;
  amenities: string;
  tourism: string;
  dining: string;
} {
  const shift = hasServices(ap) ? 1 : 0;
  return {
    services: "6",
    amenities: String(6 + shift),
    tourism: String(7 + shift),
    dining: String(8 + shift),
  };
}
