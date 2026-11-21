import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { putMock } = vi.hoisted(() => ({ putMock: vi.fn() }));
vi.mock("@vercel/blob", () => ({ put: putMock }));

const { caminhoDaCopiaDaImagem, copiaJaExiste, rehostTemporaryImage } = await import("../blingImageHost");

const TEMPORARIA = "https://orgbling.s3.amazonaws.com/abc/foto.jpg?X-Amz-Signature=1&X-Amz-Expires=3600";
const OUTRA_ASSINATURA = "https://orgbling.s3.amazonaws.com/abc/foto.jpg?X-Amz-Signature=2&X-Amz-Expires=3600";

beforeEach(() => {
  putMock.mockReset();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } }))
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("cópia das imagens temporárias do Bling", () => {
  it("o caminho da cópia não muda quando só a assinatura muda", () => {
    expect(caminhoDaCopiaDaImagem(TEMPORARIA)).toBe(caminhoDaCopiaDaImagem(OUTRA_ASSINATURA));
    expect(caminhoDaCopiaDaImagem(TEMPORARIA)).toMatch(/^bling-produtos\/[0-9a-f]{32}$/);
    expect(caminhoDaCopiaDaImagem("não é url")).toBeNull();
  });

  it("reconhece a cópia já feita só no armazenamento do Skubo", () => {
    const caminho = caminhoDaCopiaDaImagem(TEMPORARIA)!;
    expect(copiaJaExiste(caminho, `https://loja.public.blob.vercel-storage.com/${caminho}.png`)).toBe(true);
    expect(copiaJaExiste(caminho, `https://exemplo.com/${caminho}.png`)).toBe(false);
    expect(copiaJaExiste(caminho, null)).toBe(false);
  });

  it("sem armazenamento configurado não baixa nem envia nada", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("BLOB_STORE_ID", "");
    expect(await rehostTemporaryImage(TEMPORARIA)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    expect(putMock).not.toHaveBeenCalled();
  });

  it("reaproveita a cópia existente e só envia quando falta", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "token");
    const caminho = caminhoDaCopiaDaImagem(TEMPORARIA)!;
    const existente = `https://loja.public.blob.vercel-storage.com/${caminho}.png`;
    expect(await rehostTemporaryImage(OUTRA_ASSINATURA, existente)).toBe(existente);
    expect(putMock).not.toHaveBeenCalled();

    putMock.mockResolvedValue({ url: existente });
    expect(await rehostTemporaryImage(TEMPORARIA, null)).toBe(existente);
    expect(putMock).toHaveBeenCalledWith(`${caminho}.png`, expect.any(Blob), {
      access: "public",
      contentType: "image/png",
      addRandomSuffix: false,
      allowOverwrite: true,
    });
  });
});
