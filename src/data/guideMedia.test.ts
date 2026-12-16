import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { apartmentPreview } from "@/data/apartmentPreview";
import { buildApartmentRecord, guideContentFromStored, type ApartmentFormInput } from "@/data/buildApartmentContent";
import { guideMedia } from "@/data/guideMedia";
import type { Lang } from "@/data/idioma";
import { newBuildingTemplate } from "@/data/starter";
import { formularioNoPredio } from "@/data/testFixtures";

const DO_APARTAMENTO = "dQw4w9WgXcQ";
const DO_PREDIO = "jNQXAC9IVRw";
const ARQUIVO = "https://k3x9qz7w.public.blob.vercel-storage.com/tour.mp4";

/**
 * O que o Tour mostra no guia de um apartamento do DF Plaza, do formulário do cadastro ao guia
 * montado, com o Tour do prédio dado.
 */
function tourNoGuia(campos: Partial<ApartmentFormInput>, tourDoPredio?: string, lang: Lang = "pt") {
  const modelo = newBuildingTemplate();
  const predio = { ...modelo, home: { ...modelo.home, ...(tourDoPredio && { video: tourDoPredio }) } };
  const { content, overrides } = buildApartmentRecord(formularioNoPredio(campos), "Anfitriã", undefined, predio);
  return guideMedia(guideContentFromStored(content, predio, overrides), lang).tour;
}

const player = (id: string, portrait: boolean, lang: Lang = "pt") => ({
  kind: "youtube",
  miniatura: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  playerUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0&hl=${lang}&cc_lang_pref=${lang}`,
  portrait,
});

describe("O que o Tour mostra no guia", () => {
  it("Tour próprio deitado: player deitado, com Miniatura e endereço", () => {
    assert.deepEqual(tourNoGuia({ homeVideo: `https://youtu.be/${DO_APARTAMENTO}` }), player(DO_APARTAMENTO, false));
  });

  it("Tour próprio que é Short: player em pé", () => {
    assert.deepEqual(
      tourNoGuia({ homeVideo: `https://www.youtube.com/shorts/${DO_APARTAMENTO}` }),
      player(DO_APARTAMENTO, true),
    );
  });

  it("o player segue o idioma do guia", () => {
    assert.deepEqual(
      tourNoGuia({ homeVideo: `https://youtu.be/${DO_APARTAMENTO}` }, undefined, "en"),
      player(DO_APARTAMENTO, false, "en"),
    );
  });

  it("sem Tour próprio, aparece o do prédio", () => {
    for (const homeVideo of ["", "   "]) {
      assert.deepEqual(tourNoGuia({ homeVideo }, `https://youtu.be/${DO_PREDIO}`), player(DO_PREDIO, false));
    }
  });

  it("o Tour próprio com link vence o do prédio", () => {
    assert.deepEqual(
      tourNoGuia({ homeVideo: `https://youtu.be/${DO_APARTAMENTO}` }, `https://youtu.be/${DO_PREDIO}`),
      player(DO_APARTAMENTO, false),
    );
  });

  it("sem prédio, o Tour próprio vence o de A Casa", () => {
    const form = formularioNoPredio({
      building: "",
      homeVideo: `https://youtu.be/${DO_APARTAMENTO}`,
      overrides: { home: true },
      overrideHome: { sub: { pt: "", en: "", es: "" }, video: `https://youtu.be/${DO_PREDIO}`, slides: [], accordions: [] },
    });
    const tour = (campos: Partial<ApartmentFormInput>) =>
      guideMedia(apartmentPreview({ ...form, ...campos }, "Anfitriã", undefined, []).guide, "pt").tour;
    assert.deepEqual(tour({}), player(DO_APARTAMENTO, false));
    assert.deepEqual(tour({ homeVideo: "" }), player(DO_PREDIO, false));
  });

  it("Tour com vídeo de arquivo: o resultado provisório \"vídeo de arquivo\", próprio ou do prédio", () => {
    const arquivo = { kind: "videoFile", src: ARQUIVO };
    assert.deepEqual(tourNoGuia({ homeVideo: ARQUIVO }, `https://youtu.be/${DO_PREDIO}`), arquivo);
    assert.deepEqual(tourNoGuia({}, ARQUIVO), arquivo);
  });

  it("Tour próprio com uma foto ou texto solto: nada, e o do prédio não aparece no lugar", () => {
    for (const homeVideo of ["/media/sala.webp", "tour do apartamento"]) {
      assert.equal(tourNoGuia({ homeVideo }, `https://youtu.be/${DO_PREDIO}`), undefined);
    }
  });

  it("sem Tour, nada", () => {
    assert.equal(tourNoGuia({}), undefined);
  });
});
