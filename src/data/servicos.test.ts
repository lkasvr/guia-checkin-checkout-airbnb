import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Apartment, NavItem, Place } from "@/data/types";
import { buildApartmentRecord, guideContentFromStored } from "@/data/buildApartmentContent";
import { BLANK_HOME, BLANK_RULES, toBuildingTemplate, type BuildingTemplate } from "@/data/buildingModel";
import { emptyL, emptyService, placeFromContent, placeToContent } from "@/data/sectionContent";
import { starterContent } from "@/data/starter";
import { abrirEditor, formularioNoPredio } from "@/data/testFixtures";
import {
  groupServices,
  navWithServices,
  nearestService,
  sectionNumbers,
  sortByDistance,
  telHref,
} from "@/data/servicos";

const lugar = (title: string, extra: Partial<Place> = {}): Place => ({
  id: title,
  title,
  text: { pt: "", en: "" },
  meta: "",
  ...extra,
});

const vazio = emptyL();
const servicosDoPredio: Place[] = [
  lugar("UPA 24h", { cat: "saude", min: 8, mode: "car", h24: true, maps: "UPA Riacho Fundo" }),
  lugar("Padaria Nacional", { cat: "cafe", min: 15, hours: { pt: "6h às 20h", en: "6am to 8pm" } }),
  lugar("Padaria da Esquina", { cat: "cafe", min: 3 }),
  lugar("Ultrabox", { cat: "mercado", min: 4, h24: true }),
];

function predio(services: Place[]): BuildingTemplate {
  return {
    rules: BLANK_RULES,
    home: BLANK_HOME,
    amenities: { sub: vazio, items: [] },
    tourism: { sub: vazio, items: [] },
    dining: { sub: vazio, items: [] },
    services: { sub: vazio, items: services },
    checkinTemplate: { sub: vazio, cards: [] },
    checkoutTemplate: { sub: vazio, steps: [] },
    location: null,
  };
}

const guia = (stored: Apartment, b: BuildingTemplate | null, overrides = {}) =>
  guideContentFromStored(stored, b, overrides);

describe("Serviços por perto: ordem e agrupamento", () => {
  it("ordena do mais perto ao mais longe; minutos de carro pesam mais que a pé", () => {
    const ordem = sortByDistance([
      lugar("carro 3", { min: 3, mode: "car" }),
      lugar("a pé 10", { min: 10 }),
      lugar("sem minutos"),
      lugar("a pé 2", { min: 2 }),
    ]).map((p) => p.title);
    assert.deepEqual(ordem, ["a pé 2", "a pé 10", "carro 3", "sem minutos"]);
  });

  it("agrupa pela ordem fixa das categorias, cada uma do mais perto ao mais longe", () => {
    const grupos = groupServices(servicosDoPredio);
    assert.deepEqual(
      grupos.map((g) => g.category.id),
      ["cafe", "mercado", "saude"],
    );
    assert.deepEqual(
      grupos[0].items.map((p) => p.title),
      ["Padaria da Esquina", "Padaria Nacional"],
    );
  });

  it("lugar sem categoria (ou com categoria que não existe) vai para Outros, no fim", () => {
    const grupos = groupServices([lugar("A", { cat: "xyz" }), lugar("B"), lugar("C", { cat: "cafe" })]);
    assert.deepEqual(
      grupos.map((g) => g.category.id),
      ["cafe", "outros"],
    );
    assert.equal(grupos[1].items.length, 2);
  });

  it("ignora lugar sem nome", () => {
    assert.deepEqual(groupServices([lugar("  ", { cat: "cafe" })]), []);
  });

  it("acha o mais perto de uma categoria", () => {
    assert.equal(nearestService(servicosDoPredio, "cafe")?.title, "Padaria da Esquina");
    assert.equal(nearestService(servicosDoPredio, "beleza"), undefined);
  });
});

describe("Serviços por perto: telefone", () => {
  it("números com DDD ganham +55; curtos e internacionais ficam como estão", () => {
    assert.equal(telHref("(61) 3333-4444"), "tel:+556133334444");
    assert.equal(telHref("61 99228-9293"), "tel:+5561992289293");
    assert.equal(telHref("192"), "tel:192");
    assert.equal(telHref("+351 21 000 0000"), "tel:+351210000000");
    assert.equal(telHref("  "), undefined);
    assert.equal(telHref(undefined), undefined);
  });
});

describe("Serviços por perto: menu e numeração", () => {
  const nav: NavItem[] = [
    { href: "#checkin", label: { pt: "Check-in", en: "Check-in" } },
    { href: "#casa", label: { pt: "A Casa", en: "The Home" } },
    { href: "#lazer", label: { pt: "Lazer", en: "Amenities" } },
    { href: "#turismo", label: { pt: "Brasília", en: "Brasília" } },
  ];

  it("com serviços, o atalho entra antes de Lazer", () => {
    const novo = navWithServices(nav, { services: { sub: vazio, items: servicosDoPredio } });
    assert.deepEqual(
      novo.map((n) => n.href),
      ["#checkin", "#casa", "#servicos", "#lazer", "#turismo"],
    );
  });

  it("sem Lazer, Brasília nem Onde Comer no menu, entra depois de A Casa", () => {
    const curto = nav.filter((n) => n.href !== "#lazer" && n.href !== "#turismo");
    const novo = navWithServices(curto, { services: { sub: vazio, items: servicosDoPredio } });
    assert.deepEqual(
      novo.map((n) => n.href),
      ["#checkin", "#casa", "#servicos"],
    );
  });

  it("sem serviços o menu fica como estava, e o atalho não duplica", () => {
    assert.equal(navWithServices(nav, { services: { sub: vazio, items: [] } }), nav);
    assert.equal(navWithServices(nav, {}), nav);
    const uma = navWithServices(nav, { services: { sub: vazio, items: servicosDoPredio } });
    assert.equal(navWithServices(uma, { services: { sub: vazio, items: servicosDoPredio } }), uma);
  });

  it("os números das seções seguintes sobem um só quando há serviços", () => {
    assert.deepEqual(sectionNumbers({}), { services: "6", amenities: "6", tourism: "7", dining: "8" });
    assert.deepEqual(sectionNumbers({ services: { sub: vazio, items: servicosDoPredio } }), {
      services: "6",
      amenities: "7",
      tourism: "8",
      dining: "9",
    });
  });
});

describe("Serviços por perto: prédio, apartamento e formulário", () => {
  it("o prédio lê os serviços de location.services; sem eles, a lista é vazia", () => {
    const row = {
      rules: null,
      home: null,
      amenities: { sub: vazio, items: [] },
      tourism: { sub: vazio, items: [] },
      dining: { sub: vazio, items: [] },
      checkinTemplate: { sub: vazio, cards: [] },
      checkoutTemplate: { sub: vazio, steps: [] },
    };
    assert.equal(toBuildingTemplate({ ...row, location: null }).services.items.length, 0);
    const com = toBuildingTemplate({
      ...row,
      location: { address: "x", mapsUrl: "", services: { sub: vazio, items: servicosDoPredio } },
    });
    assert.equal(com.services.items.length, 4);
  });

  it("o guia do apartamento mostra os serviços do prédio ao vivo", () => {
    const stored = starterContent("Apartamento", "201", "Prédio");
    const g = guia(stored, predio(servicosDoPredio), { patches: {} });
    assert.equal(g.services?.items.length, 4);
  });

  it("apartamento sem prédio usa os próprios serviços; antigo, sem a chave, fica sem seção", () => {
    const stored = starterContent("Apartamento", "201", "");
    assert.equal(guia(stored, null).services, undefined);
    const proprio = { ...stored, services: { sub: vazio, items: servicosDoPredio } };
    assert.equal(guia(proprio, null).services?.items.length, 4);
  });

  it("apartamento antigo no modo sem ajustes herda os serviços do prédio", () => {
    const stored = starterContent("Apartamento", "201", "Prédio");
    assert.equal(guia(stored, predio(servicosDoPredio), {}).services?.items.length, 4);
  });

  it("ajuste do apartamento: troca um lugar e acrescenta outro, sem mexer no prédio", () => {
    const b = predio(servicosDoPredio);
    const form = abrirEditor(formularioNoPredio({}), b, "services");
    assert.ok(form.overrideServices);
    const itens = form.overrideServices.items.map((p) =>
      p.title === "Ultrabox" ? { ...p, min: "6" } : p,
    );
    itens.push({ ...emptyService("beleza"), title: "Fast Escova", min: "12" });
    const salvo = buildApartmentRecord(
      { ...form, overrideServices: { ...form.overrideServices, items: itens } },
      "Anfitriã",
      undefined,
      b,
    );
    const g = guia(salvo.content, b, salvo.overrides);
    assert.equal(g.services?.items.find((p) => p.title === "Ultrabox")?.min, 6);
    assert.ok(g.services?.items.some((p) => p.title === "Fast Escova" && p.cat === "beleza"));
    assert.equal(b.services.items.find((p) => p.title === "Ultrabox")?.min, 4);
  });

  it("abrir o editor e salvar sem mexer em nada não gera ajuste nenhum", () => {
    const b = predio(servicosDoPredio);
    const form = abrirEditor(formularioNoPredio({}), b, "services");
    const salvo = buildApartmentRecord(form, "Anfitriã", undefined, b);
    assert.equal(salvo.overrides.patches?.services, undefined);
  });

  it("os campos novos do lugar fazem a viagem de ida e volta do formulário", () => {
    const original = lugar("Padaria Nacional", {
      cat: "cafe",
      min: 15,
      mode: "car",
      h24: true,
      hours: { pt: "6h às 20h", en: "6am to 8pm" },
      tel: "(61) 3333-4444",
      maps: "Padaria Nacional, Riacho Fundo",
    });
    const volta = placeToContent(placeFromContent(original, "x"));
    assert.deepEqual(volta, { ...original, id: "x" });
  });

  it("minutos digitados viram número; texto sem número é descartado", () => {
    const base = { ...emptyService(), title: "A" };
    assert.equal(placeToContent({ ...base, min: "8 min" })?.min, 8);
    assert.equal(placeToContent({ ...base, min: "abc" })?.min, undefined);
    assert.equal(placeToContent({ ...base, min: "0" })?.min, undefined);
  });
});
