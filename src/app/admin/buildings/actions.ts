"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { requireAdmin } from "@/app/admin/actions";
import { checkBuildingMedia } from "@/data/mediaOnSave";
import {
  amenitiesToContent,
  checkinToContent,
  checkoutToContent,
  homeToContent,
  placesToContent,
  rulesToContent,
  type AmenitiesValue,
  type CheckinValue,
  type CheckoutValue,
  type HomeValue,
  type PlacesValue,
  type RulesValue,
} from "@/data/sectionContent";

export type BuildingEditPayload = {
  rules: RulesValue;
  home: HomeValue;
  checkin: CheckinValue;
  checkout: CheckoutValue;
  amenities: AmenitiesValue;
  tourism: PlacesValue;
  dining: PlacesValue;
  /** Serviços por perto (guardados dentro de `location`, ver `BuildingInfo.services`). */
  services: PlacesValue;
  /** Sugestão de capa/despedida pro "Copiar de" ao criar apartamento — não é ao vivo. */
  defaultHeroImg: string;
  defaultFooterImg: string;
  /** Endereço, link do Maps e portaria (telefone + código do interfone de cada torre), ao vivo em todos os apartamentos. */
  location: {
    address: string;
    mapsUrl: string;
    portariaPhone: string;
    intercom: { tower: string; code: string; restaurant?: string }[];
  };
};

function buildData(payload: BuildingEditPayload) {
  const address = payload.location.address.trim();
  const mapsUrl = payload.location.mapsUrl.trim();
  const portariaPhone = payload.location.portariaPhone.trim();
  const intercom = payload.location.intercom
    .map((i) => ({
      tower: i.tower.trim(),
      code: i.code.trim(),
      ...(i.restaurant?.trim() ? { restaurant: i.restaurant.trim() } : {}),
    }))
    .filter((i) => i.tower && (i.code || i.restaurant));
  const services = placesToContent(payload.services);
  const hasServices = services.items.length > 0 || !!services.sub.pt.trim();
  const hasInfo = address || mapsUrl || portariaPhone || intercom.length > 0 || hasServices;
  return {
    location: hasInfo
      ? ({
          address,
          mapsUrl,
          ...(portariaPhone ? { portariaPhone } : {}),
          ...(intercom.length ? { intercom } : {}),
          ...(hasServices ? { services } : {}),
        } as object)
      : Prisma.DbNull,
    rules: rulesToContent(payload.rules) as object,
    home: homeToContent(payload.home) as object,
    checkinTemplate: checkinToContent(payload.checkin) as object,
    checkoutTemplate: checkoutToContent(payload.checkout) as object,
    amenities: amenitiesToContent(payload.amenities) as object,
    tourism: placesToContent(payload.tourism) as object,
    dining: placesToContent(payload.dining) as object,
    defaultHeroImg: payload.defaultHeroImg || null,
    defaultFooterImg: payload.defaultFooterImg || null,
  };
}

/**
 * Como `ApartmentActionResult` (a recusa volta como valor; erro inesperado
 * continua sendo lançado), com o id do prédio a mais no sucesso.
 */
export type BuildingActionResult = { ok: true; id: string } | { ok: false; error: string };

/**
 * Cria um prédio do zero (ou a partir de seções copiadas de outro, já
 * aplicadas no formulário antes de salvar). Nome precisa ser único — ao
 * contrário do `ensureBuilding` implícito (que reaproveita em silêncio
 * quando o nome já existe), aqui é uma criação explícita: colisão é recusa.
 */
export async function createBuilding(
  name: string,
  payload: BuildingEditPayload,
): Promise<BuildingActionResult> {
  await requireAdmin();

  const trimmed = name.trim();
  if (!trimmed) return { ok: false, error: "Informe o nome do prédio" };

  const taken = await prisma.building.findUnique({ where: { name: trimmed }, select: { id: true } });
  if (taken) return { ok: false, error: `Já existe um prédio chamado "${trimmed}"` };

  const checked = checkBuildingMedia(buildData(payload));
  if (!checked.ok) return checked;

  const building = await prisma.building.create({
    data: { name: trimmed, ...checked.row },
  });
  revalidatePath("/admin");
  return { ok: true, id: building.id };
}

/**
 * Grava o conteúdo compartilhado de um prédio — ao vivo: todo apartamento
 * ligado a este prédio reflete a mudança na próxima vez que o guia carregar
 * (exceto o item que o apartamento tenha editado à mão, `Apartment.overrides.patches`).
 * Check-in/check-out também: o template tem marcadores da unidade, preenchidos
 * em cada guia na hora de exibir.
 *
 * `expectedUpdatedAt`: quando veio (a página sempre manda), recusa gravar se o
 * prédio tiver sido salvo por outra aba/sessão depois que esta página abriu —
 * senão essa gravação sobrescreveria mudanças mais novas sem ninguém perceber
 * (ex.: duas abas abertas no mesmo prédio, uma delas esquecida com dado velho).
 */
export async function updateBuilding(
  buildingId: string,
  payload: BuildingEditPayload,
  expectedUpdatedAt?: string,
): Promise<BuildingActionResult> {
  await requireAdmin();

  const building = await prisma.building.findUnique({
    where: { id: buildingId },
    select: {
      updatedAt: true,
      home: true,
      checkinTemplate: true,
      amenities: true,
      tourism: true,
      dining: true,
      defaultHeroImg: true,
      defaultFooterImg: true,
    },
  });
  if (!building) return { ok: false, error: "Prédio não encontrado" };
  if (expectedUpdatedAt && building.updatedAt.toISOString() !== expectedUpdatedAt) {
    return {
      ok: false,
      error:
        "Este prédio foi alterado em outra aba ou sessão depois que esta página abriu — recarregue a página e refaça a edição, pra não sobrescrever a mudança mais recente.",
    };
  }

  const checked = checkBuildingMedia(buildData(payload), building);
  if (!checked.ok) return checked;

  await prisma.building.update({
    where: { id: buildingId },
    data: checked.row,
  });
  revalidatePath("/admin");
  revalidatePath(`/admin/buildings/${buildingId}/edit`);
  return { ok: true, id: buildingId };
}
