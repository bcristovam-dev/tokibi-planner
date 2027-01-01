/** Gera o QR Code do convite, conforme a ISO/IEC 18004. Adaptado do Tokibi Desktop, só com os tamanhos de que um convite precisa. */

/** Tamanhos em nível L com um bloco só: bytes de dados, bytes de correção e centro do quadradinho de alinhamento. A posição na lista mais um é a versão. */
const VERSOES = [[19, 7, 0], [34, 10, 18], [55, 15, 22], [80, 20, 26], [108, 26, 30]] as const;

/** Multiplica no corpo finito do QR Code. @param a Byte. @param b Byte. */
function vezes(a: number, b: number): number {
  let soma = 0;
  // Soma `a` deslocado para cada bit ligado de `b`, reduzindo pelo polinômio 0x11D.
  for (; b; b >>= 1, a = (a << 1) ^ (a & 128 ? 0x11d : 0)) if (b & 1) soma ^= a;
  return soma;
}
/** Bytes de correção de erro (Reed-Solomon). @param dados Bytes do bloco. @param quantos Bytes de correção. */
function correcao(dados: readonly number[], quantos: number): number[] {
  let gerador = [1], raiz = 1;
  for (let i = 0; i < quantos; i += 1, raiz = vezes(raiz, 2)) gerador = [...gerador, 0].map((valor, j) => valor ^ (j ? vezes(gerador[j - 1]!, raiz) : 0));
  const resto = [...dados, ...Array<number>(quantos).fill(0)];
  // Divide os dados pelo gerador; o que sobra no fim é a correção.
  dados.forEach((_, i) => { const fator = resto[i]!; if (fator) gerador.forEach((valor, j) => { resto[i + j]! ^= vezes(valor, fator); }); });
  return resto.slice(dados.length);
}
/** As oito máscaras: dizem quais módulos inverter para o desenho não ter manchas. */
const MASCARAS: readonly ((l: number, c: number) => boolean)[] = [
  (l, c) => (l + c) % 2 === 0, (l) => l % 2 === 0, (_, c) => c % 3 === 0, (l, c) => (l + c) % 3 === 0, (l, c) => ((l >> 1) + Math.floor(c / 3)) % 2 === 0,
  (l, c) => ((l * c) % 2) + ((l * c) % 3) === 0, (l, c) => (((l * c) % 2) + ((l * c) % 3)) % 2 === 0, (l, c) => (((l + c) % 2) + ((l * c) % 3)) % 2 === 0,
];

/**
 * Monta a grade do QR Code.
 * @param texto Até 106 bytes em UTF-8. @returns Linhas de módulos, `true` para escuro, ou `null` se o texto não couber.
 */
export function gradeDoQr(texto: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(texto)], versao = VERSOES.findIndex(([dados]) => bytes.length <= dados - 2);
  if (versao < 0) return null;
  const [cabem, quantos, alinhamento] = VERSOES[versao]!, n = 21 + versao * 4;
  // Modo byte (0100), tamanho em 8 bits, conteúdo e terminador (0000): tudo desloca meio byte.
  const meios = [4, bytes.length >> 4, bytes.length & 15, ...bytes.flatMap((um) => [um >> 4, um & 15]), 0];
  const dados = Array.from({ length: cabem }, (_, i) => (i * 2 < meios.length ? (meios[i * 2]! << 4) | meios[i * 2 + 1]! : (i - meios.length / 2) % 2 ? 0x11 : 0xec));
  const fluxo = [...dados, ...correcao(dados, quantos)], fixo = Array.from({ length: n }, () => Array<boolean>(n).fill(false)), grade = fixo.map((linha) => [...linha]);
  /** Marca um módulo que não leva dados. @param l Linha. @param c Coluna. @param escuro Cor. */
  const fixar = (l: number, c: number, escuro: boolean): void => { if (l >= 0 && c >= 0 && l < n && c < n) { fixo[l]![c] = true; grade[l]![c] = escuro; } };
  /** Quadrados concêntricos. @param l Centro. @param c Centro. @param raio Alcance, contando a borda clara. @param claros Distâncias claras. */
  const alvo = (l: number, c: number, raio: number, claros: readonly number[]): void => { for (let i = -raio; i <= raio; i += 1) for (let j = -raio; j <= raio; j += 1) fixar(l + i, c + j, !claros.includes(Math.max(Math.abs(i), Math.abs(j)))); };
  for (let i = 8; i < n - 8; i += 1) { fixar(6, i, i % 2 === 0); fixar(i, 6, i % 2 === 0); }
  for (const [l, c] of [[3, 3], [3, n - 4], [n - 4, 3]] as const) alvo(l, c, 4, [2, 4]);
  if (alinhamento) alvo(alinhamento, alinhamento, 2, [1]);
  // Reserva o lugar da informação de formato, escrita no fim.
  for (let i = 0; i < 9; i += 1) { if (i !== 6) { fixar(8, i, false); fixar(i, 8, false); } if (i < 8) { fixar(8, n - 1 - i, false); fixar(n - 1 - i, 8, i === 7); } }
  let bit = 0;
  // Os dados sobem e descem em pares de colunas, da direita para a esquerda, pulando a coluna 6.
  for (let direita = n - 1, sobe = true; direita > 0; direita -= 2, sobe = !sobe) {
    if (direita === 6) direita -= 1;
    for (let passo = 0; passo < n; passo += 1) for (const c of [direita, direita - 1]) {
      const l = sobe ? n - 1 - passo : passo;
      if (fixo[l]![c]) continue;
      grade[l]![c] = Boolean(((fluxo[bit >> 3] ?? 0) >> (7 - (bit & 7))) & 1);
      bit += 1;
    }
  }
  let melhor: boolean[][] | null = null, menor = Infinity;
  // Fica com a máscara que deixa menos faixas longas da mesma cor.
  MASCARAS.forEach((mascara, numero) => {
    const tentativa = grade.map((linha, l) => linha.map((escuro, c) => (fixo[l]![c] ? escuro : escuro !== mascara(l, c))));
    let resto = (8 | numero) << 10;
    for (let i = 14; i >= 10; i -= 1) if ((resto >> i) & 1) resto ^= 0x537 << (i - 10);
    const formato = (((8 | numero) << 10) | resto) ^ 0x5412;
    for (let i = 0; i < 15; i += 1) {
      const escuro = Boolean((formato >> i) & 1);
      tentativa[i < 6 ? i : i < 8 ? i + 1 : 8]![i < 8 ? 8 : i === 8 ? 7 : 14 - i] = escuro;
      if (i < 8) tentativa[8]![n - 1 - i] = escuro; else tentativa[n - 15 + i]![8] = escuro;
    }
    let pena = 0;
    for (let l = 0; l < n; l += 1) for (let c = 1, reta = 1, coluna = 1; c < n; c += 1) {
      reta = tentativa[l]![c] === tentativa[l]![c - 1] ? reta + 1 : 1;
      coluna = tentativa[c]![l] === tentativa[c - 1]![l] ? coluna + 1 : 1;
      pena += (reta > 4 ? 1 : 0) + (coluna > 4 ? 1 : 0);
    }
    if (pena < menor) { menor = pena; melhor = tentativa; }
  });
  return melhor;
}

/** Desenho do QR Code, com a margem clara que os leitores pedem. @param texto Conteúdo. @returns SVG, ou texto vazio se não couber. */
export function qrEmSvg(texto: string): string {
  const grade = gradeDoQr(texto);
  if (!grade) return "";
  const traco = grade.map((linha, l) => linha.map((escuro, c) => (escuro ? `M${c + 4} ${l + 4}h1v1h-1z` : "")).join("")).join(""), lado = grade.length + 8;
  return `<svg class="qr" viewBox="0 0 ${lado} ${lado}" shape-rendering="crispEdges" role="img" aria-label="QR Code para conectar o celular"><path fill="#fff" d="M0 0h${lado}v${lado}H0z"/><path fill="#1b1220" d="${traco}"/></svg>`;
}
