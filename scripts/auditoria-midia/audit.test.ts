import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { OembedResult } from "../../src/lib/youtube";
import { audit, passed, videoIdsOf, type Records } from "./audit";
import { formatReport } from "./report";

const BLOB = "https://k3x9qz7w.public.blob.vercel-storage.com";
const DEITADO: OembedResult = { status: 200, width: 200, height: 113 };
const SHORT: OembedResult = { status: 200, width: 113, height: 200 };

const apartamento = (slug: string, content: unknown, overrides: unknown = { patches: {} }) => ({
  slug,
  buildingId: "b1",
  content,
  overrides,
});
const predio = (name: string, colunas: Partial<Records["buildings"][number]> = {}) => ({
  name,
  home: null,
  checkinTemplate: { cards: [] },
  amenities: { items: [] },
  tourism: { items: [] },
  dining: { items: [] },
  defaultHeroImg: null,
  defaultFooterImg: null,
  ...colunas,
});

/** A auditoria dos registros com as respostas do oEmbed, por ID: as linhas do relatório e se passou. */
function auditar(records: Partial<Records>, respostas: Record<string, OembedResult> = {}) {
  const result = audit({ apartments: [], buildings: [], ...records }, new Map(Object.entries(respostas)));
  const text = formatReport(result);
  return { text, lines: text.split("\n").map((line) => line.trim()), passed: passed(result) };
}
const temLinha = ({ text, lines }: { text: string; lines: string[] }, line: string) =>
  assert.ok(lines.includes(line), `falta a linha "${line}" em:\n${text}`);

describe("Auditoria: vídeos de arquivo", () => {
  it("lista cada um com a tabela, o registro, o caminho e o endereço igual ao gravado", () => {
    const endereco = `${BLOB}/Video%20Project%201%20%28comprimido%29-AbC.mp4`;
    const cartao = { title: { pt: "Chegou de carro?" }, video: { src: endereco, label: { pt: "▶" } } };
    const relatorio = auditar({
      apartments: [
        apartamento("1305c", { home: { video: "/media/como-estacionar.mp4" } }),
        apartamento("1909c", {}, { patches: { checkin: { edited: { "t:chegou-de-carro": cartao } } } }),
      ],
      buildings: [predio("Residencial DF Plaza", { checkinTemplate: { cards: [{}, cartao] } })],
    });
    assert.equal(
      relatorio.text,
      `Vídeos de arquivo: 3
  apartamento 1305c · content.home.video
    /media/como-estacionar.mp4
  apartamento 1909c · overrides.patches.checkin.edited["t:chegou-de-carro"].video.src
    ${endereco}
  prédio Residencial DF Plaza · checkinTemplate.cards[1].video.src
    ${endereco}

Links do YouTube com problema: 0

Links do YouTube não conferidos: 0

A auditoria não passou: 3 vídeos de arquivo, 0 links do YouTube com problema e 0 não conferidos.`,
    );
    assert.equal(relatorio.passed, false);
  });
});

describe("Auditoria: links do YouTube", () => {
  const ID = "dQw4w9WgXcQ";
  const comTour = (slug: string, homeVideo: string) => apartamento(slug, { homeVideo });

  it("pede uma consulta por ID diferente, seja qual for a forma do link", () => {
    const records: Records = {
      apartments: [
        comTour("101", `https://youtu.be/${ID}`),
        comTour("102", `https://www.youtube.com/shorts/${ID}`),
        comTour("103", "https://youtu.be/aaaaaaaaaaa"),
        comTour("104", "/media/como-estacionar.mp4"),
      ],
      buildings: [predio("Blend", { home: { video: `https://youtu.be/${ID}` }, defaultHeroImg: "/media/hero.webp" })],
    };
    assert.deepEqual(videoIdsOf(records), [ID, "aaaaaaaaaaa"]);
  });

  it("aponta 400, 401, 403 e 404, cada um com o motivo e os lugares onde o link está guardado", () => {
    const motivos: [number, RegExp][] = [
      [400, /não reconhece/],
      [401, /não permite exibi-lo fora do YouTube/],
      [403, /privado/],
      [404, /não existe/],
    ];
    for (const [status, motivo] of motivos) {
      const relatorio = auditar(
        {
          apartments: [comTour("101", `https://youtu.be/${ID}`)],
          buildings: [predio("Blend", { home: { video: `https://www.youtube.com/shorts/${ID}` } })],
        },
        { [ID]: { status } },
      );
      temLinha(relatorio, "Links do YouTube com problema: 1");
      const problema = relatorio.lines.find((line) => line.startsWith(`${ID} · HTTP ${status}: `));
      assert.match(problema ?? relatorio.text, motivo);
      temLinha(relatorio, "apartamento 101 · content.homeVideo");
      temLinha(relatorio, `https://youtu.be/${ID}`);
      temLinha(relatorio, "prédio Blend · home.video");
      temLinha(relatorio, `https://www.youtube.com/shorts/${ID}`);
      temLinha(
        relatorio,
        "A auditoria não passou: 0 vídeos de arquivo, 1 links do YouTube com problema e 0 não conferidos.",
      );
      assert.equal(relatorio.passed, false);
    }
  });

  it("aponta a orientação diferente da guardada, só nos lugares em que ela difere", () => {
    const records = {
      apartments: [comTour("deitado", `https://youtu.be/${ID}`), comTour("em-pe", `https://www.youtube.com/shorts/${ID}`)],
    };
    const short = auditar(records, { [ID]: SHORT });
    temLinha(short, `${ID} · orientação diferente da guardada: pelo YouTube, o link é https://www.youtube.com/shorts/${ID}`);
    temLinha(short, "apartamento deitado · content.homeVideo");
    assert.ok(!short.text.includes("apartamento em-pe"), short.text);
    assert.equal(short.passed, false);

    const deitado = auditar(records, { [ID]: DEITADO });
    temLinha(deitado, `${ID} · orientação diferente da guardada: pelo YouTube, o link é https://youtu.be/${ID}`);
    temLinha(deitado, "apartamento em-pe · content.homeVideo");
    assert.ok(!deitado.text.includes("apartamento deitado"), deitado.text);
    assert.equal(deitado.passed, false);
  });

  it("o link cuja consulta falhou, ou nem foi feita, sai como não conferido e impede passar", () => {
    const records = { apartments: [comTour("101", `https://youtu.be/${ID}`)] };
    const casos: [Record<string, OembedResult>, string][] = [
      [{ [ID]: "network-failure" }, "sem resposta que sirva do YouTube (falha de rede)"],
      [{ [ID]: { status: 429 } }, "sem resposta que sirva do YouTube (HTTP 429)"],
      [{}, "sem resposta que sirva do YouTube (falha de rede)"],
    ];
    for (const [respostas, motivo] of casos) {
      const relatorio = auditar(records, respostas);
      temLinha(relatorio, "Links do YouTube não conferidos: 1");
      temLinha(relatorio, `${ID} · ${motivo}`);
      temLinha(
        relatorio,
        "A auditoria não passou: 0 vídeos de arquivo, 0 links do YouTube com problema e 1 não conferidos.",
      );
      assert.equal(relatorio.passed, false);
    }
  });

  it("aponta o endereço do YouTube que não é de um vídeo, uma vez por endereço, e não o consulta", () => {
    const quebrados = [
      "https://www.youtube.com/playlist?list=PL0123456789",
      "https://youtu.be/dQw4w9WgXc",
      `https://www.youtube.com/shorts/${ID}/`,
    ];
    for (const link of quebrados) {
      const records: Records = {
        apartments: [
          comTour("101", link),
          apartamento("102", {}, { patches: { checkin: { added: [{ id: "c9", video: { src: link } }] } } }),
        ],
        buildings: [predio("Blend", { home: { accordions: [{ id: "a1", media: link }] } })],
      };
      assert.deepEqual(videoIdsOf(records), [], link);
      const relatorio = auditar(records);
      temLinha(relatorio, "Links do YouTube com problema: 1");
      temLinha(
        relatorio,
        "Esse link não é de um vídeo do YouTube. Cole o link de um vídeo (link de playlist ou de canal não serve).",
      );
      temLinha(relatorio, "apartamento 101 · content.homeVideo");
      temLinha(relatorio, "apartamento 102 · overrides.patches.checkin.added[0].video.src");
      temLinha(relatorio, "prédio Blend · home.accordions[0].media");
      temLinha(relatorio, link);
      temLinha(
        relatorio,
        "A auditoria não passou: 0 vídeos de arquivo, 1 links do YouTube com problema e 0 não conferidos.",
      );
      assert.equal(relatorio.passed, false);
    }
  });

  it("não aponta a foto no campo de vídeo do cartão nem o canal do YouTube num campo comum", () => {
    const relatorio = auditar({
      buildings: [
        predio("Blend", {
          // O guia mostra essa foto como banner do cartão.
          checkinTemplate: { cards: [{ id: "c1", video: { src: "/media/garagem.webp" } }] },
          dining: { items: [{ id: "d1", title: "Nazo", site: "https://www.youtube.com/@nazo" }] },
        }),
      ],
    });
    assert.equal(relatorio.passed, true, relatorio.text);
  });
});

describe("Auditoria: veredito", () => {
  it("passa, na última linha, sem vídeo de arquivo e com todo link certo", () => {
    const relatorio = auditar(
      {
        apartments: [
          apartamento("101", { homeVideo: "https://youtu.be/dQw4w9WgXcQ", hero: { img: "/media/hero.webp" } }),
          apartamento("102", { homeVideo: "https://www.youtube.com/shorts/aaaaaaaaaaa" }),
        ],
        buildings: [predio("Blend")],
      },
      { dQw4w9WgXcQ: DEITADO, aaaaaaaaaaa: SHORT },
    );
    assert.equal(
      relatorio.lines.at(-1),
      "A auditoria passou: nenhum vídeo de arquivo e nenhum link do YouTube com problema.",
    );
    assert.equal(relatorio.passed, true);
  });
});
