/** Caminhos que a linha segue: os números bordados e a trilha de botões. Só contas, sem desenho. */

/** Um ponto do caminho, com a direção em radianos. */
export interface Ponto { x: number; y: number; giro: number }

/** Números de um traço só, em uma caixa de 100 × 140. */
const NUMEROS = ["M50 6C20 6 10 38 10 70S20 134 50 134 90 102 90 70 80 6 50 6", "M22 36L54 8V134", "M12 42C12 18 28 6 50 6S88 20 88 44C88 78 20 100 12 134H92", "M14 26C24 10 38 6 52 6C76 6 86 22 86 38C86 58 68 66 46 66C72 66 92 78 92 100C92 122 74 134 50 134C32 134 18 126 10 110", "M70 134V6L8 96H94", "M84 8H28L20 62C32 54 42 52 54 52C78 52 92 70 92 92C92 118 74 134 50 134C32 134 18 126 10 112", "M80 14C40 10 10 50 10 92C10 118 28 134 50 134S90 118 90 94 72 56 50 56 14 72 10 92", "M10 8H92C66 44 48 88 42 134", "M50 66C28 66 16 54 16 36S30 6 50 6 84 18 84 36 72 66 50 66C24 66 10 80 10 100S26 134 50 134 90 120 90 100 76 66 50 66", "M90 50C90 72 72 86 50 86S10 70 10 46 28 6 50 6 90 22 90 50C90 90 66 130 24 128"];

/**
 * Anda por um caminho de SVG em passos iguais.
 *
 * @param risco Atributo `d` do caminho.
 * @param passo Distância entre os pontos, nas medidas do caminho.
 */
function andar(risco: string, passo: number): Ponto[] {
  const linha = document.createElementNS("http://www.w3.org/2000/svg", "path");
  linha.setAttribute("d", risco);
  const total = linha.getTotalLength(), quantos = Math.max(2, Math.round(total / passo));
  return Array.from({ length: quantos + 1 }, (_, indice) => {
    const onde = (indice / quantos) * total, { x, y } = linha.getPointAtLength(onde), antes = linha.getPointAtLength(Math.max(0, onde - 1)), depois = linha.getPointAtLength(Math.min(total, onde + 1));
    return { x, y, giro: Math.atan2(depois.y - antes.y, depois.x - antes.x) };
  });
}

/** Pontos de um algarismo, já no tamanho e no lugar da tela. @param altura Altura do algarismo, em px. @param passo Distância entre pontos, em px. */
export function algarismo(numero: number, x: number, y: number, altura: number, passo: number): Ponto[] {
  const escala = altura / 140;
  return andar(NUMEROS[numero]!, passo / escala).map((ponto) => ({ x: x + ponto.x * escala, y: y + ponto.y * escala, giro: ponto.giro }));
}

/** Trilha em S, do horizonte até a frente. Devolve também o tamanho de cada botão, que cresce com a proximidade. */
export function trilha(largura: number, alto: number, baixo: number, quantos: number): (Ponto & { tamanho: number })[] {
  return Array.from({ length: quantos }, (_, indice) => {
    const perto = (indice / (quantos - 1)) ** 1.55, balanco = Math.sin(indice / (quantos - 1) * Math.PI * 2.7 + .5);
    return { x: largura * (.5 + balanco * (.05 + .36 * perto)), y: alto + (baixo - alto) * perto, giro: balanco, tamanho: .16 + .84 * perto };
  });
}
