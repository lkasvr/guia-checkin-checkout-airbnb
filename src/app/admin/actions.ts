"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { newBuildingTemplate, starterContent } from "@/data/starter";
import { findBuilding } from "@/data/buildingModel";
import {
  buildApartmentRecord,
  toBuildingTemplate,
  type ApartmentFormInput,
  type ApartmentOverrides,
  type BuildingTemplate,
} from "@/data/buildApartmentContent";
import { checkApartmentMedia } from "@/data/mediaOnSave";
import { slugify } from "@/lib/slug";
import { cleanUnit } from "@/lib/unit";
import type { Apartment } from "@/data/types";
import { apartmentSource, collectEquipment, type EquipmentModel } from "@/data/equipmentLibrary";
import {
  apartmentLibrarySource,
  collectSectionLibrary,
  type SectionLibrary,
} from "@/data/sectionLibrary";

function str(v: FormDataEntryValue | null): string {
  return typeof v === "string" ? v.trim() : "";
}

/**
 * Senha nunca passa por trim: `src/auth.ts:25` compara o valor cru que o
 * navegador envia, então aparar aqui gravaria o hash de uma string diferente
 * da que o anfitrião vai digitar — e um espaço colado junto o trancaria fora.
 */
function rawStr(v: FormDataEntryValue | null): string {
  return typeof v === "string" ? v : "";
}

/** Só o superadmin (role ADMIN, via env) passa. */
export async function requireAdmin(): Promise<void> {
  const session = await auth();
  if (session?.user?.role !== "ADMIN") throw new Error("Acesso restrito");
}

/** O prédio escolhido para um apartamento; `id` nulo é um prédio que ainda não existe. */
type ChosenBuilding = { name: string; id: string | null; template: BuildingTemplate };

/**
 * Acha o prédio pelo nome, sem diferenciar maiúsculas nem espaços nas pontas,
 * ou devolve o modelo de prédio novo (`newBuildingTemplate`), que
 * `ensureBuilding` grava depois. É a mesma escolha da prévia do cadastro
 * (`apartmentPreview`), para o guia gravado ser o que a prévia mostrou. Nome
 * vazio = apartamento sem prédio (`null`), comportamento igual ao de antes
 * desse recurso existir. Não grava nada: uma recusa não deixa prédio para trás.
 */
async function chooseBuilding(name: string): Promise<ChosenBuilding | null> {
  const trimmed = name.trim();
  if (!trimmed) return null;

  // A busca da prévia, na ordem da lista que o cadastro recebe: com dois nomes
  // que só diferem em maiúsculas, os dois escolhem o mesmo prédio.
  const known = findBuilding(
    trimmed,
    await prisma.building.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  );
  const row = known && (await prisma.building.findUnique({ where: { id: known.id } }));
  if (row) return { name: trimmed, id: row.id, template: toBuildingTemplate(row) };
  return { name: trimmed, id: null, template: newBuildingTemplate() };
}

/**
 * O id do prédio escolhido, criando o que ainda não existe. Recusa se outra
 * sessão criou o mesmo prédio no meio-tempo: o apartamento foi montado sobre o
 * modelo de prédio novo, e não sobre o conteúdo dele.
 */
async function ensureBuilding(
  building: ChosenBuilding | null,
): Promise<{ ok: true; id: string | null } | { ok: false; error: string }> {
  if (!building) return { ok: true, id: null };
  if (building.id) return { ok: true, id: building.id };
  const { name, template } = building;
  try {
    const created = await prisma.building.create({
      data: {
        name,
        rules: template.rules as object,
        home: template.home as object,
        amenities: template.amenities as object,
        tourism: template.tourism as object,
        dining: template.dining as object,
        checkinTemplate: template.checkinTemplate as object,
        checkoutTemplate: template.checkoutTemplate as object,
      },
      select: { id: true },
    });
    return { ok: true, id: created.id };
  } catch (e) {
    if ((e as { code?: string }).code !== "P2002") throw e;
    return {
      ok: false,
      error: `O prédio "${name}" acabou de ser criado em outra aba ou sessão. Salve de novo para usar o conteúdo dele.`,
    };
  }
}

/**
 * As colunas que o formulário preenche, prontas para gravar, ou a recusa da
 * mídia (`checkApartmentMedia`). O prédio novo só é criado depois da validação:
 * uma recusa não deixa prédio para trás. `previous` é o apartamento como está
 * gravado, na edição.
 */
async function apartmentColumns(
  payload: ApartmentWizardPayload,
  hostName: string,
  previous?: { content: unknown; overrides: unknown },
) {
  const building = await chooseBuilding(payload.building);
  const record = buildApartmentRecord(
    payload,
    hostName,
    previous?.content as Apartment | undefined,
    building?.template ?? null,
  );
  const checked = checkApartmentMedia(record, !!building, previous);
  if (!checked.ok) return checked;
  const ensured = await ensureBuilding(building);
  if (!ensured.ok) return ensured;
  return {
    ok: true as const,
    columns: {
      content: checked.row.content as object,
      overrides: checked.row.overrides as object,
      internalNotes: payload.internalNotes || null,
      buildingId: ensured.id,
    },
  };
}

export async function createHost(formData: FormData) {
  await requireAdmin();

  const name = str(formData.get("name"));
  const email = str(formData.get("email")).toLowerCase();
  const password = rawStr(formData.get("password"));
  if (!name || !email || !password) {
    throw new Error("Nome, e-mail e senha são obrigatórios");
  }
  if (password.length < 8) throw new Error("A senha deve ter ao menos 8 caracteres");

  const exists = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (exists) throw new Error("Já existe uma conta com esse e-mail");

  const slug = str(formData.get("slug")).toLowerCase();
  const label = str(formData.get("label"));
  // Rótulo efetivo: o informado ou um padrão a partir do slug. Usado tanto na
  // coluna `label` quanto no `building` do conteúdo inicial (mantém o guia
  // coerente quando o admin deixa o rótulo em branco).
  const finalLabel = label || (slug ? `Ap ${slug.toUpperCase()}` : "");
  if (slug) {
    const taken = await prisma.apartment.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (taken) throw new Error(`O slug "${slug}" já está em uso`);
  }

  try {
    await prisma.user.create({
      data: {
        name,
        email,
        passwordHash: await bcrypt.hash(password, 10),
        role: "HOST",
        ...(slug
          ? {
              apartments: {
                create: {
                  slug,
                  label: finalLabel,
                  active: true,
                  content: starterContent(
                    "Apartamento",
                    slug.toUpperCase(),
                    finalLabel,
                  ) as object,
                },
              },
            }
          : {}),
      },
    });
  } catch (e) {
    // Corrida entre as checagens acima e o insert: o índice único do banco
    // ainda protege; traduz o P2002 do Prisma na mesma mensagem amigável.
    if (
      e &&
      typeof e === "object" &&
      "code" in e &&
      (e as { code?: string }).code === "P2002"
    ) {
      const target = String(
        (e as { meta?: { target?: unknown } }).meta?.target ?? "",
      );
      throw new Error(
        target.includes("slug")
          ? `O slug "${slug}" já está em uso`
          : "Já existe uma conta com esse e-mail",
      );
    }
    throw e;
  }
  revalidatePath("/admin");
}

export type ApartmentWizardPayload = ApartmentFormInput & { slug: string; label: string };

/**
 * Resultado das ações do formulário de apartamento. Erro esperado (link em uso,
 * anfitrião inexistente…) volta como `{ ok: false, error }`: em produção o Next
 * esconde a mensagem de qualquer erro lançado, e a pessoa ficaria sem saber o motivo.
 */
export type ApartmentActionResult = { ok: true } | { ok: false; error: string };

const slugInUse = (slug: string): ApartmentActionResult => ({
  ok: false,
  error: `O link "${slug}.anfyi.com.br" já está em uso por outro apartamento. Clique em "Voltar e editar" e ajuste o link (por exemplo, acrescentando a torre).`,
});

/** Traduz o P2002 (índice único) do Prisma em "link em uso"; qualquer outro erro segue como erro. */
function slugTakenOrThrow(e: unknown, slug: string): ApartmentActionResult {
  if (e && typeof e === "object" && "code" in e && (e as { code?: string }).code === "P2002") {
    return slugInUse(slug);
  }
  throw e as Error;
}

/**
 * Cria um apartamento adicional para um anfitrião já cadastrado, com o
 * conteúdo do guia já preenchido a partir do formulário detalhado do
 * superadmin (Wi-Fi, regras, contatos, fechadura etc.) — ver
 * `buildApartmentContent`. Fotos e estilo continuam com o padrão genérico
 * nesta etapa.
 */
export async function createApartmentDetailed(
  hostId: string,
  payload: ApartmentWizardPayload,
): Promise<ApartmentActionResult> {
  await requireAdmin();

  const host = await prisma.user.findUnique({
    where: { id: hostId },
    select: { name: true, email: true, role: true },
  });
  if (!host || host.role !== "HOST") return { ok: false, error: "Anfitrião não encontrado." };

  const slug = slugify(payload.slug);
  if (!slug) return { ok: false, error: "Informe o link do apartamento." };
  const label = payload.label.trim() || `Ap ${cleanUnit(payload.unit).toUpperCase()}`;

  const taken = await prisma.apartment.findUnique({ where: { slug }, select: { id: true } });
  if (taken) return slugInUse(slug);

  const prepared = await apartmentColumns(payload, host.name ?? host.email);
  if (!prepared.ok) return prepared;

  try {
    await prisma.apartment.create({
      data: {
        hostId,
        slug,
        label,
        active: true,
        ...prepared.columns,
      },
    });
  } catch (e) {
    return slugTakenOrThrow(e, slug);
  }
  revalidatePath("/admin");
  return { ok: true };
}

/**
 * Atualiza um apartamento existente com os mesmos campos do formulário
 * detalhado — preserva as seções que o formulário não cobre (home,
 * amenities, tourism, dining) em vez de zerá-las.
 *
 * `expectedUpdatedAt`: quando vem (a página sempre manda), recusa gravar se o
 * apartamento tiver sido salvo por outra aba/sessão depois que esta página
 * abriu — senão essa gravação sobrescreveria mudanças mais novas sem ninguém
 * perceber (ex.: duas abas abertas no mesmo apartamento, uma esquecida com
 * dado velho).
 */
export async function updateApartmentDetailed(
  apartmentId: string,
  payload: ApartmentWizardPayload,
  expectedUpdatedAt?: string,
): Promise<ApartmentActionResult> {
  await requireAdmin();

  const apt = await prisma.apartment.findUnique({
    where: { id: apartmentId },
    select: {
      content: true,
      overrides: true,
      hostId: true,
      host: { select: { name: true, email: true } },
      updatedAt: true,
    },
  });
  if (!apt) return { ok: false, error: "Apartamento não encontrado." };
  if (expectedUpdatedAt && apt.updatedAt.toISOString() !== expectedUpdatedAt) {
    return {
      ok: false,
      error:
        "Este apartamento foi alterado em outra aba ou sessão depois que esta página abriu — recarregue a página e refaça a edição, pra não sobrescrever a mudança mais recente.",
    };
  }

  const slug = slugify(payload.slug);
  if (!slug) return { ok: false, error: "Informe o link do apartamento." };
  const label = payload.label.trim() || `Ap ${cleanUnit(payload.unit).toUpperCase()}`;

  const taken = await prisma.apartment.findFirst({
    where: { slug, NOT: { id: apartmentId } },
    select: { id: true },
  });
  if (taken) return slugInUse(slug);

  const prepared = await apartmentColumns(payload, apt.host.name ?? apt.host.email, apt);
  if (!prepared.ok) return prepared;

  try {
    await prisma.apartment.update({
      where: { id: apartmentId },
      data: {
        slug,
        label,
        ...prepared.columns,
      },
    });
  } catch (e) {
    return slugTakenOrThrow(e, slug);
  }
  revalidatePath("/admin");
  revalidatePath(`/admin/apartments/${apartmentId}/edit`);
  return { ok: true };
}

/**
 * Inativa/reativa um anfitrião — bloqueia o login dele (`src/auth.ts`) e some
 * com o guia de todos os apartamentos dele (`getGuide` em `src/lib/apartments.ts`),
 * sem apagar nada. Uso típico: inadimplência, sem gastar espaço/consulta com
 * uma conta que não deve continuar no ar.
 */
export async function setHostActive(hostId: string, active: boolean) {
  await requireAdmin();
  await prisma.user.update({ where: { id: hostId }, data: { active } });
  revalidatePath("/admin");
}

/** Inativa/reativa um apartamento específico (o superadmin pode mexer em qualquer um). */
export async function setApartmentActiveAsAdmin(apartmentId: string, active: boolean) {
  await requireAdmin();
  await prisma.apartment.update({ where: { id: apartmentId }, data: { active } });
  revalidatePath("/admin");
}

/**
 * Apaga o anfitrião e, em cascata (`onDelete: Cascade` no schema), todos os
 * apartamentos/estadias/pedidos dele. Sem volta — a tela chama isto só depois
 * de um temporizador de 10s que a pessoa pode cancelar.
 */
export async function deleteHost(hostId: string) {
  await requireAdmin();
  await prisma.user.delete({ where: { id: hostId } });
  revalidatePath("/admin");
}

/** Apaga um apartamento (e o que depende dele em cascata). Sem volta. */
export async function deleteApartment(apartmentId: string) {
  await requireAdmin();
  await prisma.apartment.delete({ where: { id: apartmentId } });
  revalidatePath("/admin");
}

export type ReusableVideo = {
  key: string;
  /** Rótulo exibido no seletor (de onde esse vídeo veio). */
  source: string;
  src: string;
  buttonLabel: { pt: string; en: string };
};

/**
 * Vídeos de check-in já enviados que dá pra reaproveitar sem subir de novo —
 * o do template do prédio (se o apartamento pertencer a um) e o de cada outro
 * apartamento do mesmo anfitrião que já tenha um. Escolher uma opção só copia
 * a URL: nenhum arquivo novo entra no Blob.
 */
export async function listHostCheckinVideos(
  hostId: string,
  buildingId?: string | null,
  excludeApartmentId?: string,
): Promise<ReusableVideo[]> {
  await requireAdmin();

  const videos: ReusableVideo[] = [];

  if (buildingId) {
    const building = await prisma.building.findUnique({
      where: { id: buildingId },
      select: { name: true, checkinTemplate: true },
    });
    const template = building?.checkinTemplate as unknown as Apartment["checkin"] | undefined;
    const card = template?.cards.find((c) => c.video);
    if (card?.video) {
      videos.push({
        key: "building",
        source: `Modelo do prédio${building?.name ? ` (${building.name})` : ""}`,
        src: card.video.src,
        buttonLabel: card.video.label,
      });
    }
  }

  const apartments = await prisma.apartment.findMany({
    where: {
      hostId,
      ...(excludeApartmentId ? { NOT: { id: excludeApartmentId } } : {}),
    },
    select: { id: true, label: true, content: true, overrides: true },
  });
  for (const apt of apartments) {
    const content = apt.content as unknown as Apartment;
    // Com prédio, o check-in do apartamento é o do modelo + ajustes: o vídeo próprio fica nos ajustes.
    const patch = (apt.overrides as ApartmentOverrides | null)?.patches?.checkin;
    const cards = [
      ...(content.checkin?.cards ?? []),
      ...Object.values(patch?.edited ?? {}),
      ...(patch?.added ?? []),
    ];
    const card = cards.find((c) => c.video);
    if (card?.video) {
      videos.push({
        key: `apt:${apt.id}`,
        source: `Mesmo vídeo do "${apt.label}"`,
        src: card.video.src,
        buttonLabel: card.video.label,
      });
    }
  }

  // Não repete a mesma URL de arquivo mais de uma vez na lista (comum quando
  // vários apartamentos ainda herdam o mesmo vídeo do template do prédio).
  const seen = new Set<string>();
  return videos.filter((v) => (seen.has(v.src) ? false : (seen.add(v.src), true)));
}

/** Resultado exibido no formulário; `null` é o estado inicial, antes do envio. */
export type ResetPasswordState = { ok: true } | { erro: string } | null;

/**
 * `hostId` vem por `.bind()` no servidor, não pelo formulário. Devolve o erro
 * em vez de lançar: o app não tem `error.tsx`, então uma exceção aqui trocaria
 * o painel inteiro pela tela de falha genérica do Next.
 */
export async function resetHostPassword(
  hostId: string,
  _anterior: ResetPasswordState,
  formData: FormData,
): Promise<ResetPasswordState> {
  await requireAdmin();

  const password = rawStr(formData.get("password"));
  if (password.length < 8) {
    return { erro: "A senha deve ter ao menos 8 caracteres." };
  }

  // `role: "HOST"` no filtro: esta tela administra anfitriões, e uma conta ADMIN
  // não deve ter a senha trocada por aqui. Como o superadmin não tem linha no
  // banco (src/auth.ts), hoje isso só fecha a porta — mas fecha antes de abrir.
  const { count } = await prisma.user.updateMany({
    where: { id: hostId, role: "HOST" },
    data: { passwordHash: await bcrypt.hash(password, 10) },
  });
  if (count === 0) return { erro: "Anfitrião não encontrado." };

  // A sessão é JWT (sem tabela de sessão consultada a cada request), então quem
  // já estiver logado continua logado com o token antigo até ele expirar; a
  // senha nova vale do próximo login em diante.
  revalidatePath("/admin");
  return { ok: true };
}

/**
 * Equipamentos (título, passos, foto com itens numerados, traduções) que já
 * foram cadastrados em qualquer prédio ou apartamento — pra reaproveitar ao
 * criar um equipamento que já existe. Pra cada título vale a versão salva por
 * último. Ver `src/data/equipmentLibrary.ts`.
 */
export async function listEquipmentLibrary(): Promise<EquipmentModel[]> {
  await requireAdmin();
  const [buildings, apartments] = await Promise.all([
    prisma.building.findMany({ select: { id: true, name: true, updatedAt: true, home: true } }),
    prisma.apartment.findMany({
      select: { label: true, updatedAt: true, content: true, overrides: true, buildingId: true },
    }),
  ]);
  const homes = new Map(buildings.map((b) => [b.id, b.home]));
  return collectEquipment([
    ...buildings.map((b) => ({
      label: b.name,
      updatedAt: b.updatedAt,
      accordions: (b.home as unknown as Apartment["home"] | null)?.accordions ?? [],
    })),
    ...apartments.map((apt) => apartmentSource(apt, apt.buildingId ? homes.get(apt.buildingId) : undefined)),
  ]);
}

/**
 * Itens de Lazer, Onde Comer e Guia de Brasília (foto, título, texto, horário, traduções,
 * site, mapa) que já foram cadastrados em qualquer prédio ou apartamento, para
 * reaproveitar com um toque. Ver `src/data/sectionLibrary.ts`.
 */
export async function listSectionLibrary(): Promise<SectionLibrary> {
  await requireAdmin();
  const [buildings, apartments] = await Promise.all([
    prisma.building.findMany({
      select: { name: true, updatedAt: true, amenities: true, dining: true, tourism: true },
    }),
    prisma.apartment.findMany({
      select: { label: true, updatedAt: true, content: true, overrides: true },
    }),
  ]);
  return collectSectionLibrary([
    ...buildings.map((b) => ({
      label: b.name,
      updatedAt: b.updatedAt,
      amenities: (b.amenities as unknown as Apartment["amenities"] | null)?.items ?? [],
      dining: (b.dining as unknown as Apartment["dining"] | null)?.items ?? [],
      tourism: (b.tourism as unknown as Apartment["tourism"] | null)?.items ?? [],
    })),
    ...apartments.map(apartmentLibrarySource),
  ]);
}
