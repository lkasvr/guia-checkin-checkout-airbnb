import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Accordion, Apartment, CheckinCard, ItemPatches, L } from "@/data/types";
import {
  buildApartmentRecord,
  guideContentFromStored,
  type ApartmentFormInput,
  type BuildingTemplate,
} from "@/data/buildApartmentContent";
import { legacyCheckinCopy } from "@/data/checkinTemplate";
import { followBuildingMedia } from "@/data/apartmentPreview";
import { apartmentSource, collectEquipment } from "@/data/equipmentLibrary";
import { textoNoIdioma } from "@/data/idioma";
import { pickEquipment, setCardVideo, setEquipmentMedia } from "@/data/mainMedia";
import { legacyToPatches } from "@/data/patches";
import {
  emptyAccordion,
  emptyCard,
  emptyL,
  type AccordionInput,
  type CheckinCardInput,
} from "@/data/sectionContent";
import { newBuildingTemplate, starterContent } from "@/data/starter";
import { abrirEditor, formularioNoPredio, reabrirEditores } from "@/data/testFixtures";

const l = (pt: string, en: string, es: string): L => ({ pt, en, es });

const DO_PREDIO = "https://youtu.be/jNQXAC9IVRw";
const DO_APARTAMENTO = "https://youtu.be/dQw4w9WgXcQ";
const TROCADO_NO_PREDIO = "https://www.youtube.com/shorts/aqz-KE-bpKQ";
const ARQUIVO = "/media/como-estacionar.mp4";

const LEGENDA = l("▶ Tutorial · vaga {{VAGA}}", "▶ Tutorial · spot {{VAGA}}", "▶ Tutorial · plaza {{VAGA}}");
const LEGENDA_PREENCHIDA = l("▶ Tutorial · vaga 269", "▶ Tutorial · spot 269", "▶ Tutorial · plaza 269");

const CARRO = "carro";
const FOGAO = "fogao";

const cartaoDoCarro: CheckinCard = {
  id: CARRO,
  title: l("Chegou de carro?", "Arriving by car?", "¿Llegas en auto?"),
  banner: "/media/garagem.webp",
  steps: [{ n: "1", body: l("Entre na garagem.", "Enter the garage.", "Entra al garaje.") }],
  video: { src: DO_PREDIO, label: LEGENDA },
};
const fogao: Accordion = {
  id: FOGAO,
  icon: "🔥",
  title: l("Fogão", "Stove", "Cocina"),
  steps: [{ n: "1", body: l("Gire o botão.", "Turn the knob.", "Gira la perilla.") }],
  media: "/media/fogao.webp",
  diagram: { img: "/media/bocas.webp", alt: "Bocas", legend: [] },
};

/** O prédio do teste, com um cartão de check-in e um Equipamento; cada teste troca o que examina. */
function predioCom(
  cartao: Partial<CheckinCard> = {},
  equipamento: Partial<Accordion> = {},
): BuildingTemplate {
  const modelo = newBuildingTemplate();
  return {
    ...modelo,
    home: { ...modelo.home, accordions: [{ ...fogao, ...equipamento }] },
    checkinTemplate: { ...modelo.checkinTemplate, cards: [{ ...cartaoDoCarro, ...cartao }] },
  };
}
const predio = predioCom();
const predioSemMidia = predioCom({ video: undefined }, { media: undefined });

const formulario = formularioNoPredio({ parking: "269" });

/** Muda o cartão "Chegou de carro?" no editor do check-in aberto. */
function mudarCartao(
  form: ApartmentFormInput,
  mudanca: (c: CheckinCardInput) => CheckinCardInput,
): ApartmentFormInput {
  const aberto = form.checkinOverride!;
  return {
    ...form,
    checkinOverride: { ...aberto, cards: aberto.cards.map((c) => (c.id === CARRO ? mudanca(c) : c)) },
  };
}
/** Muda o Equipamento "Fogão" no editor de A Casa aberto. */
function mudarFogao(
  form: ApartmentFormInput,
  mudanca: (a: AccordionInput) => AccordionInput,
): ApartmentFormInput {
  const aberto = form.overrideHome!;
  return {
    ...form,
    overrideHome: {
      ...aberto,
      accordions: aberto.accordions.map((a) => (a.id === FOGAO ? mudanca(a) : a)),
    },
  };
}

/** O que o cadastro grava, depois de passar pelo JSON do banco. */
function gravar(form: ApartmentFormInput, modelo: BuildingTemplate) {
  const registro = buildApartmentRecord(form, "Anfitriã", undefined, modelo);
  const { content, overrides } = JSON.parse(JSON.stringify(registro)) as typeof registro;
  return { content, patches: overrides.patches! };
}
type Gravado = ReturnType<typeof gravar>;

const guiaDe = ({ content, patches }: Gravado, modelo: BuildingTemplate) =>
  guideContentFromStored(content, modelo, { patches });
const cartaoEditado = (g: { patches: ItemPatches }) => g.patches.checkin?.edited?.[CARRO];
const fogaoEditado = (g: { patches: ItemPatches }) => g.patches.accordions?.edited?.[FOGAO];
function cartaoNoGuia(guia: Apartment): CheckinCard {
  const achado = guia.checkin.cards.find((c) => c.id === CARRO);
  assert.ok(achado, "não há o cartão no guia");
  return achado;
}
function fogaoNoGuia(guia: Apartment): Accordion {
  const achado = guia.home.accordions.find((a) => a.id === FOGAO);
  assert.ok(achado, "não há o Equipamento no guia");
  return achado;
}

/** Cadastra um apartamento novo com o cartão mudado no editor. */
const cadastrarComCartao = (modelo: BuildingTemplate, mudanca: (c: CheckinCardInput) => CheckinCardInput) =>
  gravar(mudarCartao(abrirEditor(formulario, modelo, "checkin"), mudanca), modelo);
/** Cadastra um apartamento novo com o Fogão mudado no editor. */
const cadastrarComFogao = (modelo: BuildingTemplate, mudanca: (a: AccordionInput) => AccordionInput) =>
  gravar(mudarFogao(abrirEditor(formulario, modelo, "home"), mudanca), modelo);

const tituloNovo = <T extends { title: CheckinCardInput["title"] }>(item: T): T => ({
  ...item,
  title: emptyL("Título do apartamento"),
});
const legendaEmPt = (pt: string) => (c: CheckinCardInput) =>
  setCardVideo(c, { ...c.video!, label: { ...c.video!.label, pt } });
const legendaEmIngles = (c: CheckinCardInput) =>
  setCardVideo(c, { ...c.video!, label: { ...c.video!.label, en: "▶ My own English" } });
const trocarVideo = (c: CheckinCardInput) =>
  setCardVideo(c, { src: DO_APARTAMENTO, label: emptyL("▶ Meu vídeo") });
const removerVideo = (c: CheckinCardInput) => setCardVideo(c, undefined);
const removerMidia = (a: AccordionInput) => setEquipmentMedia(a, "");

describe("Vídeo do cartão de check-in herdado", () => {
  it("editar só o título: o item fica sem a chave, e o guia mostra o vídeo e a legenda do prédio", () => {
    const gravado = cadastrarComCartao(predio, tituloNovo);
    assert.equal(cartaoEditado(gravado)?.title.pt, "Título do apartamento");
    assert.ok(!("video" in cartaoEditado(gravado)!));
    assert.deepEqual(cartaoNoGuia(guiaDe(gravado, predio)).video, { src: DO_PREDIO, label: LEGENDA_PREENCHIDA });
  });

  it("trocar o vídeo: o item guarda o link com a legenda, e o guia o mostra", () => {
    const gravado = cadastrarComCartao(predio, trocarVideo);
    const proprio = { src: DO_APARTAMENTO, label: { pt: "▶ Meu vídeo", en: "▶ Meu vídeo" } };
    assert.deepEqual(cartaoEditado(gravado)?.video, proprio);
    assert.deepEqual(cartaoNoGuia(guiaDe(gravado, predio)).video, proprio);
  });

  it("outro link com a legenda vazia vira \"▶ Vídeo\"", () => {
    const gravado = cadastrarComCartao(predio, (c) => setCardVideo(c, { src: DO_APARTAMENTO, label: emptyL() }));
    assert.equal(cartaoEditado(gravado)?.video?.label.pt, "▶ Vídeo");
  });

  it("mudar só a legenda em português: o item guarda link e legenda", () => {
    const video = cartaoEditado(cadastrarComCartao(predio, legendaEmPt("▶ Como estacionar")))?.video;
    assert.equal(video?.src, DO_PREDIO);
    assert.equal(video?.label.pt, "▶ Como estacionar");
  });

  it("mudar só o inglês da legenda: o cartão não é gravado como editado, e o inglês volta ao do prédio", () => {
    const gravado = cadastrarComCartao(predio, legendaEmIngles);
    assert.equal(gravado.patches.checkin, undefined);
    const { label } = cartaoNoGuia(guiaDe(gravado, predio)).video!;
    assert.equal(textoNoIdioma(label, "en"), LEGENDA_PREENCHIDA.en);
  });

  it("mudar o título e o inglês da legenda: o item é gravado sem a chave", () => {
    const gravado = cadastrarComCartao(predio, (c) => legendaEmIngles(tituloNovo(c)));
    assert.ok(cartaoEditado(gravado));
    assert.ok(!("video" in cartaoEditado(gravado)!));
  });

  it("remover com o prédio tendo vídeo: chave nula, e o guia sai sem a chave", () => {
    const gravado = cadastrarComCartao(predio, removerVideo);
    assert.equal(cartaoEditado(gravado)?.video, null);
    assert.ok(!("video" in cartaoNoGuia(guiaDe(gravado, predio))));
  });

  it("remover um vídeo próprio com o prédio sem vídeo: chave nula, e continua sem quando o prédio ganha um", () => {
    const comProprio = cadastrarComCartao(predioSemMidia, trocarVideo);
    const aberto = reabrirEditores(formulario, predioSemMidia, comProprio.patches);
    const gravado = gravar(mudarCartao(aberto, removerVideo), predioSemMidia);
    assert.equal(cartaoEditado(gravado)?.video, null);
    assert.equal(cartaoNoGuia(guiaDe(gravado, predio)).video, undefined);
  });

  it("remover num item que já tinha Ajuste só de texto: chave nula, e o texto do Ajuste fica", () => {
    const soTexto = cadastrarComCartao(predio, tituloNovo);
    const gravado = gravar(mudarCartao(reabrirEditores(formulario, predio, soTexto.patches), removerVideo), predio);
    assert.equal(cartaoEditado(gravado)?.video, null);
    assert.equal(cartaoEditado(gravado)?.title.pt, "Título do apartamento");
  });

  it("reabrir e salvar sem mexer mantém cada estado, e o campo do removido vem vazio", () => {
    for (const mudanca of [tituloNovo<CheckinCardInput>, trocarVideo, removerVideo]) {
      const antes = cadastrarComCartao(predio, mudanca);
      const aberto = reabrirEditores(formulario, predio, antes.patches);
      assert.deepEqual(gravar(aberto, predio).patches.checkin, antes.patches.checkin);
      if (mudanca === removerVideo) {
        assert.equal(aberto.checkinOverride!.cards.find((c) => c.id === CARRO)!.video, undefined);
      }
    }
  });

  it("voltar ao vídeo do prédio num item que só diferia por ele: o cartão deixa de ser editado", () => {
    const proprio = cadastrarComCartao(predio, trocarVideo);
    const aberto = reabrirEditores(formulario, predio, proprio.patches);
    const gravado = gravar(
      mudarCartao(aberto, (c) => setCardVideo(c, { src: DO_PREDIO, label: emptyL(LEGENDA_PREENCHIDA.pt) })),
      predio,
    );
    assert.equal(gravado.patches.checkin, undefined);
  });

  it("colar o link do prédio, em outro formato e com a legenda vazia: segue o prédio", () => {
    const gravado = cadastrarComCartao(predio, (c) =>
      setCardVideo(tituloNovo(c), { src: "https://www.youtube.com/watch?v=jNQXAC9IVRw&t=3s", label: emptyL() }),
    );
    assert.ok(cartaoEditado(gravado));
    assert.ok(!("video" in cartaoEditado(gravado)!));
    assert.equal(cartaoNoGuia(guiaDe(gravado, predio)).video?.label.pt, LEGENDA_PREENCHIDA.pt);
  });

  it("a legenda do prédio com o Marcador já trocado conta como igual", () => {
    const gravado = cadastrarComCartao(predio, (c) =>
      setCardVideo(c, { src: DO_PREDIO, label: emptyL("▶ Tutorial · vaga 269") }),
    );
    assert.equal(gravado.patches.checkin, undefined);
  });

  it("vídeo de arquivo: compara pelo valor, sem a imagem de pré-visualização", () => {
    const comArquivo = predioCom({ video: { src: ARQUIVO, poster: "/media/garagem.jpg", label: LEGENDA } });
    const gravado = cadastrarComCartao(comArquivo, (c) =>
      setCardVideo(c, { src: ARQUIVO, label: emptyL(LEGENDA_PREENCHIDA.pt) }),
    );
    assert.equal(gravado.patches.checkin, undefined);
  });

  it("a foto de banner continua presa ao item editado", () => {
    const gravado = cadastrarComCartao(predio, tituloNovo);
    assert.equal(cartaoEditado(gravado)?.banner, "/media/garagem.webp");
    const trocado = predioCom({ banner: "/media/outra.webp" });
    assert.equal(cartaoNoGuia(guiaDe(gravado, trocado)).banner, "/media/garagem.webp");
  });

  it("a troca do vídeo no prédio chega a quem não trocou, e não a quem trocou nem a quem removeu", () => {
    const trocado = predioCom({ video: { src: TROCADO_NO_PREDIO, label: LEGENDA } });
    const srcDepois = (mudanca: (c: CheckinCardInput) => CheckinCardInput) =>
      cartaoNoGuia(guiaDe(cadastrarComCartao(predio, mudanca), trocado)).video?.src;
    assert.equal(srcDepois(tituloNovo), TROCADO_NO_PREDIO);
    assert.equal(srcDepois(trocarVideo), DO_APARTAMENTO);
    assert.equal(srcDepois(removerVideo), undefined);
  });
});

describe("Mídia principal fora de item herdado: remover só apaga, nunca grava nulo", () => {
  it("cartão e Equipamento acrescentados pelo apartamento", () => {
    let form = abrirEditor(abrirEditor(formulario, predio, "checkin"), predio, "home");
    const cartao = setCardVideo(tituloNovo(emptyCard()), { src: DO_APARTAMENTO, label: emptyL("▶ Meu vídeo") });
    const equipamento = setEquipmentMedia(tituloNovo(emptyAccordion()), "/media/tv.webp");
    const acrescentar = (c: CheckinCardInput, a: AccordionInput) => ({
      ...form,
      checkinOverride: { ...form.checkinOverride!, cards: [...form.checkinOverride!.cards, c] },
      overrideHome: { ...form.overrideHome!, accordions: [...form.overrideHome!.accordions, a] },
    });
    const antes = gravar(acrescentar(cartao, equipamento), predio);
    assert.equal(antes.patches.checkin?.added?.[0].video?.src, DO_APARTAMENTO);
    assert.equal(antes.patches.accordions?.added?.[0].media, "/media/tv.webp");

    form = { ...form, previousPatches: antes.patches };
    const { patches } = gravar(acrescentar(removerVideo(cartao), removerMidia(equipamento)), predio);
    assert.ok(!("video" in patches.checkin!.added![0]));
    assert.ok(!("media" in patches.accordions!.added![0]));
  });
});

describe("Editor aberto antes de o prédio ser escolhido", () => {
  const semPredio = { ...formulario, building: "" };
  const aberto = abrirEditor(abrirEditor(semPredio, predio, "checkin"), predio, "home");
  // O cartão e o Equipamento do apartamento têm o mesmo id que os do prédio escolhido depois.
  const cartao = { ...tituloNovo(emptyCard()), id: CARRO };
  const equipamento = { ...tituloNovo(emptyAccordion()), id: FOGAO, media: "/media/tv.webp" };
  const removido: ApartmentFormInput = {
    ...aberto,
    checkinOverride: { ...aberto.checkinOverride!, cards: [removerVideo(trocarVideo(cartao))] },
    overrideHome: { ...aberto.overrideHome!, accordions: [removerMidia(equipamento)] },
  };

  it("com o prédio escolhido depois, a remoção é gravada como nula, e o guia sai sem a mídia dele", () => {
    const gravado = gravar({ ...removido, building: formulario.building }, predio);
    assert.equal(cartaoEditado(gravado)?.video, null);
    assert.equal(fogaoEditado(gravado)?.media, null);
    const guia = guiaDe(gravado, predio);
    assert.ok(!("video" in cartaoNoGuia(guia)));
    assert.ok(!("media" in fogaoNoGuia(guia)));
  });

  it("sem prédio nenhum, a remoção só apaga a mídia", () => {
    const { content } = buildApartmentRecord(removido, "Anfitriã", undefined, null);
    assert.ok(!("video" in content.checkin.cards[0]));
    assert.ok(!("media" in content.home.accordions[0]));
  });
});

describe("Prédio trocado com os editores abertos", () => {
  const OUTRO = "Outro prédio";
  const outro = predioCom({ video: { src: ARQUIVO, label: LEGENDA } }, { media: "/media/fogao-novo.webp" });
  const predios = [
    { ...predio, name: formulario.building },
    { ...outro, name: OUTRO },
  ];
  const aberto = abrirEditor(abrirEditor(formulario, predio, "checkin"), predio, "home");
  const trocarPredio = (form: ApartmentFormInput, building: string) =>
    followBuildingMedia({ ...form, building }, predios);
  const cartao = (form: ApartmentFormInput) => form.checkinOverride!.cards.find((c) => c.id === CARRO)!;
  const equipamento = (form: ApartmentFormInput) => form.overrideHome!.accordions.find((a) => a.id === FOGAO)!;

  it("a mídia que segue o prédio passa a ser a do novo no campo, igual à do guia", () => {
    const form = trocarPredio(aberto, OUTRO);
    const guia = guiaDe(gravar(form, outro), outro);
    assert.equal(cartao(form).video?.src, ARQUIVO);
    assert.equal(cartao(form).video?.label.pt, LEGENDA_PREENCHIDA.pt);
    assert.equal(cartaoNoGuia(guia).video?.src, ARQUIVO);
    assert.equal(equipamento(form).media, "/media/fogao-novo.webp");
    assert.equal(fogaoNoGuia(guia).media, "/media/fogao-novo.webp");
  });

  it("a mídia própria e a removida ficam como estavam", () => {
    const proprio = trocarPredio(mudarFogao(mudarCartao(aberto, trocarVideo), (a) => setEquipmentMedia(a, "/media/meu.webp")), OUTRO);
    assert.equal(cartao(proprio).video?.src, DO_APARTAMENTO);
    assert.equal(equipamento(proprio).media, "/media/meu.webp");
    const removido = trocarPredio(mudarFogao(mudarCartao(aberto, removerVideo), removerMidia), OUTRO);
    assert.equal(cartao(removido).video, undefined);
    assert.equal(equipamento(removido).media, "");
  });

  it("digitar um nome que ainda não existe não perde a mídia, e voltar ao prédio a mantém", () => {
    const digitando = trocarPredio(aberto, "Outro pré");
    assert.equal(cartao(digitando).video?.src, DO_PREDIO);
    assert.deepEqual(trocarPredio(digitando, formulario.building), aberto);
  });
});

describe("Mídia do Equipamento herdado", () => {
  it("editar só o título: o item fica sem a chave, e o guia mostra a mídia do prédio, trocada ou não", () => {
    const gravado = cadastrarComFogao(predio, tituloNovo);
    assert.ok(!("media" in fogaoEditado(gravado)!));
    assert.equal(fogaoNoGuia(guiaDe(gravado, predio)).media, "/media/fogao.webp");
    const trocado = predioCom({}, { media: "/media/fogao-novo.webp" });
    assert.equal(fogaoNoGuia(guiaDe(gravado, trocado)).media, "/media/fogao-novo.webp");
  });

  it("\"Remover foto/vídeo\": mídia nula, e ela some do guia", () => {
    const gravado = cadastrarComFogao(predio, removerMidia);
    assert.equal(fogaoEditado(gravado)?.media, null);
    assert.ok(!("media" in fogaoNoGuia(guiaDe(gravado, predio))));
  });

  it("mídia igual à do prédio fica ausente; diferente fica própria", () => {
    const igual = cadastrarComFogao(predio, (a) => setEquipmentMedia(tituloNovo(a), "/media/fogao.webp"));
    assert.ok(!("media" in fogaoEditado(igual)!));
    const diferente = cadastrarComFogao(predio, (a) => setEquipmentMedia(a, DO_APARTAMENTO));
    assert.equal(fogaoEditado(diferente)?.media, DO_APARTAMENTO);
    assert.equal(fogaoNoGuia(guiaDe(diferente, predio)).media, DO_APARTAMENTO);
  });

  it("a foto com itens numerados continua presa ao item editado", () => {
    const gravado = cadastrarComFogao(predio, tituloNovo);
    const trocado = predioCom({}, { diagram: { img: "/media/outra.webp", alt: "Outra", legend: [] } });
    assert.equal(fogaoNoGuia(guiaDe(gravado, trocado)).diagram?.img, "/media/bocas.webp");
  });

  it("escolher na biblioteca: a mídia do escolhido é própria; sem mídia, o item segue o prédio", () => {
    const escolhido: Accordion = { icon: "🔥", title: l("Cooktop", "Cooktop", "Cooktop"), steps: [] };
    const comMidia = cadastrarComFogao(predio, (a) => pickEquipment(a, { ...escolhido, media: "/media/cooktop.webp" }, predio.home.accordions));
    assert.equal(fogaoEditado(comMidia)?.media, "/media/cooktop.webp");
    const semMidia = cadastrarComFogao(predio, (a) => pickEquipment(removerMidia(a), escolhido, predio.home.accordions));
    assert.equal(fogaoEditado(semMidia)?.title.pt, "Cooktop");
    assert.ok(!("media" in fogaoEditado(semMidia)!));
  });

  it("escolhido sem mídia: o campo mostra a do prédio, que o guia mostra, e dá para removê-la", () => {
    const escolhido: Accordion = { icon: "🔥", title: l("Cooktop", "Cooktop", "Cooktop"), steps: [] };
    const escolher = (a: AccordionInput) => pickEquipment(a, escolhido, predio.home.accordions);
    for (const antes of [(a: AccordionInput) => a, removerMidia, (a: AccordionInput) => setEquipmentMedia(a, DO_APARTAMENTO)]) {
      const form = mudarFogao(mudarFogao(abrirEditor(formulario, predio, "home"), antes), escolher);
      const noCampo = form.overrideHome!.accordions.find((a) => a.id === FOGAO)!.media;
      assert.equal(noCampo, "/media/fogao.webp");
      assert.equal(fogaoNoGuia(guiaDe(gravar(form, predio), predio)).media, noCampo);
      assert.equal(fogaoEditado(gravar(mudarFogao(form, removerMidia), predio))?.media, null);
    }
  });

  it("escolhido sem mídia num Equipamento acrescentado: o campo fica vazio", () => {
    const escolhido: Accordion = { icon: "📺", title: l("TV", "TV", "TV"), steps: [] };
    assert.equal(pickEquipment(emptyAccordion(), escolhido, predio.home.accordions).media, "");
  });
});

describe("As outras listas não recebem nada do prédio na junção", () => {
  it("um item editado sem foto continua sem a do prédio", () => {
    const item = { id: "x", title: l("Do prédio", "Building's", "Del edificio"), text: l("a", "b", "c") };
    const lugar = { ...item, title: "Do prédio", meta: "", img: "/media/predio.webp" };
    const modelo: BuildingTemplate = {
      ...predio,
      rules: { ...predio.rules, items: [{ ...item, icon: "📌", hot: true }] },
      home: { ...predio.home, slides: [{ ...item, img: "/media/predio.webp" }] },
      amenities: { ...predio.amenities, items: [{ ...item, img: "/media/predio.webp", hours: item.text }] },
      tourism: { ...predio.tourism, items: [lugar] },
      dining: { ...predio.dining, items: [lugar] },
    };
    const editado = { id: "x", title: emptyL("Meu"), text: emptyL("meu") };
    const lugarEditado = { ...editado, title: "Meu", meta: "" };
    const patches: ItemPatches = {
      rules: { edited: { x: { ...editado, icon: "📌" } } },
      slides: { edited: { x: { ...editado, img: "" } } },
      amenities: { edited: { x: { ...editado, img: "" } } },
      tourism: { edited: { x: lugarEditado } },
      dining: { edited: { x: lugarEditado } },
    };
    const { content } = gravar(formulario, modelo);
    const guia = guiaDe({ content, patches }, modelo);
    assert.deepEqual(guia.rules.items[0], patches.rules!.edited!.x);
    assert.deepEqual(guia.home.slides, [patches.slides!.edited!.x]);
    assert.deepEqual(guia.amenities.items, [patches.amenities!.edited!.x]);
    assert.deepEqual(guia.tourism.items, [lugarEditado]);
    assert.deepEqual(guia.dining.items, [lugarEditado]);
  });
});

describe("Conversão do modo antigo: mídia principal", () => {
  const vars = { TORRE: "Torre A", ANDAR: "22º andar", UNIDADE: "2202", VAGA: "269", CHECKOUT_HORA: "11h" };

  /** Converte a cópia gravada por um apartamento do modo antigo, com o cartão e o Fogão mudados. */
  function converter(
    cartao: (c: CheckinCard) => CheckinCard,
    equipamento: (a: Accordion) => Accordion = (a) => a,
  ) {
    const copia = legacyCheckinCopy(predio, vars);
    const content: Apartment = {
      ...starterContent("Apartamento", "2202", "Residencial DF Plaza"),
      vars,
      checkin: { ...copia, cards: copia.cards.map((c) => (c.id === CARRO ? cartao(c) : c)) },
      home: { ...predio.home, accordions: predio.home.accordions.map(equipamento) },
    };
    const { patches } = legacyToPatches(content, predio, { home: true }, true);
    return { content, patches };
  }
  const titulo = l("Meu título", "My title", "Mi título");

  it("cópia com a mesma mídia do prédio passa a segui-lo", () => {
    const g = converter((c) => ({ ...c, title: titulo }), (a) => ({ ...a, title: titulo }));
    assert.ok(!("video" in cartaoEditado(g)!));
    assert.ok(!("media" in fogaoEditado(g)!));
    const trocado = predioCom({ video: { src: TROCADO_NO_PREDIO, label: LEGENDA } });
    assert.equal(cartaoNoGuia(guiaDe(g, trocado)).video?.src, TROCADO_NO_PREDIO);
  });

  it("cópia sem mídia, com o prédio tendo: vira nula, e o hóspede continua sem ver", () => {
    const g = converter(
      ({ video: _, ...c }) => (void _, c),
      ({ media: _, ...a }) => (void _, a),
    );
    assert.equal(cartaoEditado(g)?.video, null);
    assert.equal(fogaoEditado(g)?.media, null);
    assert.equal(cartaoNoGuia(guiaDe(g, predio)).video, undefined);
  });

  it("cópia com outra mídia: fica própria", () => {
    const proprio = { src: DO_APARTAMENTO, label: titulo };
    const g = converter((c) => ({ ...c, video: proprio }), (a) => ({ ...a, media: "/media/meu.webp" }));
    assert.deepEqual(cartaoEditado(g)?.video, proprio);
    assert.equal(fogaoEditado(g)?.media, "/media/meu.webp");
  });

  it("cópia cuja legenda em inglês guarda o texto em português segue o prédio por inteiro", () => {
    const g = converter((c) => ({ ...c, video: { ...c.video!, label: { ...c.video!.label, en: c.video!.label.pt } } }));
    assert.equal(g.patches.checkin, undefined);
    assert.equal(g.patches.accordions, undefined);
  });
});

describe("Biblioteca de equipamentos: a mídia que o item mostra de fato", () => {
  const naBiblioteca = (mudanca: (a: AccordionInput) => AccordionInput) => {
    const { content, patches } = cadastrarComFogao(predio, mudanca);
    const fonte = apartmentSource(
      { label: "Ap 2202", updatedAt: new Date("2026-12-14"), content, overrides: { patches } },
      predio,
    );
    return collectEquipment([fonte])[0].accordion;
  };

  it("Equipamento editado que segue o prédio traz a mídia do prédio", () => {
    assert.equal(naBiblioteca(tituloNovo).media, "/media/fogao.webp");
  });

  it("Equipamento com mídia nula vem sem mídia e sem a chave", () => {
    const removido = naBiblioteca((a) => removerMidia(tituloNovo(a)));
    assert.equal(removido.title.pt, "Título do apartamento");
    assert.ok(!("media" in removido));
  });

  it("a cópia antiga de A Casa, que o guia não mostra, não vence o item editado", () => {
    const { content, patches } = cadastrarComFogao(predio, removerMidia);
    const comCopia = { ...content, home: { ...predio.home, accordions: [{ ...fogao, media: "/media/antiga.webp" }] } };
    const fonte = apartmentSource(
      { label: "Ap 2202", updatedAt: new Date("2026-12-14"), content: comCopia, overrides: { patches } },
      predio,
    );
    assert.ok(!("media" in collectEquipment([fonte])[0].accordion));
  });

  it("sem prédio, ou no Modo antigo, vale A Casa gravada no apartamento", () => {
    const { content } = gravar(formulario, predio);
    const apartamento = { label: "Ap 2202", updatedAt: new Date("2026-12-14"), content: { ...content, home: predio.home } };
    const daCasa = [apartmentSource({ ...apartamento, overrides: { patches: {} } }, null)];
    daCasa.push(apartmentSource({ ...apartamento, overrides: { home: true } }, predio));
    for (const fonte of daCasa) assert.deepEqual(fonte.accordions, predio.home.accordions);
  });

  it("prédio com A Casa em branco no banco: o Equipamento editado vem sem mídia", () => {
    const { content, patches } = cadastrarComFogao(predio, tituloNovo);
    const apartamento = { label: "Ap 2202", updatedAt: new Date("2026-12-14"), content, overrides: { patches } };
    assert.ok(!("media" in apartmentSource(apartamento, { home: null }).accordions[0]));
  });
});
