"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { consultOembed } from "@/lib/oembed";
import { readMedia } from "@/lib/mediaKind";
import { readOembed, readYoutubeLink, youtubeMiniatura } from "@/lib/youtube";

const OEMBED_TIMEOUT_MS = 8_000;
const VIDEO_FILE_NOTICE = "Vídeo antigo, fora do guia até ser trocado por um link do YouTube";

/** Por que um campo trava o formulário, e o texto que o botão de salvar ou de prévia mostra. */
const LOCK_LABELS = { checking: "Conferindo o vídeo…", refused: "Corrija o link do vídeo" };
type Lock = keyof typeof LOCK_LABELS;

/** Quantos campos da tela travam o formulário, por motivo, e quem quer saber disso. */
const locks: Record<Lock, number> = { checking: 0, refused: 0 };
const listeners = new Set<() => void>();
function addLock(lock: Lock, change: 1 | -1) {
  locks[lock] += change;
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * O texto do botão travado enquanto um link está sendo conferido ou está recusado; `undefined` se
 * nada trava. O formulário trava o botão de salvar e o da prévia: nos dois casos o valor ainda é o
 * antigo, e sair da tela o gravaria sem avisar.
 */
export function useLinkLock(): string | undefined {
  const lock = useSyncExternalStore<Lock | undefined>(
    subscribe,
    () => (locks.checking ? "checking" : locks.refused ? "refused" : undefined),
    () => undefined,
  );
  return lock && LOCK_LABELS[lock];
}

/**
 * O que está acontecendo com o texto do campo. `value` é o valor do formulário quando isso começou:
 * se ele mudar por fora ("Remover vídeo", "Copiar de…"), o estado é descartado.
 */
type Entry = { value: string; text?: string; checking?: boolean; error?: string; warning?: string };

/**
 * Campo de um Vídeo do guia: recebe o link do YouTube, nunca um arquivo. O link é conferido ao ser
 * colado (ou, se digitado, ao sair do campo ou no Enter), e o valor do formulário só muda depois da
 * resposta do YouTube, já na forma canônica.
 */
export function YoutubeField({
  label,
  value,
  onChange,
}: {
  /** Nome do campo para leitor de tela: o título visível fica fora dele. */
  label: string;
  value: string;
  onChange: (url: string) => void;
}) {
  const [entry, setEntry] = useState<Entry>({ value });
  if (entry.value !== value) setEntry({ value });

  // A resposta chega segundos depois: usa o `onChange` de agora, e não o de quando o link foi
  // colado, que desfaria o que foi editado no meio-tempo.
  const latestOnChange = useRef(onChange);
  useEffect(() => {
    latestOnChange.current = onChange;
  });
  // Cada consulta tem um número; a resposta só vale se ele ainda for o último. O valor que muda por
  // fora também a cancela, mesmo que depois volte a ser o de antes, e o campo que sai da tela também.
  const lastCheck = useRef(0);
  useEffect(() => {
    const counter = lastCheck;
    return () => {
      counter.current++;
    };
  }, [value]);
  const lock: Lock | undefined = entry.checking ? "checking" : entry.error ? "refused" : undefined;
  useEffect(() => {
    if (!lock) return;
    addLock(lock, 1);
    return () => addLock(lock, -1);
  }, [lock]);

  const media = readMedia(value);

  async function check(text: string) {
    const current = ++lastCheck.current;
    if (!text.trim()) {
      // O vídeo de arquivo não aparece no campo: o campo vazio é como ele estava, não um pedido para
      // tirar o vídeo, que o servidor não aceitaria de volta. Para isso há o "Remover vídeo".
      if (media?.kind === "videoFile") {
        setEntry({ value });
        return;
      }
      setEntry({ value: "" });
      onChange("");
      return;
    }
    const link = readYoutubeLink(text);
    if (!link.ok) {
      setEntry({ value, text, error: link.message });
      return;
    }
    setEntry({ value, text, checking: true });
    const verdict = readOembed(link, await consultOembed(link.id, OEMBED_TIMEOUT_MS));
    if (current !== lastCheck.current) return;
    if (!verdict.ok) {
      setEntry({ value, text, error: verdict.message });
      return;
    }
    setEntry({ value: verdict.url, warning: verdict.checked ? undefined : verdict.warning });
    latestOnChange.current(verdict.url);
  }

  /** Confere o texto do campo que ainda não virou o valor do formulário. */
  function checkText() {
    if (entry.text !== undefined && !entry.checking) check(entry.text);
  }

  // Um valor gravado que não é vídeo fica à vista, com o motivo: o servidor recusa salvar com ele.
  const error = entry.error ?? (media?.kind === "photo" && entry.text === undefined ? media.notVideo : undefined);

  return (
    <div className="flex items-start gap-3">
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-line bg-bg">
        {media?.kind === "youtube" ? (
          // eslint-disable-next-line @next/next/no-img-element -- o otimizador do Next só aceita o Blob e o próprio site, e cobraria uma transformação por Miniatura
          <img src={youtubeMiniatura(media.link)} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-[22px]">🎬</span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <input
          type="text"
          inputMode="url"
          aria-label={label}
          className="w-full rounded-xl border border-line bg-bg px-3 py-2 text-[15px] text-ink outline-none focus:border-coffee"
          value={entry.text ?? (media?.kind === "videoFile" ? "" : value)}
          placeholder="https://youtu.be/…"
          onChange={(e) => {
            lastCheck.current++;
            setEntry({ value, text: e.target.value });
          }}
          // Colar troca o texto inteiro e sempre confere, até o mesmo link que acabou de ser recusado:
          // é o que a recusa do vídeo privado manda fazer, e o `onChange` não vê um texto igual.
          onPaste={(e) => {
            e.preventDefault();
            const text = e.clipboardData.getData("text");
            // Uma imagem ou um arquivo copiado não tem texto: não há o que colar, e o vídeo fica.
            if (text.trim()) check(text);
          }}
          onBlur={() => {
            if (!entry.error) checkText();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") checkText();
          }}
        />
        <p className="mt-1 text-[12px] text-soft">
          Suba o vídeo no YouTube como Não listado e cole o link aqui.
        </p>
        <div role="status" className="text-[12px]">
          {entry.checking && <p className="mt-1 text-soft">Conferindo o link no YouTube…</p>}
          {error && <p className="mt-1 text-terra">{error}</p>}
          {entry.error && (
            <button
              type="button"
              onClick={() => setEntry({ value })}
              className="mt-1 font-semibold text-coffee underline"
            >
              Descartar este link
            </button>
          )}
          {entry.warning && <p className="mt-1 text-terra">{entry.warning}</p>}
          {media?.kind === "videoFile" && <p className="mt-1 text-terra">{VIDEO_FILE_NOTICE}</p>}
        </div>
      </div>
    </div>
  );
}
