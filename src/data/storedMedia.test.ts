import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { apartmentMedia, buildingMedia, type MediaPlace } from "@/data/storedMedia";

const BLOB = "https://k3x9qz7w.public.blob.vercel-storage.com";
const YOUTUBE = "https://youtu.be/dQw4w9WgXcQ";
const t = (pt: string) => ({ pt, en: pt });

/** Os lugares na ordem do caminho, para comparar duas listas sem depender da ordem do percurso. */
const porCaminho = (places: MediaPlace[]) =>
  [...places].sort((a, b) => (JSON.stringify([a.column, a.path]) < JSON.stringify([b.column, b.path]) ? -1 : 1));
const mesmosLugares = (actual: MediaPlace[], expected: MediaPlace[]) =>
  assert.deepEqual(porCaminho(actual), porCaminho(expected));

describe("Mídia gravada de um apartamento", () => {
  it("devolve cada lugar conhecido do conteúdo e dos Ajustes", () => {
    const content = {
      unit: "2202",
      hero: { img: `${BLOB}/capa.jpg`, sub: t("DF Plaza"), facts: [{ k: t("Torre A"), v: t("22º andar") }] },
      homeVideo: YOUTUBE,
      checkin: {
        sub: t("Chegada"),
        cards: [
          { id: "c1", title: t("Portaria"), steps: [{ n: "1", body: t("Toque o interfone.") }] },
          {
            title: t("Chegou de carro?"),
            banner: "/media/predio.webp",
            steps: [],
            video: { src: "/media/como-estacionar.mp4", poster: "/media/como-estacionar-poster.jpg", label: t("▶ Vídeo") },
          },
        ],
      },
      home: {
        sub: t(""),
        slides: [{ id: "s1", img: "/media/sala.webp", title: t("Sala"), text: t("") }],
        accordions: [
          {
            id: "a1",
            icon: "☕",
            title: t("Cafeteira"),
            steps: [],
            media: `${BLOB}/cafeteira%20%281%29.mp4`,
            diagram: { img: "/media/partes.webp", alt: "Partes", legend: [{ n: "1", label: t("Botão") }] },
          },
        ],
      },
      amenities: { sub: t(""), items: [{ id: "l1", img: "/media/piscina.webp", title: t("Piscina"), text: t("") }] },
      tourism: { sub: t(""), items: [{ id: "b1", img: "/media/catedral.webp", title: "Catedral", text: t(""), meta: "" }] },
      dining: { sub: t(""), items: [{ img: "/media/nazo.webp", title: "Nazo Japonês", text: t(""), meta: "" }] },
      footer: { img: "/media/mesa.webp", msg: t("Boa estadia!") },
    };
    const overrides = {
      patches: {
        checkin: {
          edited: {
            "t:chegou-de-carro": {
              id: "t:chegou-de-carro",
              title: t("Chegou de carro?"),
              banner: "/media/garagem.webp",
              steps: [],
              video: { src: `${BLOB}/garagem.MOV`, poster: "/media/garagem.jpg", label: t("▶ Garagem") },
            },
          },
          removed: ["t:portaria"],
          added: [{ id: "c9", title: t("Bicicletário"), steps: [], video: { src: YOUTUBE, label: t("▶ Vídeo") } }],
        },
        accordions: {
          edited: {
            e1: {
              id: "e1",
              icon: "🔥",
              title: t("Fogão"),
              steps: [],
              media: `${BLOB}/fogao.jpg`,
              diagram: { img: "/media/bocas.webp", alt: "", legend: [] },
            },
          },
          added: [
            { id: "e9", icon: "📺", title: t("TV"), steps: [], media: YOUTUBE, diagram: { img: "/media/tv.webp", alt: "", legend: [] } },
          ],
        },
        slides: {
          edited: { s7: { id: "s7", img: "/media/quarto.webp", title: t("Quarto"), text: t("") } },
          added: [{ id: "s9", img: "/media/vista.webp", title: t("Vista"), text: t("") }],
        },
        amenities: { edited: { l7: { id: "l7", img: "/media/sauna.webp", title: t("Sauna"), text: t("") } } },
        tourism: { added: [{ id: "b9", img: "/media/torre.webp", title: "Torre de TV", text: t(""), meta: "" }] },
        dining: { edited: { d7: { id: "d7", img: "/media/elpaso.webp", title: "El Paso", text: t(""), meta: "" } } },
      },
    };

    const noConteudo = { table: "Apartment", column: "content" } as const;
    const noAjuste = { table: "Apartment", column: "overrides" } as const;
    mesmosLugares(apartmentMedia({ buildingId: "b1", content, overrides }), [
      { ...noConteudo, path: ["hero", "img"], placeKind: "photo", field: "Capa", value: `${BLOB}/capa.jpg` },
      { ...noConteudo, path: ["homeVideo"], placeKind: "tour", value: YOUTUBE },
      { ...noConteudo, path: ["checkin", "cards", 1, "banner"], placeKind: "photo", field: "Foto de banner", itemId: "t:chegou-de-carro", value: "/media/predio.webp" },
      { ...noConteudo, path: ["checkin", "cards", 1, "video", "src"], placeKind: "checkinVideo", itemId: "t:chegou-de-carro", value: "/media/como-estacionar.mp4" },
      { ...noConteudo, path: ["checkin", "cards", 1, "video", "poster"], placeKind: "checkinVideoPoster", itemId: "t:chegou-de-carro", value: "/media/como-estacionar-poster.jpg" },
      { ...noConteudo, path: ["home", "slides", 0, "img"], placeKind: "photo", field: "Destaques", itemId: "s1", value: "/media/sala.webp" },
      { ...noConteudo, path: ["home", "accordions", 0, "media"], placeKind: "equipment", itemId: "a1", value: `${BLOB}/cafeteira%20%281%29.mp4` },
      { ...noConteudo, path: ["home", "accordions", 0, "diagram", "img"], placeKind: "photo", field: "Foto com itens numerados", itemId: "a1", value: "/media/partes.webp" },
      { ...noConteudo, path: ["amenities", "items", 0, "img"], placeKind: "photo", field: "Lazer", itemId: "l1", value: "/media/piscina.webp" },
      { ...noConteudo, path: ["tourism", "items", 0, "img"], placeKind: "photo", field: "Brasília", itemId: "b1", value: "/media/catedral.webp" },
      { ...noConteudo, path: ["dining", "items", 0, "img"], placeKind: "photo", field: "Onde Comer", itemId: "t:nazo-japones", value: "/media/nazo.webp" },
      { ...noConteudo, path: ["footer", "img"], placeKind: "photo", field: "Foto de despedida", value: "/media/mesa.webp" },
      { ...noAjuste, path: ["patches", "checkin", "edited", "t:chegou-de-carro", "banner"], placeKind: "photo", field: "Foto de banner", itemId: "t:chegou-de-carro", value: "/media/garagem.webp" },
      { ...noAjuste, path: ["patches", "checkin", "edited", "t:chegou-de-carro", "video", "src"], placeKind: "checkinVideo", itemId: "t:chegou-de-carro", value: `${BLOB}/garagem.MOV` },
      { ...noAjuste, path: ["patches", "checkin", "edited", "t:chegou-de-carro", "video", "poster"], placeKind: "checkinVideoPoster", itemId: "t:chegou-de-carro", value: "/media/garagem.jpg" },
      { ...noAjuste, path: ["patches", "checkin", "added", 0, "video", "src"], placeKind: "checkinVideo", itemId: "c9", value: YOUTUBE },
      { ...noAjuste, path: ["patches", "accordions", "edited", "e1", "media"], placeKind: "equipment", itemId: "e1", value: `${BLOB}/fogao.jpg` },
      { ...noAjuste, path: ["patches", "accordions", "added", 0, "media"], placeKind: "equipment", itemId: "e9", value: YOUTUBE },
      { ...noAjuste, path: ["patches", "accordions", "added", 0, "diagram", "img"], placeKind: "photo", field: "Foto com itens numerados", itemId: "e9", value: "/media/tv.webp" },
      { ...noAjuste, path: ["patches", "accordions", "edited", "e1", "diagram", "img"], placeKind: "photo", field: "Foto com itens numerados", itemId: "e1", value: "/media/bocas.webp" },
      { ...noAjuste, path: ["patches", "slides", "edited", "s7", "img"], placeKind: "photo", field: "Destaques", itemId: "s7", value: "/media/quarto.webp" },
      { ...noAjuste, path: ["patches", "slides", "added", 0, "img"], placeKind: "photo", field: "Destaques", itemId: "s9", value: "/media/vista.webp" },
      { ...noAjuste, path: ["patches", "amenities", "edited", "l7", "img"], placeKind: "photo", field: "Lazer", itemId: "l7", value: "/media/sauna.webp" },
      { ...noAjuste, path: ["patches", "tourism", "added", 0, "img"], placeKind: "photo", field: "Brasília", itemId: "b9", value: "/media/torre.webp" },
      { ...noAjuste, path: ["patches", "dining", "edited", "d7", "img"], placeKind: "photo", field: "Onde Comer", itemId: "d7", value: "/media/elpaso.webp" },
    ]);
  });
});

describe("Tour de um apartamento", () => {
  const doPredioAntigo = `${BLOB}/tour-antigo.mp4`;
  const content = { homeVideo: YOUTUBE, home: { sub: t(""), video: doPredioAntigo, slides: [], accordions: [] } };
  const proprio = { table: "Apartment", column: "content", path: ["homeVideo"], placeKind: "tour", value: YOUTUBE } as const;
  const deACasa = { table: "Apartment", column: "content", path: ["home", "video"], value: doPredioAntigo } as const;

  it("sem prédio, o Tour próprio e o de A Casa entram os dois como Tour", () => {
    mesmosLugares(apartmentMedia({ buildingId: null, content, overrides: { home: true } }), [
      proprio,
      { ...deACasa, placeKind: "tour" },
    ]);
  });

  it("com prédio e Ajustes, o Tour próprio é Tour e o campo antigo de A Casa é outro texto", () => {
    for (const overrides of [{ patches: {} }, { home: true, patches: {} }]) {
      mesmosLugares(apartmentMedia({ buildingId: "b1", content, overrides }), [
        proprio,
        { ...deACasa, placeKind: "otherText" },
      ]);
    }
  });

  it("no Modo antigo, o vídeo de A Casa só é Tour se a seção inteira for do apartamento", () => {
    mesmosLugares(apartmentMedia({ buildingId: "b1", content, overrides: { home: true } }), [
      proprio,
      { ...deACasa, placeKind: "tour" },
    ]);
    for (const overrides of [null, {}, { home: false, rules: true }]) {
      mesmosLugares(apartmentMedia({ buildingId: "b1", content, overrides }), [
        proprio,
        { ...deACasa, placeKind: "otherText" },
      ]);
    }
  });
});

describe("Garantia para formatos antigos", () => {
  const lugares = (content: unknown, overrides: unknown = null) =>
    apartmentMedia({ buildingId: "b1", content, overrides }).map(({ column, path, placeKind, itemId, value }) => ({
      column,
      path,
      placeKind,
      itemId,
      value,
    }));

  it("todo vídeo de arquivo e todo link do YouTube fora dos lugares conhecidos entra, com o caminho; foto e texto, não", () => {
    const content = {
      videoTour: `${BLOB}/antigo.webm`,
      intro: "Boas-vindas",
      banners: ["/media/hero.webp", { midia: { arquivo: "/media/como-estacionar.mp4" } }],
      checkin: { cards: [{ id: "c1", title: t("Portaria"), video: `${BLOB}/portaria.mov` }] },
      services: { sub: t(""), items: [{ title: "UPA 24h", text: t(""), meta: "", site: YOUTUBE }] },
    };
    const overrides = {
      patches: {
        rules: { edited: { r1: { id: "r1", icon: "🤫", title: t("Silêncio"), text: t(YOUTUBE) } } },
        checkout: { added: [{ n: "4", body: t("/media/saida.mp4") }] },
      },
    };
    assert.deepEqual(lugares(content, overrides), [
      { column: "content", path: ["videoTour"], placeKind: "otherText", itemId: undefined, value: `${BLOB}/antigo.webm` },
      { column: "content", path: ["banners", 1, "midia", "arquivo"], placeKind: "otherText", itemId: undefined, value: "/media/como-estacionar.mp4" },
      { column: "content", path: ["checkin", "cards", 0, "video"], placeKind: "otherText", itemId: "c1", value: `${BLOB}/portaria.mov` },
      { column: "content", path: ["services", "items", 0, "site"], placeKind: "otherText", itemId: "t:upa-24h", value: YOUTUBE },
      { column: "overrides", path: ["patches", "rules", "edited", "r1", "text", "pt"], placeKind: "otherText", itemId: "r1", value: YOUTUBE },
      { column: "overrides", path: ["patches", "rules", "edited", "r1", "text", "en"], placeKind: "otherText", itemId: "r1", value: YOUTUBE },
      { column: "overrides", path: ["patches", "checkout", "added", 0, "body", "pt"], placeKind: "otherText", itemId: "n:4", value: "/media/saida.mp4" },
      { column: "overrides", path: ["patches", "checkout", "added", 0, "body", "en"], placeKind: "otherText", itemId: "n:4", value: "/media/saida.mp4" },
    ]);
  });

  it("uma coluna que é só um texto entra com o caminho vazio", () => {
    assert.deepEqual(lugares(YOUTUBE), [
      { column: "content", path: [], placeKind: "otherText", itemId: undefined, value: YOUTUBE },
    ]);
  });

  it("coluna nula e valor fora do formato esperado não derrubam o percurso nem escondem o resto", () => {
    for (const content of [null, undefined, 5, "texto", [], { checkin: null, home: 3, hero: "x" }]) {
      assert.deepEqual(lugares(content, content), []);
    }
    const cards = [null, 7, { video: { src: "/media/a.mp4" } }, { title: null, video: { src: "/media/b.mp4" } }];
    assert.deepEqual(lugares({ checkin: { cards } }), [
      { column: "content", path: ["checkin", "cards", 2, "video", "src"], placeKind: "checkinVideo", itemId: undefined, value: "/media/a.mp4" },
      { column: "content", path: ["checkin", "cards", 3, "video", "src"], placeKind: "checkinVideo", itemId: undefined, value: "/media/b.mp4" },
    ]);
  });

  it("dois itens de mesmo título e sem id têm ids diferentes, como no Ajuste", () => {
    const card = (src: string) => ({ title: t("Portaria"), steps: [], video: { src, label: t("▶") } });
    const ids = lugares({ checkin: { cards: [card("/media/a.mp4"), card("/media/b.mp4")] } }).map((p) => p.itemId);
    assert.deepEqual(ids, ["t:portaria", "t:portaria~2"]);
  });

  it("mídia removida de um item editado (nula) não entra na lista", () => {
    const overrides = {
      patches: {
        checkin: { edited: { c1: { id: "c1", title: t("Portaria"), steps: [], video: null } } },
        accordions: { edited: { a1: { id: "a1", icon: "☕", title: t("Cafeteira"), steps: [], media: null } } },
      },
    };
    assert.deepEqual(lugares({ homeVideo: "" }, overrides), []);
  });
});

describe("Mídia gravada de um prédio", () => {
  const predio = {
    home: {
      sub: t(""),
      video: `${BLOB}/tour-predio.mp4`,
      slides: [{ id: "s1", img: "/media/sala.webp", title: t("Sala"), text: t("") }],
      accordions: [
        {
          title: t("Ar-condicionado"),
          icon: "❄️",
          steps: [],
          media: YOUTUBE,
          diagram: { img: "/media/controle.webp", alt: "", legend: [] },
        },
      ],
    },
    checkinTemplate: {
      sub: t(""),
      cards: [
        {
          id: "c1",
          title: t("Chegou de carro?"),
          banner: "/media/predio.webp",
          steps: [],
          video: { src: "/media/como-estacionar.mp4", poster: "/media/como-estacionar-poster.jpg", label: t("▶ Vídeo") },
        },
      ],
    },
    amenities: { sub: t(""), items: [{ id: "l1", img: "/media/piscina.webp", title: t("Piscina"), text: t("") }] },
    tourism: { sub: t(""), items: [{ id: "b1", img: "/media/catedral.webp", title: "Catedral", text: t(""), meta: "" }] },
    dining: { sub: t(""), items: [{ id: "d1", img: "/media/nazo.webp", title: "Nazo", text: t(""), meta: "", site: YOUTUBE }] },
    defaultHeroImg: `${BLOB}/capa.jpg`,
    defaultFooterImg: `${BLOB}/despedida.mp4`,
  };
  const foraDeACasa: MediaPlace[] = [
    { table: "Building", column: "checkinTemplate", path: ["cards", 0, "banner"], placeKind: "photo", field: "Foto de banner", itemId: "c1", value: "/media/predio.webp" },
    { table: "Building", column: "checkinTemplate", path: ["cards", 0, "video", "src"], placeKind: "checkinVideo", itemId: "c1", value: "/media/como-estacionar.mp4" },
    { table: "Building", column: "checkinTemplate", path: ["cards", 0, "video", "poster"], placeKind: "checkinVideoPoster", itemId: "c1", value: "/media/como-estacionar-poster.jpg" },
    { table: "Building", column: "amenities", path: ["items", 0, "img"], placeKind: "photo", field: "Lazer", itemId: "l1", value: "/media/piscina.webp" },
    { table: "Building", column: "tourism", path: ["items", 0, "img"], placeKind: "photo", field: "Brasília", itemId: "b1", value: "/media/catedral.webp" },
    { table: "Building", column: "dining", path: ["items", 0, "img"], placeKind: "photo", field: "Onde Comer", itemId: "d1", value: "/media/nazo.webp" },
    { table: "Building", column: "dining", path: ["items", 0, "site"], placeKind: "otherText", itemId: "d1", value: YOUTUBE },
    { table: "Building", column: "defaultHeroImg", path: [], placeKind: "photo", field: "Capa padrão", value: `${BLOB}/capa.jpg` },
    { table: "Building", column: "defaultFooterImg", path: [], placeKind: "photo", field: "Foto de despedida padrão", value: `${BLOB}/despedida.mp4` },
  ];

  it("cobre as sete colunas", () => {
    mesmosLugares(buildingMedia(predio), [
      { table: "Building", column: "home", path: ["video"], placeKind: "tour", value: `${BLOB}/tour-predio.mp4` },
      { table: "Building", column: "home", path: ["slides", 0, "img"], placeKind: "photo", field: "Destaques", itemId: "s1", value: "/media/sala.webp" },
      { table: "Building", column: "home", path: ["accordions", 0, "media"], placeKind: "equipment", itemId: "t:ar-condicionado", value: YOUTUBE },
      { table: "Building", column: "home", path: ["accordions", 0, "diagram", "img"], placeKind: "photo", field: "Foto com itens numerados", itemId: "t:ar-condicionado", value: "/media/controle.webp" },
      ...foraDeACasa,
    ]);
  });

  it("um prédio antigo sem A Casa (coluna nula) devolve o resto", () => {
    mesmosLugares(buildingMedia({ ...predio, home: null }), foraDeACasa);
  });
});
