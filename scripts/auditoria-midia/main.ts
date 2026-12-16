/**
 * Auditoria da mídia gravada (spec #72, ADR 0002): lista os vídeos de arquivo que faltam trocar por
 * link do YouTube e os links do YouTube com problema, num dos dois bancos. Só lê: não grava nada no
 * banco e não toca no Blob. Roda localmente, da raiz do projeto; os comandos estão em `USAGE`.
 *
 * Termina com código 0 quando a auditoria passa, e 1 quando não passa ou não chega ao fim.
 *
 * Abre a própria conexão e nunca importa a do site (`src/lib/db.ts`): ela lê só a `DATABASE_URL` do
 * ambiente, e a URL de produção dada na linha de comando seria ignorada sem aviso.
 */
import { PrismaNeon } from "@prisma/adapter-neon";
import { config as loadEnv } from "dotenv";
import { PrismaClient } from "../../src/generated/prisma/client";
import { oembedUrl, type OembedResult } from "../../src/lib/youtube";
import { audit, passed, videoIdsOf, type Records } from "./audit";
import { formatReport } from "./report";

const USAGE = `Uso (da raiz do projeto):
  npm run auditoria:midia
      audita o banco de desenvolvimento
  DATABASE_URL_UNPOOLED='<URL sem pooler de produção>' npm run auditoria:midia
      audita o banco de PRODUÇÃO`;

function exitWithError(message: string): never {
  console.error(message);
  process.exit(1);
}

/** Os arquivos de ambiente locais com a URL do banco de desenvolvimento, na ordem do Next: o primeiro vence. */
const ENV_FILES = [".env.development.local", ".env.local"];

/**
 * A URL sem pooler do banco a auditar: a da linha de comando; sem ela, a do banco de
 * desenvolvimento. Uma variável dada vazia é erro, e não "sem ela": quem a deu queria outro banco.
 */
function databaseUrl(): URL {
  // Num objeto à parte: carregar no `process.env` misturaria os arquivos com a linha de comando.
  const local: Record<string, string> = {};
  loadEnv({ path: ENV_FILES, processEnv: local, quiet: true });
  const text = process.env.DATABASE_URL_UNPOOLED ?? local.DATABASE_URL_UNPOOLED;
  if (text === undefined) exitWithError(`Falta a DATABASE_URL_UNPOOLED no .env.local da raiz do projeto.\n\n${USAGE}`);
  try {
    return new URL(text);
  } catch {
    // Sem repetir o valor: ele pode trazer a senha.
    exitWithError(`A DATABASE_URL_UNPOOLED está vazia ou não é uma URL.\n\n${USAGE}`);
  }
}

/**
 * O banco e o endpoint do Neon, sem mais nada da URL. O fim do endpoint sai cortado
 * (`ep-empty-pine-…`): basta para saber qual banco é, e esta saída é colada em issue pública.
 */
function describeTarget(url: URL): string {
  const endpoint = url.hostname.split(".")[0].replace(/-pooler$/, "").replace(/^(ep-.+)-[^-]+$/, "$1-…");
  return `Banco: ${url.pathname.slice(1)} · endpoint: ${endpoint}`;
}

/** Todos os apartamentos e prédios, só com as colunas que guardam mídia e o que os identifica. */
async function readRecords(url: URL): Promise<Records> {
  const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: url.href }) });
  try {
    const apartments = await prisma.apartment.findMany({
      select: { slug: true, buildingId: true, content: true, overrides: true },
      orderBy: { slug: "asc" },
    });
    const buildings = await prisma.building.findMany({
      select: {
        name: true,
        home: true,
        checkinTemplate: true,
        amenities: true,
        tourism: true,
        dining: true,
        defaultHeroImg: true,
        defaultFooterImg: true,
      },
      orderBy: { name: "asc" },
    });
    return { apartments, buildings };
  } finally {
    await prisma.$disconnect();
  }
}

const OEMBED_TIMEOUT_MS = 10_000;

async function consultOembed(id: string): Promise<OembedResult> {
  try {
    const response = await fetch(oembedUrl(id), { signal: AbortSignal.timeout(OEMBED_TIMEOUT_MS) });
    if (!response.ok) return { status: response.status };
    const { width, height } = (await response.json()) as { width?: number; height?: number };
    return { status: response.status, width, height };
  } catch {
    return "network-failure";
  }
}

async function main() {
  // Um argumento não é repetido na mensagem: pode ser a URL, posta no lugar errado.
  if (process.argv.length > 2) exitWithError(`O script não recebe argumentos.\n\n${USAGE}`);
  const url = databaseUrl();
  console.log(describeTarget(url));

  const records = await readRecords(url);
  console.log(`Lidos: ${records.apartments.length} apartamentos e ${records.buildings.length} prédios.`);

  const ids = videoIdsOf(records);
  console.log(`Vídeos do YouTube a consultar: ${ids.length}.`);
  const responses = new Map<string, OembedResult>();
  for (const id of ids) responses.set(id, await consultOembed(id));

  const result = audit(records, responses);
  console.log(`\n${formatReport(result)}`);
  if (!passed(result)) process.exitCode = 1;
}

main().catch((error) => {
  // Sem conexão, o Neon lança um `ErrorEvent`, que não é `Error` e vem sem texto.
  const reason = error instanceof Error ? error.message : "não foi possível conectar ao banco.";
  exitWithError(`O script parou: ${reason}`);
});
