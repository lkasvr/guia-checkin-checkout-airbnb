import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mediaKind, readMedia } from "@/lib/mediaKind";

const BLOB = "https://k3x9qz7w.public.blob.vercel-storage.com";

describe("Classificação de um valor de mídia", () => {
  it("link do YouTube é vídeo do YouTube", () => {
    for (const value of ["https://youtu.be/dQw4w9WgXcQ", "https://www.youtube.com/shorts/dQw4w9WgXcQ", "youtube.com/watch?v=dQw4w9WgXcQ"]) {
      assert.equal(mediaKind(value), "youtube", value);
    }
  });

  it("caminho terminado em .mp4, .webm ou .mov é vídeo de arquivo, no Blob ou no próprio site", () => {
    for (const value of [
      `${BLOB}/Video%20Project%201%20%28comprimido%29-AbC.mp4`,
      "/media/como-estacionar.mp4",
      `${BLOB}/tour.MOV?v=2`,
      `${BLOB}/fogao.webm#t=1`,
    ]) {
      assert.equal(mediaKind(value), "videoFile", value);
    }
  });

  it("qualquer outro valor não vazio é foto, inclusive o domínio que parece extensão", () => {
    for (const value of ["https://exemplo.mov", `${BLOB}/sala-AbC.jpg`, "/media/hero.webp", "texto solto", "https://youtube.com/@canal"]) {
      assert.equal(mediaKind(value), "photo", value);
    }
  });

  it("vazio, nulo e ausente não são mídia", () => {
    for (const value of ["", "  ", null, undefined]) assert.equal(mediaKind(value), undefined);
  });

  it("a leitura traz o link canônico do vídeo, ou por que a foto não é um link de vídeo", () => {
    assert.deepEqual(readMedia(" youtube.com/watch?v=dQw4w9WgXcQ "), {
      kind: "youtube",
      link: { ok: true, id: "dQw4w9WgXcQ", url: "https://youtu.be/dQw4w9WgXcQ" },
    });
    const photo = readMedia("texto solto");
    assert.ok(photo?.kind === "photo" && photo.notVideo.startsWith("Esse link não é de um vídeo do YouTube."));
  });
});
