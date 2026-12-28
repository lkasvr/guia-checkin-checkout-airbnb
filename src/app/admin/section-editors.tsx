"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { uploadMedia } from "@/lib/upload";
import { MEDIA_ACCEPT, type MediaAccept } from "@/lib/mediaAccept";
import { isVideoUrl } from "@/lib/miniatura";
import type { ReusableVideo } from "@/app/admin/actions";
import { YoutubeField } from "@/app/admin/youtube-field";
import { equipmentKey, type EquipmentModel } from "@/data/equipmentLibrary";
import { legacyId, newId } from "@/data/itemMerge";
import { pickEquipment, setCardVideo, setEquipmentMedia } from "@/data/mainMedia";
import { SERVICE_CATEGORIES } from "@/data/servicos";
import type { Accordion } from "@/data/types";
import {
  amenityKey,
  placeKey,
  type AmenityModel,
  type LibraryModel,
  type PlaceModel,
} from "@/data/sectionLibrary";
import {
  amenityFromContent,
  placeFromContent,
  emptyAccordion,
  emptyDiagram,
  emptyAlert,
  emptyAmenity,
  emptyCard,
  emptyL,
  emptyPlace,
  emptyRule,
  emptyService,
  emptySlide,
  emptyStep,
  type AlertInput,
  type AmenitiesValue,
  type CheckinCardInput,
  type CheckinValue,
  type CheckoutValue,
  type HomeValue,
  fromL,
  type LInput,
  type PlacesValue,
  type RulesValue,
  type StepInput,
  toL,
} from "@/data/sectionContent";

const field =
  "rounded-xl border border-line bg-bg px-3 py-2 text-[15px] text-ink outline-none focus:border-coffee";
const labelCls = "flex flex-col gap-1 text-[13px] font-semibold text-soft";
const rowCls = "grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-2";
const nestedRowCls = "grid gap-2 rounded-lg border border-dashed border-line bg-bg p-2.5 sm:grid-cols-2";
const removeCls = "text-[13px] font-semibold text-terra";
const addCls =
  "justify-self-start text-[13.5px] font-semibold text-terra underline underline-offset-2";

function updateAt<T>(arr: T[], i: number, patch: Partial<T>): T[] {
  return arr.map((x, j) => (j === i ? { ...x, ...patch } : x));
}
function removeAt<T>(arr: T[], i: number): T[] {
  return arr.filter((_, j) => j !== i);
}

/** Seletor "reaproveitar vídeo já enviado" — só copia a URL, sem subir arquivo. */
function ReuseVideoSelect({
  options,
  onPick,
}: {
  options: ReusableVideo[];
  onPick: (v: ReusableVideo) => void;
}) {
  return (
    <select
      className="mt-1.5 max-w-full rounded-full border border-line bg-bg px-2.5 py-1 text-[12px] text-soft"
      value=""
      onChange={(e) => {
        const found = options.find((o) => o.key === e.target.value);
        if (found) onPick(found);
      }}
    >
      <option value="">Reaproveitar vídeo já enviado…</option>
      {options.map((o) => (
        <option key={o.key} value={o.key}>
          {o.source}
        </option>
      ))}
    </select>
  );
}

/** Aviso do vídeo que subiu sem Miniatura: no guia, ele aparece sem imagem até o play. */
const MINIATURA_WARNING = "Não deu para gerar a miniatura deste vídeo.";

/** Miniatura + botão de upload — usado em todo campo de foto/vídeo dos editores abaixo. */
export function MediaField({
  value,
  onChange,
  reuseOptions,
  onReuse,
  accepts = "any",
}: {
  value: string;
  onChange: (url: string) => void;
  /**
   * O que o campo aceita: "video" (o Vídeo do cartão de check-in) não oferece foto, "image" (ex.: a Capa,
   * que nunca é vídeo) não oferece vídeo. Sem ele, aceita os dois.
   */
  accepts?: MediaAccept;
  /** Vídeos já enviados (do modelo do prédio ou de outro apartamento) que dá pra reaproveitar sem duplicar espaço. */
  reuseOptions?: ReusableVideo[];
  /** Reaproveitar copia mais do que a URL (ex.: a legenda do botão) — sem isso cai no `onChange(url)` padrão. */
  onReuse?: (v: ReusableVideo) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [miniaturaMissing, setMiniaturaMissing] = useState(false);
  const video = value && isVideoUrl(value);
  const field = MEDIA_ACCEPT[accepts];

  // O envio leva segundos. Se o valor mudar por fora nesse meio-tempo ("Remover vídeo"), o arquivo que
  // chega depois é descartado: ele desfaria o que a pessoa acabou de fazer. Sair do campo ("Ver prévia")
  // não o descarta.
  const lastUpload = useRef(0);
  useEffect(() => {
    lastUpload.current++;
  }, [value]);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    const current = ++lastUpload.current;
    setError(null);
    setMiniaturaMissing(false);
    setPending(true);
    try {
      const { url, miniaturaError } = await uploadMedia(file, accepts);
      if (current !== lastUpload.current) return;
      onChange(url);
      if (miniaturaError) {
        console.warn("Miniatura não gravada:", miniaturaError);
        setMiniaturaMissing(true);
      }
    } catch (e) {
      if (current === lastUpload.current) setError(e instanceof Error ? e.message : "Falha no upload.");
    } finally {
      setPending(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex items-center gap-3">
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-line bg-bg">
        {value ? (
          video ? (
            <span className="flex h-full w-full items-center justify-center text-[22px]">🎬</span>
          ) : (
            <Image src={value} alt="" fill sizes="56px" className="object-cover" />
          )
        ) : (
          <span className="flex h-full w-full items-center justify-center text-[18px]">🖼️</span>
        )}
      </div>
      <div className="min-w-0">
        <label className="inline-block cursor-pointer rounded-full border border-line bg-card px-3 py-1.5 text-[13px] font-semibold text-soft">
          {pending ? "Enviando…" : value ? field.swap : field.send}
          <input
            ref={inputRef}
            type="file"
            accept={field.picker}
            className="hidden"
            disabled={pending}
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </label>
        {field.hint && <p className="mt-1 text-[12px] text-soft">{field.hint}</p>}
        {error && <p className="mt-1 text-[12px] text-terra">{error}</p>}
        {miniaturaMissing && <p className="mt-1 text-[12px] text-terra">{MINIATURA_WARNING}</p>}
        {reuseOptions && reuseOptions.length > 0 && (
          <div>
            <ReuseVideoSelect
              options={reuseOptions}
              onPick={(v) => {
                setMiniaturaMissing(false);
                if (onReuse) onReuse(v);
                else onChange(v.src);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

/** Marcadores trocados pelos dados da unidade — mostrado perto de check-in/check-out. */
export function TokenHint() {
  return (
    <p className="mt-1 text-[12.5px] text-soft">
      Use <code className="text-ink">{"{{TORRE}}"}</code>,{" "}
      <code className="text-ink">{"{{ANDAR}}"}</code>,{" "}
      <code className="text-ink">{"{{UNIDADE}}"}</code>,{" "}
      <code className="text-ink">{"{{VAGA}}"}</code> e{" "}
      <code className="text-ink">{"{{CHECKOUT_HORA}}"}</code> no texto — são trocados
      automaticamente pelos dados de cada apartamento. Aceita <code className="text-ink">&lt;strong&gt;</code>.
    </p>
  );
}

/**
 * Campo de texto traduzível: português sempre visível, inglês/espanhol
 * escondidos atrás de "Traduzir manualmente" (a maioria dos campos nunca usa
 * isso — sem preencher, o guia usa o português no inglês e tenta traduzir
 * sozinho pro espanhol).
 */
export function LField({
  label,
  value,
  onChange,
  placeholder,
  multiline,
  className,
  rows = 2,
  hint,
}: {
  label: string;
  value: LInput;
  onChange: (v: LInput) => void;
  placeholder?: string;
  multiline?: boolean;
  className?: string;
  /** Altura das caixas de texto (só com `multiline`). */
  rows?: number;
  /** Aviso mostrado junto das caixas de inglês/espanhol. */
  hint?: string;
}) {
  const [open, setOpen] = useState(!!(value.en.trim() || value.es.trim()));
  return (
    <div className={className}>
      <label className={labelCls}>
        {label}
        {multiline ? (
          <textarea
            rows={rows}
            className={field}
            value={value.pt}
            placeholder={placeholder}
            onChange={(e) => onChange({ ...value, pt: e.target.value })}
          />
        ) : (
          <input
            className={field}
            value={value.pt}
            placeholder={placeholder}
            onChange={(e) => onChange({ ...value, pt: e.target.value })}
          />
        )}
      </label>
      {open ? (
        <div className="mt-1.5 grid gap-1.5 rounded-lg border border-dashed border-line bg-bg p-2">
          {hint && <p className="text-[11.5px] text-soft">{hint}</p>}
          <label className="grid gap-0.5 text-[11px] font-semibold text-soft">
            Inglês (opcional)
            {multiline ? (
              <textarea
                rows={rows}
                className={`${field} text-[13px]`}
                value={value.en}
                placeholder="Sem isso, usa o português."
                onChange={(e) => onChange({ ...value, en: e.target.value })}
              />
            ) : (
              <input
                className={`${field} text-[13px]`}
                value={value.en}
                placeholder="Sem isso, usa o português."
                onChange={(e) => onChange({ ...value, en: e.target.value })}
              />
            )}
          </label>
          <label className="grid gap-0.5 text-[11px] font-semibold text-soft">
            Espanhol (opcional)
            {multiline ? (
              <textarea
                rows={rows}
                className={`${field} text-[13px]`}
                value={value.es}
                placeholder="Sem isso, tenta traduzir sozinho."
                onChange={(e) => onChange({ ...value, es: e.target.value })}
              />
            ) : (
              <input
                className={`${field} text-[13px]`}
                value={value.es}
                placeholder="Sem isso, tenta traduzir sozinho."
                onChange={(e) => onChange({ ...value, es: e.target.value })}
              />
            )}
          </label>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-1 justify-self-start text-[11.5px] font-semibold text-terra underline underline-offset-2"
        >
          🌐 Traduzir manualmente (opcional)
        </button>
      )}
    </div>
  );
}

function StepListEditor({
  steps,
  onChange,
}: {
  steps: StepInput[];
  onChange: (steps: StepInput[]) => void;
}) {
  return (
    <div className="grid gap-2 sm:col-span-2">
      <span className="text-[12.5px] font-semibold text-soft">Passos</span>
      {steps.map((s, i) => (
        <div key={i} className="flex items-start gap-2">
          <input
            className={`${field} w-14 shrink-0 text-center`}
            value={s.n}
            onChange={(e) => onChange(updateAt(steps, i, { n: e.target.value }))}
          />
          <LField
            className="min-w-0 flex-1"
            label=""
            multiline
            value={s.body}
            onChange={(body) => onChange(updateAt(steps, i, { body }))}
          />
          <button
            type="button"
            className={removeCls}
            onClick={() => onChange(removeAt(steps, i))}
          >
            Remover
          </button>
        </div>
      ))}
      <button
        type="button"
        className={addCls}
        onClick={() => onChange([...steps, emptyStep()])}
      >
        + Passo
      </button>
    </div>
  );
}

export function RulesListEditor({
  lockShared,
  value,
  onChange,
}: {
  /** Apartamento seguindo o modelo do prédio: texto de apoio e vídeo de A Casa vêm do prédio. */
  lockShared?: boolean;
  value: RulesValue;
  onChange: (v: RulesValue) => void;
}) {
  return (
    <div>
      {!lockShared && (
        <LField
          label="Texto de apoio"
          value={value.sub}
          placeholder="ex.: Combinações simples para a boa convivência no prédio."
          onChange={(sub) => onChange({ ...value, sub })}
        />
      )}
      <div className="mt-3 grid gap-2">
        {value.items.map((r, i) => (
          <div key={i} className={rowCls}>
            <label className={labelCls}>
              Emoji
              <input
                className={field}
                value={r.icon}
                placeholder="🤫"
                onChange={(e) =>
                  onChange({ ...value, items: updateAt(value.items, i, { icon: e.target.value }) })
                }
              />
            </label>
            <LField
              label="Título"
              value={r.title}
              placeholder="ex.: Lei do silêncio · 22h às 08h"
              onChange={(title) => onChange({ ...value, items: updateAt(value.items, i, { title }) })}
            />
            <LField
              className="sm:col-span-2"
              label="Texto"
              value={r.text}
              onChange={(text) => onChange({ ...value, items: updateAt(value.items, i, { text }) })}
            />
            <div className="flex items-center justify-between sm:col-span-2">
              <label className="flex items-center gap-2 text-[13px] text-soft">
                <input
                  type="checkbox"
                  checked={r.hot}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      items: updateAt(value.items, i, { hot: e.target.checked }),
                    })
                  }
                />
                Destaque (vermelho)
              </label>
              <button
                type="button"
                className={removeCls}
                onClick={() => onChange({ ...value, items: removeAt(value.items, i) })}
              >
                Remover
              </button>
            </div>
          </div>
        ))}
        <button
          type="button"
          className={addCls}
          onClick={() => onChange({ ...value, items: [...value.items, emptyRule()] })}
        >
          + Regra
        </button>
      </div>
    </div>
  );
}

/**
 * Opções já cadastradas em outros prédios e apartamentos, logo acima da lista:
 * um toque adiciona o item completo (foto, título, texto, horário, traduções,
 * site e mapa) com um id novo, pronto para ajustar. Esconde o que já está na
 * lista e filtra pelo que a pessoa digita na busca.
 */
function LibraryPicker<T extends { img?: string }>({
  models,
  usedKeys,
  titleOf,
  noun,
  onPick,
}: {
  models: LibraryModel<T>[];
  usedKeys: Set<string>;
  titleOf: (t: T) => string;
  noun: string;
  onPick: (m: LibraryModel<T>) => void;
}) {
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const available = models.filter((m) => !usedKeys.has(m.key));
  if (available.length === 0) return null;

  // Mesmo título com conteúdo diferente (ex.: piscina de outro prédio): mostra a origem.
  const perKey = new Map<string, number>();
  for (const m of models) perKey.set(m.key, (perKey.get(m.key) ?? 0) + 1);

  const typed = legacyId(query).slice(2);
  const matches = available.filter((m) => !typed || m.key.slice(2).includes(typed));
  const limit = showAll || typed ? matches.length : 8;
  const shown = matches.slice(0, limit);
  const hidden = matches.length - shown.length;

  return (
    <div className="mt-3 rounded-xl border border-dashed border-line p-3">
      <span className="text-[12.5px] font-semibold text-soft">
        Já cadastrado em outros prédios e apartamentos — toque para adicionar {noun} completo
        (foto, textos e traduções):
      </span>
      {available.length > 8 && (
        <input
          className={`${field} mt-2 w-full text-[14px]`}
          value={query}
          placeholder="Buscar pelo nome…"
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {shown.map((m, i) => {
          const img = m.item.img;
          const label = titleOf(m.item);
          return (
            <button
              key={`${m.key}-${i}`}
              type="button"
              title={`Salvo em: ${m.source}`}
              onClick={() => onPick(m)}
              className="flex items-center gap-2 rounded-full border border-line bg-card py-1 pl-1 pr-3 text-[13px] font-semibold text-ink"
            >
              <span className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-bg">
                {img ? (
                  isVideoUrl(img) ? (
                    <span className="text-[14px]">🎬</span>
                  ) : (
                    <Image src={img} alt="" fill sizes="28px" className="object-cover" />
                  )
                ) : (
                  <span className="text-[12px]">🖼️</span>
                )}
              </span>
              <span>
                {label}
                {(perKey.get(m.key) ?? 1) > 1 && (
                  <span className="font-normal text-soft"> · {m.source}</span>
                )}
              </span>
            </button>
          );
        })}
        {hidden > 0 && (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="rounded-full px-3 py-1.5 text-[13px] font-semibold text-terra underline underline-offset-2"
          >
            + {hidden} {hidden === 1 ? "outro" : "outros"}
          </button>
        )}
        {typed && matches.length === 0 && (
          <span className="text-[13px] text-soft">Nada com esse nome. Para criar um novo, use o botão de adicionar abaixo.</span>
        )}
      </div>
    </div>
  );
}

export function AmenityListEditor({
  lockShared,
  value,
  onChange,
  library = [],
}: {
  /** Apartamento seguindo o modelo do prédio: texto de apoio e vídeo de A Casa vêm do prédio. */
  lockShared?: boolean;
  value: AmenitiesValue;
  onChange: (v: AmenitiesValue) => void;
  /** Itens de Lazer já cadastrados em outros prédios/apartamentos (ver `useSectionLibrary`). */
  library?: AmenityModel[];
}) {
  return (
    <div>
      {!lockShared && (
        <LField
          label="Texto de apoio"
          value={value.sub}
          placeholder="ex.: Tudo no Andar M (Mezanino), é só descer de elevador."
          onChange={(sub) => onChange({ ...value, sub })}
        />
      )}
      <LibraryPicker
        models={library}
        usedKeys={new Set(value.items.map((a) => amenityKey({ title: { pt: a.title.pt, en: "" } })))}
        titleOf={(a) => a.title.pt}
        noun="o item"
        onPick={(m) =>
          onChange({ ...value, items: [...value.items, amenityFromContent(m.item, newId())] })
        }
      />
      <div className="mt-3 grid gap-2">
        {value.items.map((a, i) => (
          <div key={i} className={rowCls}>
            <div className="sm:col-span-2">
              <MediaField
                value={a.img}
                onChange={(img) => onChange({ ...value, items: updateAt(value.items, i, { img }) })}
              />
            </div>
            <LField
              label="Título"
              value={a.title}
              placeholder="ex.: Piscina infinita · 25 m"
              onChange={(title) => onChange({ ...value, items: updateAt(value.items, i, { title }) })}
            />
            <LField
              className="sm:col-span-2"
              label="Texto (só sobre o espaço — sem horário aqui)"
              value={a.text}
              onChange={(text) => onChange({ ...value, items: updateAt(value.items, i, { text }) })}
            />
            <LField
              label="Horário de funcionamento (opcional)"
              placeholder="ex.: 6h às 22h"
              value={a.hours}
              onChange={(hours) => onChange({ ...value, items: updateAt(value.items, i, { hours }) })}
            />
            <div className="flex items-center justify-between sm:col-span-2">
              <label className="flex items-center gap-2 text-[13px] text-soft">
                <input
                  type="checkbox"
                  checked={a.wide}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      items: updateAt(value.items, i, { wide: e.target.checked }),
                    })
                  }
                />
                Card largo (destaque)
              </label>
              <button
                type="button"
                className={removeCls}
                onClick={() => onChange({ ...value, items: removeAt(value.items, i) })}
              >
                Remover
              </button>
            </div>
          </div>
        ))}
        <button
          type="button"
          className={addCls}
          onClick={() => onChange({ ...value, items: [...value.items, emptyAmenity()] })}
        >
          + Item de lazer
        </button>
      </div>
    </div>
  );
}

export function PlaceListEditor({
  lockShared,
  value,
  onChange,
  library = [],
}: {
  /** Apartamento seguindo o modelo do prédio: texto de apoio e vídeo de A Casa vêm do prédio. */
  lockShared?: boolean;
  value: PlacesValue;
  onChange: (v: PlacesValue) => void;
  /** Lugares já cadastrados em outros prédios/apartamentos (ver `useSectionLibrary`). */
  library?: PlaceModel[];
}) {
  return (
    <div>
      {!lockShared && (
        <LField label="Texto de apoio" value={value.sub} onChange={(sub) => onChange({ ...value, sub })} />
      )}
      <LibraryPicker
        models={library}
        usedKeys={new Set(value.items.map((p) => placeKey({ title: p.title })))}
        titleOf={(p) => p.title}
        noun="o lugar"
        onPick={(m) =>
          onChange({ ...value, items: [...value.items, placeFromContent(m.item, newId())] })
        }
      />
      <div className="mt-3 grid gap-2">
        {value.items.map((p, i) => (
          <div key={i} className={rowCls}>
            <div className="sm:col-span-2">
              <MediaField
                value={p.img}
                onChange={(img) => onChange({ ...value, items: updateAt(value.items, i, { img }) })}
              />
            </div>
            <label className={labelCls}>
              Nome
              <input
                className={field}
                value={p.title}
                onChange={(e) =>
                  onChange({ ...value, items: updateAt(value.items, i, { title: e.target.value }) })
                }
              />
            </label>
            <label className={labelCls}>
              Categoria
              <input
                className={field}
                value={p.meta}
                placeholder="ex.: Arquitetura"
                onChange={(e) =>
                  onChange({ ...value, items: updateAt(value.items, i, { meta: e.target.value }) })
                }
              />
            </label>
            <LField
              className="sm:col-span-2"
              label="Texto"
              value={p.text}
              onChange={(text) => onChange({ ...value, items: updateAt(value.items, i, { text }) })}
            />
            <label className={labelCls}>
              Site (opcional)
              <input
                className={field}
                value={p.site}
                onChange={(e) =>
                  onChange({ ...value, items: updateAt(value.items, i, { site: e.target.value }) })
                }
              />
            </label>
            <label className={labelCls}>
              Endereço p/ mapa (opcional)
              <input
                className={field}
                value={p.maps}
                onChange={(e) =>
                  onChange({ ...value, items: updateAt(value.items, i, { maps: e.target.value }) })
                }
              />
            </label>
            <button
              type="button"
              className={`${removeCls} justify-self-start sm:col-span-2`}
              onClick={() => onChange({ ...value, items: removeAt(value.items, i) })}
            >
              Remover
            </button>
          </div>
        ))}
        <button
          type="button"
          className={addCls}
          onClick={() => onChange({ ...value, items: [...value.items, emptyPlace()] })}
        >
          + Item
        </button>
      </div>
    </div>
  );
}

/**
 * "Serviços por perto": cada lugar tem categoria, nome, minutos (a pé ou de carro),
 * horário (ou 24 horas), como chegar, telefone e uma frase de dica.
 */
export function ServiceListEditor({
  lockShared,
  value,
  onChange,
}: {
  /** Apartamento seguindo o modelo do prédio: o texto de apoio vem do prédio. */
  lockShared?: boolean;
  value: PlacesValue;
  onChange: (v: PlacesValue) => void;
}) {
  return (
    <div>
      {!lockShared && (
        <LField
          label="Texto de apoio (opcional)"
          value={value.sub}
          placeholder="Sem preencher, o guia usa o texto padrão."
          onChange={(sub) => onChange({ ...value, sub })}
        />
      )}
      <div className="mt-3 grid gap-2">
        {value.items.map((p, i) => (
          <div key={p.id ?? i} className={rowCls}>
            <label className={labelCls}>
              Categoria
              <select
                className={field}
                value={p.cat ?? ""}
                onChange={(e) =>
                  onChange({ ...value, items: updateAt(value.items, i, { cat: e.target.value }) })
                }
              >
                {SERVICE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name.pt}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelCls}>
              Nome do lugar
              <input
                className={field}
                value={p.title}
                placeholder="ex.: Padaria Nacional"
                onChange={(e) =>
                  onChange({ ...value, items: updateAt(value.items, i, { title: e.target.value }) })
                }
              />
            </label>
            <div className="grid grid-cols-[1fr_auto] items-end gap-2">
              <label className={labelCls}>
                Tempo até lá (minutos)
                <input
                  className={field}
                  inputMode="numeric"
                  value={p.min ?? ""}
                  placeholder="ex.: 8"
                  onChange={(e) =>
                    onChange({ ...value, items: updateAt(value.items, i, { min: e.target.value }) })
                  }
                />
              </label>
              <select
                className={field}
                aria-label="A pé ou de carro"
                value={p.mode ?? "walk"}
                onChange={(e) =>
                  onChange({
                    ...value,
                    items: updateAt(value.items, i, { mode: e.target.value as "walk" | "car" }),
                  })
                }
              >
                <option value="walk">a pé</option>
                <option value="car">de carro</option>
              </select>
            </div>
            <label className={labelCls}>
              Telefone (opcional)
              <input
                className={field}
                inputMode="tel"
                value={p.tel ?? ""}
                placeholder="ex.: (61) 3333-4444"
                onChange={(e) =>
                  onChange({ ...value, items: updateAt(value.items, i, { tel: e.target.value }) })
                }
              />
            </label>
            <div className="grid gap-1">
              <LField
                label="Horário (opcional)"
                value={p.hours ?? emptyL()}
                placeholder="ex.: 6h às 20h"
                onChange={(hours) => onChange({ ...value, items: updateAt(value.items, i, { hours }) })}
              />
              <label className="flex items-center gap-2 text-[13px] text-soft">
                <input
                  type="checkbox"
                  checked={!!p.h24}
                  onChange={(e) =>
                    onChange({ ...value, items: updateAt(value.items, i, { h24: e.target.checked }) })
                  }
                />
                Abre 24 horas
              </label>
            </div>
            <label className={labelCls}>
              Como chegar — endereço para o mapa
              <input
                className={field}
                value={p.maps}
                placeholder="ex.: Padaria Nacional, CLN 7 Bloco G, Riacho Fundo I"
                onChange={(e) =>
                  onChange({ ...value, items: updateAt(value.items, i, { maps: e.target.value }) })
                }
              />
            </label>
            <LField
              className="sm:col-span-2"
              label="Dica em uma frase (opcional)"
              value={p.text}
              placeholder="ex.: Café colonial completo; vale ir cedo."
              onChange={(text) => onChange({ ...value, items: updateAt(value.items, i, { text }) })}
            />
            <button
              type="button"
              className={`${removeCls} justify-self-start sm:col-span-2`}
              onClick={() => onChange({ ...value, items: removeAt(value.items, i) })}
            >
              Remover
            </button>
          </div>
        ))}
        <button
          type="button"
          className={addCls}
          onClick={() =>
            onChange({
              ...value,
              items: [...value.items, emptyService(value.items.at(-1)?.cat)],
            })
          }
        >
          + Lugar
        </button>
      </div>
    </div>
  );
}

/**
 * Sugestões de equipamento já cadastrado, logo abaixo do título: aparecem
 * enquanto o equipamento ainda está em branco (sem passos, sem foto), filtradas
 * pelo que a pessoa digita. Clicar puxa título, traduções, passos, foto/vídeo e
 * a foto com itens numerados da última versão salva.
 */
function EquipmentSuggestions({
  library,
  current,
  others,
  onPick,
}: {
  library: EquipmentModel[];
  current: { title: string; empty: boolean };
  others: string[];
  onPick: (m: EquipmentModel) => void;
}) {
  // Começa com 8 pra não ocupar a tela toda no celular; o resto abre no "+ N outros".
  const [showAll, setShowAll] = useState(false);
  if (!current.empty) return null;
  const typed = equipmentKey(current.title).slice(2);
  const used = new Set(others.map(equipmentKey));
  const matches = library.filter((m) => !used.has(m.key) && (!typed || m.key.slice(2).includes(typed)));
  if (matches.length === 0) return null;
  const hidden = showAll ? 0 : Math.max(0, matches.length - 8);
  return (
    <div className="sm:col-span-2">
      <span className="text-[12.5px] font-semibold text-soft">
        Já cadastrado antes — toque para puxar as instruções e a foto:
      </span>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {matches.slice(0, matches.length - hidden).map((m) => (
          <button
            key={m.key}
            type="button"
            title={`Última versão salva em: ${m.source}`}
            onClick={() => onPick(m)}
            className="rounded-full border border-line bg-card px-3 py-1.5 text-[13px] font-semibold text-ink"
          >
            {m.accordion.icon} {m.accordion.title.pt}
          </button>
        ))}
        {hidden > 0 && (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="rounded-full px-3 py-1.5 text-[13px] font-semibold text-terra underline underline-offset-2"
          >
            + {hidden} {hidden === 1 ? "outro" : "outros"}
          </button>
        )}
      </div>
    </div>
  );
}

export function HomeEditor({
  lockShared,
  value,
  onChange,
  equipmentLibrary = [],
  buildingEquipment = [],
}: {
  /** Apartamento seguindo o modelo do prédio: texto de apoio e vídeo de A Casa vêm do prédio. */
  lockShared?: boolean;
  value: HomeValue;
  onChange: (v: HomeValue) => void;
  /** Equipamentos já cadastrados, pra reaproveitar (ver `useEquipmentLibrary`). */
  equipmentLibrary?: EquipmentModel[];
  /** No apartamento com prédio, os Equipamentos do prédio: a mídia que o item sem mídia própria mostra. */
  buildingEquipment?: Accordion[];
}) {
  return (
    <div>
      {!lockShared && (
        <LField label="Texto de apoio" value={value.sub} onChange={(sub) => onChange({ ...value, sub })} />
      )}

      {!lockShared && (
        <>
      <p className="mt-4 text-[13px] font-semibold text-soft">
        Tour de A Casa (opcional)
      </p>
      <p className="mt-0.5 text-[12.5px] text-soft">
        Aparece sempre como a primeira coisa de A Casa, antes dos destaques — ideal pra um tour
        mostrando o apartamento inteiro.
      </p>
      <div className="mt-2">
        <YoutubeField
          label="Tour de A Casa"
          value={value.video ?? ""}
          onChange={(video) => onChange({ ...value, video })}
        />
        {value.video && (
          <button
            type="button"
            className={`${removeCls} mt-1.5`}
            onClick={() => onChange({ ...value, video: "" })}
          >
            Remover vídeo
          </button>
        )}
      </div>

        </>
      )}

      <p className="mt-4 text-[13px] font-semibold text-soft">Destaques (fotos)</p>
      <div className="mt-2 grid gap-2">
        {value.slides.map((s, i) => (
          <div key={i} className={rowCls}>
            <div className="sm:col-span-2">
              <MediaField
                value={s.img}
                onChange={(img) => onChange({ ...value, slides: updateAt(value.slides, i, { img }) })}
              />
            </div>
            <LField
              label="Título"
              value={s.title}
              placeholder="ex.: Quarto premium"
              onChange={(title) => onChange({ ...value, slides: updateAt(value.slides, i, { title }) })}
            />
            <LField
              label="Texto"
              value={s.text}
              onChange={(text) => onChange({ ...value, slides: updateAt(value.slides, i, { text }) })}
            />
            <button
              type="button"
              className={`${removeCls} justify-self-start sm:col-span-2`}
              onClick={() => onChange({ ...value, slides: removeAt(value.slides, i) })}
            >
              Remover
            </button>
          </div>
        ))}
        <button
          type="button"
          className={addCls}
          onClick={() => onChange({ ...value, slides: [...value.slides, emptySlide()] })}
        >
          + Destaque
        </button>
      </div>

      <p className="mt-4 text-[13px] font-semibold text-soft">
        Equipamentos com instruções de uso
      </p>
      <div className="mt-2 grid gap-2">
        {value.accordions.map((a, i) => (
          <div key={i} className={`${rowCls} bg-card`}>
            <label className={labelCls}>
              Emoji
              <input
                className={field}
                value={a.icon}
                placeholder="☕"
                onChange={(e) =>
                  onChange({
                    ...value,
                    accordions: updateAt(value.accordions, i, { icon: e.target.value }),
                  })
                }
              />
            </label>
            <LField
              label="Título"
              value={a.title}
              placeholder="ex.: Cafeteira elétrica"
              onChange={(title) =>
                onChange({ ...value, accordions: updateAt(value.accordions, i, { title }) })
              }
            />
            <EquipmentSuggestions
              library={equipmentLibrary}
              current={{
                title: a.title.pt,
                empty: !a.steps.some((st) => st.body.pt.trim()) && !a.diagram?.img && !a.media,
              }}
              others={value.accordions.filter((_, j) => j !== i).map((x) => x.title.pt)}
              onPick={(m) =>
                onChange({
                  ...value,
                  accordions: value.accordions.map((x, j) =>
                    j === i ? pickEquipment(x, m.accordion, buildingEquipment) : x,
                  ),
                })
              }
            />
            <div className="sm:col-span-2">
              <span className="text-[12.5px] font-semibold text-soft">
                Foto ou vídeo do equipamento (opcional)
              </span>
              <p className="mt-0.5 text-[12px] text-soft">
                Aparece dentro do equipamento, antes dos passos — ex.: um vídeo mostrando como usar.
              </p>
              <div className="mt-1">
                <MediaField
                  value={a.media ?? ""}
                  onChange={(media) =>
                    onChange({ ...value, accordions: updateAt(value.accordions, i, setEquipmentMedia(a, media)) })
                  }
                />
                {a.media && (
                  <button
                    type="button"
                    className={`${removeCls} mt-1.5`}
                    onClick={() =>
                      onChange({ ...value, accordions: updateAt(value.accordions, i, setEquipmentMedia(a, "")) })
                    }
                  >
                    Remover foto/vídeo
                  </button>
                )}
              </div>
            </div>
            <div className="sm:col-span-2">
              <StepListEditor
                steps={a.steps}
                onChange={(steps) =>
                  onChange({ ...value, accordions: updateAt(value.accordions, i, { steps }) })
                }
              />
            </div>
            {!a.diagram && (
              <button
                type="button"
                className={`${addCls} justify-self-start sm:col-span-2`}
                onClick={() =>
                  onChange({
                    ...value,
                    accordions: updateAt(value.accordions, i, { diagram: emptyDiagram() }),
                  })
                }
              >
                + Foto com itens numerados
              </button>
            )}
            {a.diagram && (
              <div className="sm:col-span-2">
                <span className="text-[12.5px] font-semibold text-soft">
                  Foto com itens numerados (opcional)
                </span>
                <p className="mt-0.5 text-[12px] text-soft">
                  Ex.: foto da cafeteira com as partes numeradas. Sem foto, esta parte não aparece no guia.
                </p>
                <div className="mt-1">
                  <MediaField
                    value={a.diagram.img}
                    onChange={(img) =>
                      onChange({
                        ...value,
                        accordions: updateAt(value.accordions, i, {
                          diagram: { ...a.diagram!, img },
                        }),
                      })
                    }
                  />
                </div>
                <p className="mt-3 text-[12.5px] font-semibold text-soft">
                  Itens numerados (aparecem abaixo da foto)
                </p>
                <p className="mt-0.5 text-[12px] text-soft">
                  O número é o que aparece na foto; edite, remova ou acrescente itens à vontade.
                </p>
                <div className="mt-1.5 grid gap-1.5">
                  {a.diagram.legend.map((it, li) => (
                    <div key={li} className="flex items-center gap-2">
                      <input
                        className={`${field} w-14 shrink-0 text-center`}
                        value={it.n}
                        aria-label="Número do item"
                        onChange={(e) =>
                          onChange({
                            ...value,
                            accordions: updateAt(value.accordions, i, {
                              diagram: {
                                ...a.diagram!,
                                legend: updateAt(a.diagram!.legend, li, { n: e.target.value }),
                              },
                            }),
                          })
                        }
                      />
                      <LField
                        className="min-w-0 flex-1"
                        label=""
                        placeholder="ex.: Tampa do reservatório"
                        value={fromL(it.label)}
                        onChange={(label) =>
                          onChange({
                            ...value,
                            accordions: updateAt(value.accordions, i, {
                              diagram: {
                                ...a.diagram!,
                                legend: updateAt(a.diagram!.legend, li, { label: toL(label) }),
                              },
                            }),
                          })
                        }
                      />
                      <button
                        type="button"
                        className={removeCls}
                        onClick={() =>
                          onChange({
                            ...value,
                            accordions: updateAt(value.accordions, i, {
                              diagram: {
                                ...a.diagram!,
                                legend: removeAt(a.diagram!.legend, li),
                              },
                            }),
                          })
                        }
                      >
                        Remover
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className={addCls}
                    onClick={() =>
                      onChange({
                        ...value,
                        accordions: updateAt(value.accordions, i, {
                          diagram: {
                            ...a.diagram!,
                            legend: [
                              ...a.diagram!.legend,
                              {
                                // Próximo número livre (removendo o 2, o novo item não repete o 10).
                                n: String(
                                  Math.max(0, ...a.diagram!.legend.map((it) => parseInt(it.n, 10) || 0)) + 1,
                                ),
                                label: { pt: "", en: "" },
                              },
                            ],
                          },
                        }),
                      })
                    }
                  >
                    + Item numerado
                  </button>
                  <button
                    type="button"
                    className={`${removeCls} justify-self-start`}
                    onClick={() =>
                      onChange({
                        ...value,
                        accordions: updateAt(value.accordions, i, { diagram: undefined }),
                      })
                    }
                  >
                    Não usar foto com itens numerados
                  </button>
                </div>
              </div>
            )}
            <button
              type="button"
              className={`${removeCls} justify-self-start sm:col-span-2`}
              onClick={() => onChange({ ...value, accordions: removeAt(value.accordions, i) })}
            >
              Remover equipamento
            </button>
          </div>
        ))}
        <button
          type="button"
          className={addCls}
          onClick={() =>
            onChange({ ...value, accordions: [...value.accordions, emptyAccordion()] })
          }
        >
          + Equipamento
        </button>
      </div>
    </div>
  );
}

function AlertListEditor({
  alerts,
  onChange,
}: {
  alerts: AlertInput[];
  onChange: (alerts: AlertInput[]) => void;
}) {
  return (
    <div className="grid gap-2 sm:col-span-2">
      <span className="text-[12.5px] font-semibold text-soft">Alertas (opcional)</span>
      {alerts.map((a, i) => (
        <div key={i} className="flex items-start gap-2">
          <input
            className={`${field} w-14 shrink-0 text-center`}
            value={a.icon}
            onChange={(e) => onChange(updateAt(alerts, i, { icon: e.target.value }))}
          />
          <LField
            className="min-w-0 flex-1"
            label=""
            multiline
            value={a.body}
            onChange={(body) => onChange(updateAt(alerts, i, { body }))}
          />
          <button type="button" className={removeCls} onClick={() => onChange(removeAt(alerts, i))}>
            Remover
          </button>
        </div>
      ))}
      <button type="button" className={addCls} onClick={() => onChange([...alerts, emptyAlert()])}>
        + Alerta
      </button>
    </div>
  );
}

function CheckinCardEditor({
  card,
  onChange,
  reuseOptions,
}: {
  card: CheckinCardInput;
  onChange: (card: CheckinCardInput) => void;
  reuseOptions?: ReusableVideo[];
}) {
  return (
    <div className={`${nestedRowCls} sm:grid-cols-2`}>
      <LField
        label="Título do cartão"
        value={card.title}
        placeholder="ex.: Entrando no prédio"
        onChange={(title) => onChange({ ...card, title })}
      />
      <LField
        label="Etiqueta (opcional)"
        value={card.tag}
        placeholder="ex.: {{VAGA}}"
        onChange={(tag) => onChange({ ...card, tag })}
      />
      <div className="sm:col-span-2">
        <span className="text-[12.5px] font-semibold text-soft">Foto de banner (opcional)</span>
        <div className="mt-1">
          <MediaField value={card.banner} onChange={(banner) => onChange({ ...card, banner })} />
        </div>
      </div>
      <StepListEditor steps={card.steps} onChange={(steps) => onChange({ ...card, steps })} />
      <AlertListEditor alerts={card.alerts} onChange={(alerts) => onChange({ ...card, alerts })} />
      <div className="sm:col-span-2">
        <span className="text-[12.5px] font-semibold text-soft">
          Vídeo (opcional, só arquivo de vídeo — ex.: tutorial de como estacionar). Foto vai em
          &quot;Foto de banner&quot;, acima.
        </span>
        <div className="mt-1">
          <MediaField
            accepts="video"
            value={card.video?.src ?? ""}
            onChange={(src) =>
              onChange(setCardVideo(card, src ? { src, label: card.video?.label ?? emptyL() } : undefined))
            }
            reuseOptions={reuseOptions}
            onReuse={(v) => onChange(setCardVideo(card, { src: v.src, label: fromL(v.buttonLabel) }))}
          />
          {card.video?.src && (
            <button
              type="button"
              className={`${removeCls} mt-1.5`}
              onClick={() => onChange(setCardVideo(card, undefined))}
            >
              Remover vídeo
            </button>
          )}
        </div>
        {card.video?.src && !isVideoUrl(card.video.src) && (
          <div className="mt-2 rounded-xl border border-dashed border-line p-3 text-[13px] text-soft">
            Esse arquivo é uma foto, não um vídeo.{" "}
            <button
              type="button"
              className="font-semibold text-terra underline underline-offset-2"
              onClick={() => onChange({ ...setCardVideo(card, undefined), banner: card.banner || card.video!.src })}
            >
              Usar como foto de banner
            </button>
          </div>
        )}
        {card.video?.src && (
          <LField
            className="mt-2"
            label="Legenda do botão de vídeo"
            value={card.video.label}
            placeholder="ex.: ▶ Tutorial em vídeo · como chegar e estacionar"
            onChange={(label) => onChange(setCardVideo(card, { ...card.video!, label }))}
          />
        )}
      </div>
    </div>
  );
}

export function CheckinCardsEditor({
  lockShared,
  value,
  onChange,
  reuseOptions,
}: {
  /** Apartamento seguindo o modelo do prédio: texto de apoio e vídeo de A Casa vêm do prédio. */
  lockShared?: boolean;
  value: CheckinValue;
  onChange: (v: CheckinValue) => void;
  /** Vídeos já enviados por outros apartamentos do mesmo anfitrião/prédio — ver `listHostCheckinVideos`. */
  reuseOptions?: ReusableVideo[];
}) {
  return (
    <div>
      {!lockShared && (
        <LField label="Texto de apoio" value={value.sub} onChange={(sub) => onChange({ ...value, sub })} />
      )}
      <TokenHint />
      <div className="mt-3 grid gap-3">
        {value.cards.map((c, i) => (
          <div key={i}>
            <CheckinCardEditor
              card={c}
              onChange={(card) => onChange({ ...value, cards: updateAt(value.cards, i, card) })}
              reuseOptions={reuseOptions}
            />
            <button
              type="button"
              className={`${removeCls} mt-1.5`}
              onClick={() => onChange({ ...value, cards: removeAt(value.cards, i) })}
            >
              Remover cartão
            </button>
          </div>
        ))}
        <button
          type="button"
          className={addCls}
          onClick={() => onChange({ ...value, cards: [...value.cards, emptyCard()] })}
        >
          + Cartão de check-in
        </button>
      </div>
    </div>
  );
}

export function CheckoutStepsEditor({
  lockShared,
  value,
  onChange,
}: {
  /** Apartamento seguindo o modelo do prédio: texto de apoio e vídeo de A Casa vêm do prédio. */
  lockShared?: boolean;
  value: CheckoutValue;
  onChange: (v: CheckoutValue) => void;
}) {
  return (
    <div>
      {!lockShared && (
        <LField label="Texto de apoio" value={value.sub} onChange={(sub) => onChange({ ...value, sub })} />
      )}
      <TokenHint />
      <div className="mt-3">
        <StepListEditor steps={value.steps} onChange={(steps) => onChange({ ...value, steps })} />
      </div>
    </div>
  );
}
