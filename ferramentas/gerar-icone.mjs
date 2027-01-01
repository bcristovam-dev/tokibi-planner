/**
 * Gera o ícone do Planner em todos os formatos a partir dos SVGs de `docs/design/icone`.
 *
 * node ferramentas/gerar-icone.mjs
 *
 * O desenho cheio vale de 48 px para cima; abaixo disso entra o `icone-pequeno`, com menos detalhes. Os vetores do Android ficam
 * em `apps/android/app/src/main/res/drawable` e são editados à mão.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rodarPagina } from "./navegador.mjs";

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), DESENHOS = path.join(RAIZ, "docs/design/icone"), WINDOWS = path.join(RAIZ, "apps/windows/src-tauri/icons");
const ler = (nome) => readFileSync(path.join(DESENHOS, `${nome}.svg`), "utf8"), cheio = ler("icone"), pequeno = ler("icone-pequeno");
/** Tamanhos do `.ico`, em px. */
const TAMANHOS = [16, 20, 24, 32, 48, 64, 128, 256];
/** Cada imagem: nome, desenho, lado e formato. */
const PEDIDOS = [...TAMANHOS.map((lado) => [String(lado), lado < 48 ? pequeno : cheio, lado, "image/png"]), ["icone-png", cheio, 512, "image/png"], ["icone-webp", cheio, 256, "image/webp"]];

const imagens = new Map();
await rodarPagina(`
const enviar = (caminho, body) => fetch(caminho, { method: "POST", body });
try {
  for (const [nome, svg, lado, tipo] of ${JSON.stringify(PEDIDOS)}) {
    const imagem = new Image();
    imagem.src = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    await imagem.decode();
    const tela = Object.assign(document.createElement("canvas"), { width: lado, height: lado });
    tela.getContext("2d").drawImage(imagem, 0, 0, lado, lado);
    await enviar("/imagem?nome=" + nome, await new Promise((pronto) => tela.toBlob(pronto, tipo, 0.9)));
  }
  await enviar("/fim");
} catch (erro) { await enviar("/erro", String(erro)); }`, (nome, bytes) => imagens.set(nome, bytes));

// Um .ico é um índice seguido das imagens PNG: 6 bytes de abertura e 16 por imagem.
const indice = Buffer.alloc(6 + TAMANHOS.length * 16);
indice.writeUInt16LE(1, 2);
indice.writeUInt16LE(TAMANHOS.length, 4);
let lugar = indice.length;
TAMANHOS.forEach((lado, posicao) => {
  const { length } = imagens.get(String(lado)), inicio = 6 + posicao * 16;
  // Zero quer dizer 256.
  indice.writeUInt8(lado % 256, inicio);
  indice.writeUInt8(lado % 256, inicio + 1);
  indice.writeUInt16LE(1, inicio + 4);
  indice.writeUInt16LE(32, inicio + 6);
  indice.writeUInt32LE(length, inicio + 8);
  indice.writeUInt32LE(lugar, inicio + 12);
  lugar += length;
});
mkdirSync(WINDOWS, { recursive: true });
writeFileSync(path.join(WINDOWS, "icon.ico"), Buffer.concat([indice, ...TAMANHOS.map((lado) => imagens.get(String(lado)))]));
writeFileSync(path.join(WINDOWS, "icon.png"), imagens.get("icone-png"));
writeFileSync(path.join(RAIZ, "apps/planner/public/arte/pecas/icone.webp"), imagens.get("icone-webp"));
console.log("Ícone gravado para o Windows e para a página.");
process.exit(0);
