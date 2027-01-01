/** O desenho da introdução: a noite costurada e o mundo de 2027 atrás dela. O que não se mexe é pintado uma vez e reaproveitado. */
import { trilha, type Ponto } from "./riscos.ts";

export type Artes = Record<"sol" | "nuvem" | "feltro" | "bandeirinhas" | `botao-${string}` | `ovo-${string}`, HTMLImageElement>;
/** Um ponto de linha bordado. */
export interface Fio extends Ponto { cor: string; comprimento: number; grosso: number }

export const CORES_DA_LINHA = ["#ffb940", "#ff8f9c", "#5cc9bd", "#9ad662", "#b49df5", "#7bbcf5"] as const;
const BOTOES = ["ambar", "agua", "violeta", "folha", "rio", "creme", "coral"] as const, OVOS = ["canoeiro", "arteiro", "noturno", "mateiro", "lendario"] as const;
/** Quantos botões aparecem na trilha. Mais que isso vira mancha no horizonte. */
const NA_TRILHA = 40;
const preso = (valor: number, menor = 0, maior = 1): number => Math.min(maior, Math.max(menor, valor));
/** Parte `de`–`ate` de um tempo, de 0 a 1. */
export const trecho = (tempo: number, de: number, ate: number): number => preso((tempo - de) / (ate - de));
export const suave = (x: number): number => x * x * (3 - 2 * x);
/** Passa um pouco do fim e volta, como mola. */
const mola = (x: number): number => x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;
/** Cai e quica duas vezes. */
const quicar = (x: number): number => x < .55 ? (x / .55) ** 2 : x < .82 ? 1 - .14 * (1 - ((x - .685) / .135) ** 2) : x < 1 ? 1 - .035 * (1 - ((x - .91) / .09) ** 2) : 1;

/** Desenha um ponto de linha com sombra, corpo e brilho. @param quanto Quanto dele já saiu do tecido, de 0 a 1. */
export function bordar(c: CanvasRenderingContext2D, { x, y, giro, cor, comprimento, grosso }: Fio, quanto = 1): void {
  const metade = comprimento / 2, fim = -metade + comprimento * quanto;
  const risco = (dx: number, dy: number, estilo: string, largura: number, folga = 0): void => { c.strokeStyle = estilo; c.lineWidth = largura; c.beginPath(); c.moveTo(-metade + folga + dx, dy); c.lineTo(Math.max(-metade + folga, fim - folga) + dx, dy); c.stroke(); };
  c.save();
  c.translate(x, y);
  c.rotate(giro);
  c.lineCap = "round";
  risco(Math.sin(giro) * 2.5, Math.cos(giro) * 2.5, "rgb(8 4 22 / .5)", grosso);
  risco(0, 0, cor, grosso);
  risco(0, -grosso * .22, "rgb(255 255 255 / .4)", grosso * .24, grosso * .2);
  c.restore();
}

/** Tela de desenho fora da página. */
function folha(largura: number, altura: number, escala: number, pintar: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const tela = document.createElement("canvas");
  tela.width = Math.ceil(largura * escala);
  tela.height = Math.ceil(altura * escala);
  const c = tela.getContext("2d")!;
  c.scale(escala, escala);
  pintar(c);
  return tela;
}

/** Estado do mundo em um instante. */
export interface Momento {
  /** Abertura da costura, de 0 a 1. Comanda o nascer do sol. */
  luz: number;
  /** Segundos desde que a noite saiu da frente. Antes disso, 0. */
  mundo: number;
  /** Segundos desde o começo, para o que balança sempre. */
  relogio: number;
}

/** Monta a cena para um tamanho de tela. */
export function montarCena(largura: number, altura: number, escala: number, artes: Artes) {
  const unidade = Math.min(largura, altura * .56) / 390, meio = largura / 2, horizonte = altura * .5;
  const textura = (c: CanvasRenderingContext2D): void => { const padrao = c.createPattern(artes.feltro, "repeat"); if (padrao) { c.fillStyle = padrao; c.fillRect(0, 0, largura, altura); } };
  const ceu = (cores: readonly string[]) => folha(largura, altura * .72, escala, (c) => {
    const tom = c.createLinearGradient(0, 0, 0, altura * .62);
    cores.forEach((cor, indice) => tom.addColorStop(indice / (cores.length - 1), cor));
    c.fillStyle = tom;
    c.fillRect(0, 0, largura, altura);
    textura(c);
  });
  const madrugada = ceu(["#33205f", "#8d3f86", "#ff8a6c"]), dia = ceu(["#1f8f9f", "#5cc9bd", "#ffe1a3"]);

  /** Contorno de um morro. `alto` é a altura dele na beirada esquerda. */
  const morro = (alto: number, curva: number): Path2D => { const p = new Path2D(); p.moveTo(-10, altura * alto); p.bezierCurveTo(largura * .3, altura * (alto - curva), largura * .62, altura * (alto + curva * .9), largura + 10, altura * (alto - curva * .35)); p.lineTo(largura + 10, altura + 10); p.lineTo(-10, altura + 10); p.closePath(); return p; };
  const chao = folha(largura, altura, escala, (c) => {
    // De trás para a frente. Cada morro tem sombra no de trás e uma costura perto da borda.
    for (const [alto, curva, claro, escuro] of [[.515, .035, "#ffc864", "#f29a4f"], [.6, -.045, "#8fcf6a", "#4f9a5b"], [.735, .04, "#5b49b0", "#33205f"]] as const) {
      const forma = morro(alto, curva), tom = c.createLinearGradient(0, altura * (alto - .05), 0, altura * (alto + .24));
      tom.addColorStop(0, claro);
      tom.addColorStop(1, escuro);
      c.save();
      c.shadowColor = "rgb(30 10 40 / .4)";
      c.shadowBlur = 14 * escala;
      c.shadowOffsetY = -3 * escala;
      c.fillStyle = tom;
      c.fill(forma);
      c.restore();
      c.save();
      c.clip(forma);
      textura(c);
      c.translate(0, 11 * unidade);
      c.strokeStyle = "rgb(255 246 224 / .75)";
      c.lineWidth = 3 * unidade;
      c.lineCap = "round";
      c.setLineDash([9 * unidade, 9 * unidade]);
      c.stroke(forma);
      c.restore();
    }
  });
  const raios = folha(520, 520, 1, (c) => {
    c.translate(260, 260);
    const luz = c.createRadialGradient(0, 0, 40, 0, 0, 260);
    luz.addColorStop(0, "rgb(255 236 170 / .85)");
    luz.addColorStop(.35, "rgb(255 214 130 / .32)");
    luz.addColorStop(1, "rgb(255 200 120 / 0)");
    c.fillStyle = luz;
    c.fillRect(-260, -260, 520, 520);
  });
  const caminho = trilha(largura, altura * .535, altura * .93, NA_TRILHA);

  /** Desenha uma arte pelo centro. */
  const por = (c: CanvasRenderingContext2D, arte: HTMLImageElement, x: number, y: number, tamanho: number, giro = 0, sx = 1, sy = 1): void => { if (tamanho <= 0) return; c.save(); c.translate(x, y); c.rotate(giro); c.scale(sx, sy); c.drawImage(arte, -tamanho / 2, -tamanho * (arte.height / arte.width) / 2, tamanho, tamanho * (arte.height / arte.width)); c.restore(); };
  /** Lugar do sol para uma quantidade de luz. */
  const lugarDoSol = (luz: number): [x: number, y: number] => [meio, horizonte + 40 * unidade - (horizonte + 40 * unidade - altura * .235) * suave(luz)];

  function pintarMundo(c: CanvasRenderingContext2D, { luz, mundo, relogio }: Momento): void {
    c.drawImage(madrugada, 0, 0, largura, altura * .72);
    c.globalAlpha = suave(luz);
    c.drawImage(dia, 0, 0, largura, altura * .72);
    c.globalAlpha = 1;
    const [solX, solY] = lugarDoSol(luz), brilho = (470 + 24 * Math.sin(relogio * 1.6)) * unidade;
    c.drawImage(raios, solX - brilho / 2, solY - brilho / 2, brilho, brilho);
    // Depois que a noite abre, quem faz o papel do sol é o botão puxado, desenhado por cima.
    if (mundo > .45) por(c, artes.sol, solX, solY, 150 * unidade * mola(trecho(mundo, .45, 1.15)), relogio * .12);
    for (const [lado, y, tamanho, atraso] of [[-1, .17, 104, .2], [1, .29, 126, .45], [-1, .49, 96, .7]] as const) {
      const chegou = suave(trecho(mundo, atraso, atraso + 1.3));
      por(c, artes.nuvem, meio + lado * (largura * (.98 - .64 * chegou) + Math.sin(relogio * .5 + y * 9) * 6), altura * y, tamanho * unidade);
    }
    c.drawImage(chao, 0, 0, largura, altura);
    // A trilha nasce no horizonte e vem até a pessoa.
    for (let indice = 0; indice < caminho.length; indice++) {
      const { x, y, tamanho, giro } = caminho[indice]!, salto = trecho(mundo, .9 + indice * .035, 1.35 + indice * .035);
      if (salto > 0) por(c, artes[`botao-${BOTOES[indice % BOTOES.length]!}`]!, x, y - Math.sin(salto * Math.PI) * 46 * tamanho * unidade, 50 * tamanho * unidade * mola(salto), giro + (1 - salto) * 3, 1, .82);
    }
    // O ovo do meio cai primeiro e sacode os outros quatro para dentro da cena.
    OVOS.forEach((nome, ordem) => {
      const casa = [0, -1, 1, -2, 2][ordem]!, comeco = ordem ? 2.35 + ordem * .1 : 1.75, anda = trecho(mundo, comeco, comeco + .85), lado = (ordem ? 94 : 142) * unidade, x = meio + casa * (Math.abs(casa) > 1 ? 72 : 82) * unidade, chaoY = altura * (ordem ? .775 - Math.abs(casa) * .012 : .77);
      if (!anda) return;
      const bate = trecho(anda, .5, .78), amassa = Math.sin(bate * Math.PI) * .2, acorda = mundo > 3.5 ? Math.sin((mundo - 3.5) * 2.1 - ordem * 1.1) : 0, balanco = Math.max(0, acorda - .72) * Math.sin(mundo * 22) * .32;
      const y = ordem ? chaoY - Math.abs(Math.sin(anda * Math.PI * 2)) * 34 * (1 - anda) * unidade : chaoY - (1 - quicar(anda)) * altura * .75, deFora = ordem ? (1 - suave(anda)) * casa * largura * .5 : 0;
      c.fillStyle = `rgb(20 8 40 / ${.3 * anda})`;
      c.beginPath();
      c.ellipse(x + deFora, chaoY + lado * .4, lado * .34, lado * .07, 0, 0, 7);
      c.fill();
      por(c, artes[`ovo-${nome}`]!, x + deFora, y + amassa * lado * .4, lado, balanco + (ordem ? (1 - suave(anda)) * casa * 2.4 : 0), 1 + amassa, 1 - amassa);
    });
    const desce = mola(trecho(mundo, .5, 1.3)), faixa = 60, largo = faixa * artes.bandeirinhas.width / artes.bandeirinhas.height;
    if (desce > 0) for (let x = meio + 167 - largo; x < largura; x += largo) c.drawImage(artes.bandeirinhas, x, -faixa * 1.2 * (1 - desce) + Math.sin(relogio * 1.3) * 1.5, largo, faixa);
  }

  // ---------- A noite ----------
  /** Tecido da noite. Os pontos são bordados direto nele, então cada um só é desenhado uma vez. */
  const noite = folha(largura, altura, escala, (c) => {
    const tom = c.createRadialGradient(meio, altura * .4, 40, meio, altura * .5, altura * .72);
    tom.addColorStop(0, "#3b3270");
    tom.addColorStop(1, "#1d1838");
    c.fillStyle = tom;
    c.fillRect(0, 0, largura, altura);
    textura(c);
    // Estrelas bordadas: cruzinhas em lugares fixos, longe dos números.
    for (let indice = 0; indice < 46; indice++) {
      const acaso = (semente: number): number => { const valor = Math.sin(semente) * 43758.5453; return valor - Math.floor(valor); }, x = acaso(indice + 1) * largura, y = acaso(indice * 7.3 + 40) * altura;
      if (Math.abs(x - meio) < 26 || (y > altura * .27 && y < altura * .62)) continue;
      for (const giro of [.3, .3 + Math.PI / 2]) bordar(c, { x, y, giro, cor: indice % 4 ? "#8f83c9" : "#ffe08a", comprimento: 5 + indice % 3 * 2, grosso: 2 });
    }
  });
  const pincel = noite.getContext("2d")!;

  /** Metade do vão aberto na altura `y`, com o botão em `corte`. Cresce para baixo, como um zíper visto de cima. */
  const vao = (y: number, corte: number, abertura: number): number => y <= corte ? 0 : largura * .74 * abertura * ((y - corte) / (altura - corte + 1)) ** .62;

  /**
   * Desenha as duas metades da noite.
   *
   * @param corte Altura em que a costura ainda prende.
   * @param abertura Quanto o pano já cedeu, de 0 a 1.
   * @param sai Saída das metades pelos lados, de 0 a 1.
   */
  function pintarNoite(c: CanvasRenderingContext2D, corte: number, abertura: number, sai: number): void {
    if (abertura <= 0 && sai <= 0) { c.drawImage(noite, 0, 0, largura, altura); return; }
    for (const lado of [-1, 1]) {
      const borda = (folga: number): void => { for (let passo = 0; passo <= 16; passo++) { const y = corte + (altura + 20 - corte) * (passo / 16) ** 1.5; c.lineTo(meio + lado * (vao(y, corte, abertura) + folga * Math.min(1, (y - corte) / 90)), y); } };
      c.save();
      c.translate(lado * sai * largura * .72, sai * sai * altura * .04);
      c.rotate(lado * sai * .2);
      c.beginPath();
      c.moveTo(meio, -20);
      c.lineTo(meio, corte);
      borda(0);
      c.lineTo(lado < 0 ? -20 : largura + 20, altura + 20);
      c.lineTo(lado < 0 ? -20 : largura + 20, -20);
      c.closePath();
      c.save();
      c.clip();
      c.drawImage(noite, 0, 0, largura, altura);
      c.restore();
      // A beirada vira para fora e mostra o avesso.
      const dobra = 30 * unidade * Math.min(1, abertura * 3 + sai);
      const avesso = c.createLinearGradient(meio, 0, meio + lado * largura * .6, 0);
      avesso.addColorStop(0, "#8d7ee0");
      avesso.addColorStop(1, "#5a4ba6");
      c.fillStyle = avesso;
      c.beginPath();
      c.moveTo(meio, corte);
      borda(0);
      for (let passo = 16; passo >= 0; passo--) { const y = corte + (altura + 20 - corte) * (passo / 16) ** 1.5; c.lineTo(meio + lado * (vao(y, corte, abertura) + dobra * Math.min(1, (y - corte) / 150)), y); }
      c.closePath();
      c.fill();
      c.strokeStyle = "rgb(12 6 30 / .45)";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(meio, corte);
      borda(dobra);
      c.stroke();
      c.strokeStyle = "rgb(255 232 190 / .7)";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(meio, corte);
      borda(0);
      c.stroke();
      c.restore();
    }
  }

  return { unidade, meio, pincel, lugarDoSol, pintarMundo, pintarNoite, por };
}
export type Cena = ReturnType<typeof montarCena>;
