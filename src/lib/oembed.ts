import { oembedUrl, type OembedResult } from "@/lib/youtube";

/**
 * Consulta o oEmbed do YouTube por um vídeo. Sem resposta no prazo, ou com uma resposta que não se
 * lê, conta como falha de rede. No painel, quem consulta é o navegador de quem cola o link: o
 * YouTube libera a origem do pedido (CORS), inclusive nos erros.
 */
export async function consultOembed(id: string, timeoutMs: number): Promise<OembedResult> {
  try {
    const response = await fetch(oembedUrl(id), { signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) return { status: response.status };
    const { width, height } = (await response.json()) as { width?: number; height?: number };
    return { status: response.status, width, height };
  } catch {
    return "network-failure";
  }
}
