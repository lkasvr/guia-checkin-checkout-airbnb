"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { consultOembed } from "@/lib/oembed";
import { mediaKind } from "@/lib/mediaKind";
import { readOembed, readYoutubeLink, youtubeMiniatura } from "@/lib/youtube";

const OEMBED_TIMEOUT_MS = 8_000;
const OLD_VIDEO = "Vídeo antigo, fora do guia até ser trocado por um link do YouTube";

/** Quantos campos da tela estão à espera da resposta do YouTube, e quem quer saber disso. */
let checkingCount = 0;
const listeners = new Set<() => void>();
function addChecking(change: 1 | -1) {
  checkingCount += change;
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Se algum link está sendo conferido. O formulário trava o botão de salvar e o da prévia enquanto
 * isso: o valor ainda é o antigo, e sair da tela o gravaria sem avisar.
 */
export function useCheckingLink(): boolean {
  return useSyncExternalStore(subscribe, () => checkingCount > 0, () => false);
}

/**
 * O que está acontecendo com o texto do campo. `value` é o valor do formulário quando isso começou:
 * se ele mudar por fora ("Remover vídeo", "Copiar de…"), o estado deixa de valer.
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
  const [lastEntry, setEntry] = useState<Entry>({ value });
  const entry: Entry = lastEntry.value === value ? lastEntry : { value };

  // A resposta chega segundos depois: usa o valor e o `onChange` de agora, e não os de quando o link
  // foi colado, que desfariam o que foi editado no meio-tempo.
  const latest = useRef({ value, onChange });
  useEffect(() => {
    latest.current = { value, onChange };
  });
  const lastCheck = useRef(0);
  const checking = !!entry.checking;
  useEffect(() => {
    if (!checking) return;
    addChecking(1);
    return () => addChecking(-1);
  }, [checking]);

  async function check(text: string) {
    const current = ++lastCheck.current;
    if (!text.trim()) {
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
    if (current !== lastCheck.current || latest.current.value !== value) return;
    if (!verdict.ok) {
      setEntry({ value, text, error: verdict.message });
      return;
    }
    setEntry({ value: verdict.url, warning: verdict.checked ? undefined : verdict.warning });
    latest.current.onChange(verdict.url);
  }

  /** Confere o texto do campo que ainda não virou o valor do formulário. */
  function checkText() {
    if (entry.text !== undefined && !entry.checking) check(entry.text);
  }

  const kind = mediaKind(value);
  const link = readYoutubeLink(value);
  // Um valor gravado que não é vídeo fica à vista, com o motivo: o servidor recusa salvar com ele.
  const error = entry.error ?? (kind === "photo" && !link.ok && entry.text === undefined ? link.message : undefined);

  return (
    <div className="flex items-start gap-3">
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-line bg-bg">
        {link.ok ? (
          // eslint-disable-next-line @next/next/no-img-element -- o otimizador do Next só aceita o Blob e o próprio site, e cobraria uma transformação por Miniatura
          <img src={youtubeMiniatura(link)} alt="" className="h-full w-full object-cover" />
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
          value={entry.text ?? (kind === "videoFile" ? "" : value)}
          placeholder="https://youtu.be/…"
          onChange={(e) => {
            lastCheck.current++;
            setEntry({ value, text: e.target.value });
          }}
          // Colar troca o texto inteiro e sempre confere, até o mesmo link que acabou de ser recusado:
          // é o que a recusa do vídeo privado manda fazer, e o `onChange` não vê um texto igual.
          onPaste={(e) => {
            e.preventDefault();
            check(e.clipboardData.getData("text"));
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
          {entry.warning && <p className="mt-1 text-terra">{entry.warning}</p>}
          {kind === "videoFile" && <p className="mt-1 text-terra">{OLD_VIDEO}</p>}
        </div>
      </div>
    </div>
  );
}
