import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isYoutubeAddress, oembedUrl, readOembed, readYoutubeLink, type VideoLink } from "@/lib/youtube";

const ID = "dQw4w9WgXcQ";
const NAO_E_VIDEO =
  "Esse link não é de um vídeo do YouTube. Cole o link de um vídeo (link de playlist ou de canal não serve).";

/** Cada formato aceito, sem esquema e sem parâmetros, e o link em que ele vira. */
const DEITADO = `https://youtu.be/${ID}`;
const EM_PE = `https://www.youtube.com/shorts/${ID}`;
const FORMATOS: [string, string][] = [
  ...["youtube.com", "www.youtube.com", "m.youtube.com"].flatMap((host): [string, string][] => [
    [`${host}/watch?v=${ID}`, DEITADO],
    [`${host}/shorts/${ID}`, EM_PE],
    [`${host}/embed/${ID}`, DEITADO],
    [`${host}/live/${ID}`, DEITADO],
  ]),
  [`youtu.be/${ID}`, DEITADO],
  [`youtube-nocookie.com/embed/${ID}`, DEITADO],
  // O código de incorporação com privacidade sai do YouTube com `www.`.
  [`www.youtube-nocookie.com/embed/${ID}`, DEITADO],
];

describe("Link do YouTube: ID e forma canônica", () => {
  for (const [formato, canonico] of FORMATOS) {
    it(`lê ${formato}, com e sem esquema e parâmetros`, () => {
      const junta = formato.includes("?") ? "&" : "?";
      for (const esquema of ["https://", "http://", ""]) {
        for (const extra of ["", "si=AbC_123-x", "t=42s", "feature=shared"]) {
          const link = `${esquema}${formato}${extra && junta + extra}`;
          assert.deepEqual(readYoutubeLink(link), { ok: true, id: ID, url: canonico }, link);
        }
      }
    });
  }

  it("aceita espaços nas pontas e o esquema em maiúsculas", () => {
    for (const link of [`  https://youtu.be/${ID}\n`, `HTTPS://YouTu.be/${ID}`]) {
      assert.deepEqual(readYoutubeLink(link), { ok: true, id: ID, url: DEITADO }, link);
    }
  });

  it("lê o ID do watch em qualquer posição dos parâmetros, mesmo com playlist junto", () => {
    for (const link of [
      `https://www.youtube.com/watch?v=${ID}&list=PL0123456789ABCDEF&index=2`,
      `https://www.youtube.com/watch?app=desktop&v=${ID}`,
    ]) {
      assert.deepEqual(readYoutubeLink(link), { ok: true, id: ID, url: DEITADO }, link);
    }
  });

  it("lê um ID com - e _", () => {
    assert.deepEqual(readYoutubeLink("https://youtu.be/-a_B-c_D-e1"), {
      ok: true,
      id: "-a_B-c_D-e1",
      url: "https://youtu.be/-a_B-c_D-e1",
    });
  });
});

describe("Link do YouTube: recusa", () => {
  const recusados: Record<string, string[]> = {
    playlist: [
      "https://www.youtube.com/playlist?list=PL0123456789ABCDEF",
      // "videoseries" tem 11 caracteres: é o código de incorporação de uma playlist.
      "https://www.youtube.com/embed/videoseries?list=PL0123456789ABCDEF",
    ],
    canal: [
      "https://www.youtube.com/@nomedocanal",
      "https://www.youtube.com/channel/UC0123456789ABCDEFGHIJKL",
      // "live_stream" também tem 11: é a transmissão ao vivo de um canal.
      "https://www.youtube.com/embed/live_stream?channel=UC0123456789ABCDEFGHIJKL",
    ],
    "outro site": [
      `https://vimeo.com/${ID}`,
      `https://exemplo.com/watch?v=${ID}`,
      `https://youtube.com.exemplo.com/watch?v=${ID}`,
      `https://exemplo.com/?u=https://youtu.be/${ID}`,
      `ftp://youtu.be/${ID}`,
    ],
    "ID com 10 ou 12 caracteres": [
      "https://youtu.be/dQw4w9WgXc",
      "https://youtu.be/dQw4w9WgXcQQ",
      "https://www.youtube.com/watch?v=dQw4w9WgXc",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQQ",
      "https://www.youtube.com/shorts/dQw4w9WgXcQQ",
    ],
    "texto solto": [
      "",
      "tutorial de estacionar",
      ID,
      `veja https://youtu.be/${ID}`,
      `https://www.youtube.com/watch?v=${ID}&t=5 olha isso`,
      "https://www.youtube.com/",
      "https://www.youtube.com/watch",
      "https://",
    ],
  };
  for (const [caso, links] of Object.entries(recusados)) {
    it(`recusa ${caso}, com a mensagem`, () => {
      for (const link of links) {
        assert.deepEqual(readYoutubeLink(link), { ok: false, message: NAO_E_VIDEO }, link);
      }
    });
  }
});

describe("Endereço do YouTube", () => {
  it("reconhece o endereço do YouTube, seja ou não de um vídeo", () => {
    for (const link of [
      ...FORMATOS.map(([formato]) => formato),
      "https://www.youtube.com/playlist?list=PL0123456789ABCDEF",
      "https://www.youtube.com/@nomedocanal",
      "https://youtu.be/dQw4w9WgXc",
      `https://music.youtube.com/watch?v=${ID}`,
    ]) {
      assert.equal(isYoutubeAddress(link), true, link);
    }
  });

  it("não reconhece outro site, caminho do próprio site nem texto", () => {
    for (const text of [
      "",
      "/media/como-estacionar.mp4",
      "https://exemplo.com/youtube.com/foto.jpg",
      "https://youtube.com.exemplo.com/watch",
      "https://meuyoutube.com/",
      `veja https://youtu.be/${ID}`,
    ]) {
      assert.equal(isYoutubeAddress(text), false, text);
    }
  });
});

describe("Consulta ao oEmbed", () => {
  it("pergunta sempre na forma /shorts/, com o link de dentro codificado", () => {
    assert.equal(
      oembedUrl(ID),
      "https://www.youtube.com/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fshorts%2FdQw4w9WgXcQ&format=json",
    );
  });
});

describe("Leitura da resposta do oEmbed", () => {
  /** O link colado, já lido, como o painel e os scripts o entregam à leitura da resposta. */
  const colado = (text: string): VideoLink => {
    const link = readYoutubeLink(text);
    assert.ok(link.ok, text);
    return link;
  };
  const WATCH = colado(`https://www.youtube.com/watch?v=${ID}&t=5`);
  const SHORTS = colado(`https://youtube.com/shorts/${ID}?si=abc`);

  it("113×200 é Short: o link fica na forma /shorts/, seja qual for a forma colada", () => {
    for (const link of [WATCH, SHORTS]) {
      assert.deepEqual(readOembed(link, { status: 200, width: 113, height: 200 }), {
        ok: true,
        checked: true,
        id: ID,
        url: EM_PE,
      });
    }
  });

  it("outra medida é deitado: o link fica na forma youtu.be, seja qual for a forma colada", () => {
    for (const link of [WATCH, SHORTS]) {
      for (const [width, height] of [[200, 113], [200, 200]]) {
        assert.deepEqual(readOembed(link, { status: 200, width, height }), {
          ok: true,
          checked: true,
          id: ID,
          url: DEITADO,
        });
      }
    }
  });

  it("400, 401, 403 e 404 recusam o link, cada um com a sua mensagem", () => {
    const mensagens: [number, string][] = [
      [400, "O YouTube não reconhece esse vídeo. Confira se o link foi copiado inteiro."],
      [
        401,
        "O dono desse vídeo não permite exibi-lo fora do YouTube. Use outro vídeo ou peça a ele que libere a incorporação.",
      ],
      [
        403,
        "Esse vídeo é privado e não toca no guia. No YouTube, mude a visibilidade para Não listado e cole o link de novo.",
      ],
      [404, "Esse vídeo não existe no YouTube ou foi apagado. Confira o link."],
    ];
    for (const [status, message] of mensagens) {
      assert.deepEqual(readOembed(WATCH, { status }), { ok: false, message });
    }
  });

  it("sem resposta que sirva, aceita pela forma colada e avisa que a orientação não foi conferida", () => {
    const warning =
      "Não foi possível consultar o YouTube agora: a orientação do vídeo (deitado ou em pé) não foi conferida. Confira o vídeo no guia depois de salvar.";
    for (const result of ["network-failure", { status: 429 }, { status: 500 }, { status: 200 }] as const) {
      assert.deepEqual(readOembed(SHORTS, result), { ok: true, checked: false, id: ID, url: EM_PE, warning });
      assert.deepEqual(readOembed(WATCH, result), { ok: true, checked: false, id: ID, url: DEITADO, warning });
    }
  });
});
