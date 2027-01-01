/** Página que desenha as peças de feltro do Planner com o motor de pelúcia do Tokibi Desktop. Quem a abre e recebe as imagens é `gerar-pecas.mjs`. */
import { viewBasis } from "@motor/companheiro/engine/open-bot-avatar.js";
import { createCanvas, hasPlush, holdPlush, place, renderPiece } from "@motor/companheiro/plush";
import type { PlushPiece } from "@motor/companheiro/props";
import { drawPatch, drawStitches, setSeed } from "@feltro";

/** Uma das seis cores de linha do Planner: nome do arquivo, tom, sombra e luz. */
const CORES = [
  ["ambar", "#ffb940", "#d07a14", "#ffe39a"], ["coral", "#ff7f8f", "#c23f5c", "#ffc4c9"], ["agua", "#4fc0b4", "#1f7f78", "#a6ece2"],
  ["violeta", "#a58af0", "#6545b8", "#dccfff"], ["folha", "#8fcf56", "#4c8f34", "#d2f3a6"], ["rio", "#64aef0", "#2b6cb4", "#bfe0ff"], ["creme", "#fff1d6", "#cfa878", "#ffffff"],
] as const;

/** Círculo em SVG. @param x Centro. @param y Centro. @param r Raio. */
const circulo = (x: number, y: number, r: number): string => `M${x + r} ${y}A${r} ${r} 0 1 1 ${x - r} ${y}A${r} ${r} 0 1 1 ${x + r} ${y}Z`;

/** Botão de costura com quatro furos. @param cor Tom. @param sombra Sombra. @param luz Luz. */
const botao = (cor: string, sombra: string, luz: string): Omit<PlushPiece, "key"> => ({
  color: cor, depth: 9, path: circulo(50, 50, 42),
  layers: [
    { color: sombra, from: 52, to: 96, short: 0.7 }, { color: luz, d: circulo(38, 26, 13), blur: 6, short: 0.7 },
    { color: sombra, d: circulo(50, 50, 27), line: 4, short: 0.8 },
    { color: "#3a1c34", d: circulo(41, 41, 5) + circulo(59, 41, 5) + circulo(41, 59, 5) + circulo(59, 59, 5), short: 0.9, front: true },
  ],
});

/** Novelo de lã. @param cor Tom. @param sombra Sombra. @param luz Luz. */
const novelo = (cor: string, sombra: string, luz: string): Omit<PlushPiece, "key"> => ({
  color: cor, depth: 14, path: circulo(50, 50, 40),
  layers: [
    { color: sombra, from: 50, to: 94 }, { color: luz, d: circulo(36, 28, 12), blur: 7 },
    { color: sombra, d: "M14 40Q44 18 84 34M10 52Q44 28 90 48M14 66Q46 40 89 62M24 78Q52 54 82 76", line: 2.6, short: 0.5, front: true },
    { color: luz, d: "M30 14Q22 50 40 88M44 10Q34 50 56 90M60 11Q52 46 72 82", line: 2, short: 0.5, front: true },
  ],
});

/** Peças de cor fixa. */
const PECAS: Record<string, Omit<PlushPiece, "key">> = {
  /** Cesto de vime que recebe as tarefas feitas. */
  cesto: { color: "#e0a05a", depth: 14, path: "M4 26H96C99 26 100 29 99 33L88 84C87 90 83 93 77 93H23C17 93 13 90 12 84L1 33C0 29 1 26 4 26Z", layers: [
    { color: "#a8642a", from: 56, to: 96 }, { color: "#b9763a", d: "M6 48H94M9 62H91M12 76H88", line: 3, short: 0.6, front: true }, { color: "#b9763a", d: "M22 40L28 90M38 40L41 90M54 40V90M70 40L66 90M84 40L78 88", line: 2.4, short: 0.6, front: true }, { color: "#ffd59a", d: "M0 24H100V38H0Z", short: 0.4 },
  ] },
  /** Prendedor de roupa. */
  prendedor: { color: "#f0c07e", depth: 8, path: "M34 4H48V60L46 96H30L28 60ZM52 4H66L72 60L70 96H54L52 60Z", layers: [{ color: "#b9763a", from: 58, to: 100, short: 0.6 }, { color: "#e2476f", d: "M24 36H76V48H24Z", short: 0.6, front: true }] },
  /** Sol da manhã e da tarde. */
  sol: { color: "#ffc648", depth: 9, path: "M50 4L58 18L72 10L74 26L90 26L84 41L97 50L84 59L90 74L74 74L72 90L58 82L50 96L42 82L28 90L26 74L10 74L16 59L3 50L16 41L10 26L26 26L28 10L42 18Z", layers: [{ color: "#f08a2c", from: 50, to: 98 }, { color: "#ffe28a", d: circulo(50, 50, 25), short: 0.3 }, { color: "#ffd05e", d: circulo(50, 50, 25), line: 3, short: 0.6 }] },
  /** Lua da noite. */
  lua: { color: "#fff0c2", depth: 11, path: "M62 6C36 8 18 28 18 52C18 78 38 96 62 95C72 95 80 91 86 85C62 86 46 70 46 48C46 30 54 16 68 8C66 6 64 6 62 6Z", layers: [{ color: "#e0b46a", from: 56, to: 98 }] },
  /** Estrela dos dias que valem lembrar. */
  estrela: { color: "#ffc93f", depth: 11, path: "M50 6L63 35L95 39L71 60L78 92L50 76L22 92L29 60L5 39L37 35Z", layers: [{ color: "#e08a1c", from: 54, to: 94 }, { color: "#fff0b0", d: circulo(42, 34, 8), blur: 5 }] },
  /** Coração do lacre da carta. */
  lacre: { color: "#e2476f", depth: 11, path: "M50 90C10 62 6 40 12 26C20 10 42 12 50 30C58 12 80 10 88 26C94 40 90 62 50 90Z", layers: [{ color: "#9a2549", from: 50, to: 92 }, { color: "#ff9db4", d: circulo(30, 30, 7), blur: 4 }] },
  /** Nuvem do fundo do varal. */
  nuvem: { color: "#fffaf0", depth: 9, path: "M20 74C6 74 2 58 14 52C12 38 28 30 38 38C44 22 68 22 72 42C86 38 98 50 92 62C90 70 84 74 76 74Z", layers: [{ color: "#cfd8ea", from: 52, to: 76 }] },
  /** Bolso da semana. */
  bolso: { color: "#ff7f8f", depth: 10, path: "M8 20H92A4 4 0 0 1 96 24V62C96 84 78 94 50 94S4 84 4 62V24A4 4 0 0 1 8 20Z", layers: [{ color: "#c23f5c", from: 50, to: 96 }, { color: "#fff1d6", d: "M0 18H100V36H0Z", short: 0.4 }, { color: "#fff1d6", d: "M14 46V62C14 76 28 84 50 84S86 76 86 62V46", line: 3, short: 0.7, front: true }] },
};

/** Desenha uma peça com folga e sombra. @param nome Chave. @param peca Peça. @param lado Pixels. @param vista Giro e inclinação. */
function pintar(nome: string, peca: Omit<PlushPiece, "key">, lado: number, [yaw, pitch] = [0, 0.1]): HTMLCanvasElement {
  const canvas = createCanvas(lado), g = canvas.getContext("2d")!, escala = lado / 112;
  g.imageSmoothingQuality = "high";
  g.shadowColor = "rgba(30,12,30,.42)";
  g.shadowBlur = 5 * escala;
  g.shadowOffsetY = 3 * escala;
  g.scale(escala, escala);
  g.translate(6, 4);
  place(g, renderPiece({ key: `planner-${nome}`, ...peca }, viewBasis(yaw, pitch), Math.min(10, escala * 1.3)));
  return canvas;
}

/** Envelope da carta para o fim do ano. */
function envelope(): HTMLCanvasElement {
  const escala = 2, canvas = createCanvas(300 * escala, 210 * escala), g = canvas.getContext("2d")!;
  setSeed(11);
  g.scale(escala, escala);
  const corpo = new Path2D(), aba = new Path2D("M22 30H278L160 122Q150 130 140 122Z");
  corpo.roundRect(16, 22, 268, 168, 14);
  drawPatch(g, escala, corpo, "#ffe9c4", { stains: 5, light: "255,255,240", dark: "160,100,40", fiber: 0.1, edge: 7, blur: 12, drop: 6 });
  drawStitches(g, new Path2D("M30 178L118 104M270 178L182 104"), "rgba(176,112,60,.7)", 2, [8, 7]);
  drawPatch(g, escala, aba, "#ffd894", { stains: 3, light: "255,255,240", dark: "160,100,40", fiber: 0.1, edge: 6, blur: 8, drop: 4 });
  drawStitches(g, new Path2D("M40 38H260L156 114Q150 119 144 114Z"), "rgba(176,112,60,.8)", 2, [8, 7]);
  g.translate(116, 84);
  g.scale(0.68, 0.68);
  place(g, renderPiece({ key: "planner-lacre-carta", ...PECAS.lacre! }, viewBasis(0, 0.1), 3));
  return canvas;
}

/** Manda uma imagem ao gerador. @param nome Arquivo, sem extensão. @param canvas Imagem. */
async function enviar(nome: string, canvas: HTMLCanvasElement): Promise<void> {
  if (!hasPlush()) throw new Error("O navegador não conseguiu usar o WebGL2.");
  const imagem = await new Promise<Blob | null>((pronto) => { canvas.toBlob(pronto, "image/webp", 0.86); });
  await fetch(`/imagem?nome=${nome}`, { method: "POST", body: imagem });
}

/** Desenha todas as peças. */
async function rodar(): Promise<void> {
  holdPlush();
  // Uma versão de botão e de novelo para cada cor de linha.
  for (const [nome, cor, sombra, luz] of CORES) {
    await enviar(`botao-${nome}`, pintar(`botao-${nome}`, botao(cor, sombra, luz), 144));
    await enviar(`novelo-${nome}`, pintar(`novelo-${nome}`, novelo(cor, sombra, luz), 192, [-0.2, 0.2]));
  }
  for (const [nome, peca] of Object.entries(PECAS)) await enviar(nome, pintar(nome, peca, nome === "cesto" ? 280 : nome === "prendedor" ? 96 : 200, nome === "cesto" ? [0, 0.18] : [0, 0.1]));
  await enviar("envelope", envelope());
  await fetch("/fim", { method: "POST" });
}

rodar().catch((erro: unknown) => fetch("/erro", { method: "POST", body: String(erro) }));
