import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkApartmentMedia, checkBuildingMedia, type MediaCheck } from "@/data/mediaOnSave";

const ID = "dQw4w9WgXcQ";
const DEITADO = `https://youtu.be/${ID}`;
const EM_PE = `https://www.youtube.com/shorts/${ID}`;
const BLOB = "https://k3x9qz7w.public.blob.vercel-storage.com";
const ARQUIVO = `${BLOB}/tour.mp4`;

const apartamento = (buildingId: string | null, homeVideo?: string, deACasa?: string) => ({
  buildingId,
  content: {
    unit: "2202",
    hero: { img: `${BLOB}/capa.jpg` },
    ...(homeVideo !== undefined && { homeVideo }),
    home: {
      ...(deACasa !== undefined && { video: deACasa }),
      slides: [{ id: "s1", img: "/media/sala.webp" }],
      accordions: [{ id: "a1", media: `${BLOB}/cafeteira.mp4` }],
    },
  },
  overrides: buildingId ? { patches: {} } : { home: true },
});

const predio = (video?: string) => ({
  home: { ...(video !== undefined && { video }), slides: [], accordions: [] },
  checkinTemplate: { cards: [{ id: "c1", video: { src: "/media/como-estacionar.mp4" } }] },
  amenities: null,
  tourism: null,
  dining: null,
  defaultHeroImg: `${BLOB}/capa.jpg`,
  defaultFooterImg: null,
});

/**
 * Cada campo de Tour do painel: `salvar` valida o registro com o valor dado nesse campo (e o valor
 * anterior, se houver), e `esperado` é o registro com esse valor, para comparar com o que sai.
 */
type Campo = {
  nome: string;
  lugar: string;
  salvar: (valor: string | undefined, anterior?: { valor?: string }) => MediaCheck<unknown>;
  esperado: (valor: string | undefined) => unknown;
};
const CAMPOS: Campo[] = [
  {
    nome: "Tour do prédio",
    lugar: "Vídeo de apresentação de A Casa",
    salvar: (v, antes) => checkBuildingMedia(predio(v), antes && predio(antes.valor)),
    esperado: (v) => predio(v),
  },
  {
    nome: "Tour de A Casa do apartamento sem prédio",
    lugar: "Vídeo de apresentação de A Casa",
    salvar: (v, antes) =>
      checkApartmentMedia(apartamento(null, undefined, v), antes && apartamento(null, undefined, antes.valor)),
    esperado: (v) => apartamento(null, undefined, v),
  },
  ...[null, "b1"].map((buildingId): Campo => ({
    nome: `"Vídeo deste apartamento", ${buildingId ? "com" : "sem"} prédio`,
    lugar: "Vídeo deste apartamento",
    salvar: (v, antes) =>
      checkApartmentMedia(apartamento(buildingId, v), antes && apartamento(buildingId, antes.valor)),
    esperado: (v) => apartamento(buildingId, v),
  })),
];

const MOTIVO_ARQUIVO =
  "Arquivo de vídeo não é mais aceito. Suba o vídeo no YouTube como Não listado e cole o link.";
const MOTIVO_TEXTO =
  "Esse link não é de um vídeo do YouTube. Cole o link de um vídeo (link de playlist ou de canal não serve).";

for (const { nome, lugar, salvar, esperado } of CAMPOS) {
  describe(`Validação ao gravar: ${nome}`, () => {
    it("link em cada formato sai canônico: /shorts/ em pé, o resto youtu.be", () => {
      for (const [link, canonico] of [
        [`https://www.youtube.com/watch?v=${ID}&t=42s`, DEITADO],
        [`m.youtube.com/watch?v=${ID}`, DEITADO],
        [`https://youtu.be/${ID}?si=AbC_123-x`, DEITADO],
        [`https://www.youtube.com/embed/${ID}`, DEITADO],
        [`https://www.youtube.com/live/${ID}`, DEITADO],
        [`https://www.youtube-nocookie.com/embed/${ID}`, DEITADO],
        [`youtube.com/shorts/${ID}?si=abc`, EM_PE],
        [DEITADO, DEITADO],
        [EM_PE, EM_PE],
      ]) {
        assert.deepEqual(salvar(link), { ok: true, row: esperado(canonico) }, link);
        assert.deepEqual(salvar(link, { valor: ARQUIVO }), { ok: true, row: esperado(canonico) }, link);
      }
    });

    it("texto solto, foto e link que não é de vídeo são recusados, mesmo já gravados", () => {
      for (const valor of ["tour do apartamento", `${BLOB}/sala.jpg`, "https://www.youtube.com/@canal"]) {
        const recusa = { ok: false, error: `${lugar}: ${MOTIVO_TEXTO}` };
        assert.deepEqual(salvar(valor), recusa, valor);
        assert.deepEqual(salvar(valor, { valor }), recusa, valor);
      }
    });

    it("vídeo de arquivo só passa quando já estava no mesmo campo", () => {
      assert.deepEqual(salvar(ARQUIVO, { valor: ARQUIVO }), { ok: true, row: esperado(ARQUIVO) });
      const recusa = { ok: false, error: `${lugar}: ${MOTIVO_ARQUIVO}` };
      assert.deepEqual(salvar(ARQUIVO), recusa, "na criação");
      assert.deepEqual(salvar(ARQUIVO, {}), recusa, "campo antes vazio");
      assert.deepEqual(salvar(ARQUIVO, { valor: `${BLOB}/outro.mp4` }), recusa, "outro arquivo");
      assert.deepEqual(salvar(ARQUIVO, { valor: DEITADO }), recusa, "antes era link");
    });

    it("Tour vazio ou ausente passa", () => {
      for (const valor of [undefined, "", "  "]) {
        assert.deepEqual(salvar(valor), { ok: true, row: esperado(valor) });
        assert.deepEqual(salvar(valor, { valor: ARQUIVO }), { ok: true, row: esperado(valor) });
      }
    });
  });
}

describe("Validação ao gravar: entre campos", () => {
  it("vídeo de arquivo que estava em outro campo de Tour é recusado", () => {
    for (const [novo, anterior] of [
      [apartamento(null, ARQUIVO), apartamento(null, undefined, ARQUIVO)],
      [apartamento(null, undefined, ARQUIVO), apartamento(null, ARQUIVO)],
    ]) {
      assert.equal(checkApartmentMedia(novo, anterior).ok, false);
    }
  });

  it("um apartamento que sai do prédio mantém o vídeo de arquivo que já tinha em A Casa", () => {
    const check = checkApartmentMedia(apartamento(null, undefined, ARQUIVO), apartamento("b1", undefined, ARQUIVO));
    assert.equal(check.ok, true);
  });

  it("o registro recebido não é alterado", () => {
    const novo = apartamento(null, `youtube.com/watch?v=${ID}`);
    checkApartmentMedia(novo);
    assert.deepEqual(novo, apartamento(null, `youtube.com/watch?v=${ID}`));
  });
});
