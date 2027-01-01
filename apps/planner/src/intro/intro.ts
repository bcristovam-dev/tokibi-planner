/**
 * A introdução do Planner. A agulha borda o ano na noite, a pessoa puxa o botão para cima, a costura abre e o botão vira o sol.
 *
 * `contarIntro` é a completa, da primeira vez. `abrirCurta` é a de um segundo, para os outros dias.
 */
import type { Vibracao } from "../interface/plataforma.ts";
import { bordar, CORES_DA_LINHA, montarCena, suave, trecho, type Artes, type Cena, type Fio } from "./cena.ts";
import { algarismo } from "./riscos.ts";

export interface OpcoesDaIntro {
  ano: number;
  vibrar(tipo: Vibracao): void;
  /** Endereço de uma arte, como `pecas/sol`. */
  arte(nome: string): string;
}

const BOTOES = ["ambar", "agua", "violeta", "folha", "rio", "creme", "coral"], OVOS = ["canoeiro", "arteiro", "noturno", "mateiro", "lendario"];
const LINHA_DO_BOTAO = "#ff6f86";
/** Tempos do bordado, em segundos: os números, a costura do meio e a queda do botão. */
const BORDA = { numeros: [.55, 3], costura: [3.1, 3.9], botao: [3.85, 4.5] } as const;
const parado = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Carrega as artes. Uma que falhe não trava a abertura. */
async function carregar(arte: (nome: string) => string): Promise<Artes> {
  const nomes = { sol: "pecas/sol", nuvem: "pecas/nuvem", feltro: "mesa/feltro", bandeirinhas: "mesa/bandeirinhas", ...Object.fromEntries(BOTOES.map((cor) => [`botao-${cor}`, `pecas/botao-${cor}`])), ...Object.fromEntries(OVOS.map((ovo) => [`ovo-${ovo}`, `formas/ovo-${ovo}`])) };
  return Object.fromEntries(await Promise.all(Object.entries(nomes).map(async ([chave, caminho]) => { const imagem = new Image(); imagem.src = arte(caminho); await imagem.decode(); return [chave, imagem]; }))) as Artes;
}

/** Cria a camada da introdução, por cima do app. */
function camada(raiz: HTMLElement, classe: string, miolo: string): HTMLElement {
  const palco = document.createElement("section");
  palco.className = `intro ${classe}`;
  palco.innerHTML = miolo;
  raiz.append(palco);
  return palco;
}

/** Tudo que depende do tamanho da tela. É refeito quando o celular gira. */
function medir(palco: HTMLElement, c: CanvasRenderingContext2D, ano: number, artes: Artes) {
  // Acima de 2, a diferença não aparece e cada quadro custa o dobro.
  const largura = Math.max(1, palco.clientWidth), altura = Math.max(1, palco.clientHeight), escala = Math.min(2, devicePixelRatio || 1);
  c.canvas.width = Math.round(largura * escala);
  c.canvas.height = Math.round(altura * escala);
  c.scale(escala, escala);
  const cena = montarCena(largura, altura, escala, artes), { unidade, meio } = cena, pontos: Fio[] = [];
  palco.style.setProperty("--u", unidade.toFixed(3));
  // Os números ficam dois de cada lado, para a noite abrir entre eles.
  const alto = 94 * unidade, largo = alto * 100 / 140, folga = 12 * unidade, vaga = 22 * unidade, topo = altura * .44 - alto / 2;
  [...String(ano)].forEach((numero, ordem) => {
    const x = meio + (ordem < 2 ? -vaga - (2 - ordem) * largo - (1 - ordem) * folga : vaga + (ordem - 2) * (largo + folga));
    for (const ponto of algarismo(Number(numero), x, topo, alto, 14.5 * unidade)) pontos.push({ ...ponto, cor: CORES_DA_LINHA[ordem]!, comprimento: 9.5 * unidade, grosso: 7.5 * unidade });
  });
  return { largura, altura, cena, unidade, meio, pontos, costura: costuraDoMeio(cena, altura), repouso: altura * .8, fim: altura * .1 };
}

/** Chama `quadro` com os segundos passados até ele devolver `false`. Uma pausa do sistema não faz a cena pular. */
function animar(quadro: (passou: number) => boolean | void): () => void {
  let antes = performance.now(), pedido = 0;
  const rodar = (agora: number): void => { const passou = Math.min(.05, (agora - antes) / 1000); antes = agora; if (quadro(passou) !== false) pedido = requestAnimationFrame(rodar); };
  pedido = requestAnimationFrame(rodar);
  return () => cancelAnimationFrame(pedido);
}

/** Apaga a camada aos poucos e a remove. */
async function sair(palco: HTMLElement, tempo: number): Promise<void> {
  palco.style.pointerEvents = "none";
  await palco.animate([{ opacity: 1 }, { opacity: 0 }], { duration: parado() ? 0 : tempo, easing: "ease-in", fill: "forwards" }).finished.catch(() => undefined);
  palco.remove();
}

/** Agulha de metal, com a ponta em `x`, `y`. @param alta Quanto ela está fora do tecido, de 0 a 1. */
function agulha(c: CanvasRenderingContext2D, x: number, y: number, giro: number, alta: number, tamanho: number): void {
  const corpo = (): void => { c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-tamanho * .5, -tamanho * .055, -tamanho, -tamanho * .05); c.arc(-tamanho, 0, tamanho * .05, -Math.PI / 2, Math.PI / 2, true); c.quadraticCurveTo(-tamanho * .5, tamanho * .055, 0, 0); c.closePath(); };
  c.save();
  c.translate(x + 3 + alta * 9, y + 5 + alta * 13);
  c.rotate(giro);
  c.fillStyle = "rgb(6 2 18 / .4)";
  corpo();
  c.fill();
  c.restore();
  c.save();
  c.translate(x, y - alta * 5);
  c.rotate(giro);
  const metal = c.createLinearGradient(0, -tamanho * .05, 0, tamanho * .05);
  metal.addColorStop(0, "#fff");
  metal.addColorStop(.45, "#c9cede");
  metal.addColorStop(1, "#6c7390");
  c.fillStyle = metal;
  corpo();
  c.fill();
  c.fillStyle = "#1d1838";
  c.beginPath();
  c.ellipse(-tamanho * .92, 0, tamanho * .055, tamanho * .018, 0, 0, 7);
  c.fill();
  c.restore();
}

/** Pedaço de linha que salta quando o ponto arrebenta. */
interface Solto extends Fio { vx: number; vy: number; roda: number; vida: number }
/** Move e desenha os pedaços soltos. */
function voar(c: CanvasRenderingContext2D, soltos: Solto[], passou: number): void {
  for (let indice = soltos.length - 1; indice >= 0; indice--) {
    const um = soltos[indice]!;
    um.vy += 900 * passou;
    um.x += um.vx * passou;
    um.y += um.vy * passou;
    um.giro += um.roda * passou;
    um.vida -= passou;
    if (um.vida <= 0) { soltos.splice(indice, 1); continue; }
    c.globalAlpha = Math.min(1, um.vida * 2.5);
    bordar(c, um);
  }
  c.globalAlpha = 1;
}

/** Pontos inclinados que fecham a costura do meio, de cima para baixo. */
function costuraDoMeio({ meio, unidade }: Cena, altura: number): Fio[] {
  const passo = 19 * unidade, fios: Fio[] = [];
  for (let y = passo * .6; y < altura + passo; y += passo) fios.push({ x: meio, y, giro: -.5, cor: LINHA_DO_BOTAO, comprimento: 25 * unidade, grosso: 5.5 * unidade });
  return fios;
}

/** Conta a introdução inteira. Termina quando a pessoa toca em começar ou em pular. */
export async function contarIntro(raiz: HTMLElement, { ano, vibrar, arte }: OpcoesDaIntro): Promise<void> {
  const palco = camada(raiz, "intro-completa", `<canvas aria-hidden="true"></canvas>
    <p class="intro-frase" aria-live="polite">Todo ano começa<br>com uma linha solta.</p>
    <div class="intro-dica"><svg viewBox="0 0 40 48" aria-hidden="true"><path d="M8 20L20 8L32 20"/><path d="M8 32L20 20L32 32"/><path d="M8 44L20 32L32 44"/></svg><p role="status"></p></div>
    <button class="intro-botao" aria-label="Abrir ${ano}" hidden></button>
    <div class="intro-titulo" hidden><h1>${ano} é todo seu</h1><p>365 dias, um botão de cada vez.</p></div>
    <button class="acao forte intro-comecar" hidden>Começar</button>
    <button class="intro-pular">Pular</button>`);
  const achar = <T extends HTMLElement>(classe: string): T => palco.querySelector<T>(`.intro-${classe}`)!;
  const frase = achar("frase"), dica = achar("dica"), alca = achar<HTMLButtonElement>("botao"), titulo = achar("titulo"), comecar = achar<HTMLButtonElement>("comecar"), pular = achar<HTMLButtonElement>("pular");
  const acabou = new Promise<void>((pronto) => { comecar.onclick = () => { vibrar("success"); pronto(); }; pular.onclick = () => pronto(); });
  const vigia = new ResizeObserver(() => girar());
  let parar = (): void => undefined, girar = (): void => undefined, saiu = false;
  void acabou.then(() => { saiu = true; });
  try {
    const artes = await Promise.race([carregar(arte), acabou.then(() => null)]);
    if (!artes || saiu) return;
    const c = palco.querySelector("canvas")!.getContext("2d", { alpha: false })!, soltos: Solto[] = [];
    let { largura, altura, cena, unidade, meio, pontos, costura, repouso, fim } = medir(palco, c, ano, artes);
    let tempo = 0, feitos = 0, cosidos = 0, corte = repouso, abertura = 0, abertos = 0, pegou = false, aberta = false, mundo = 0, esperando = false, mostrou = false, bateu = false;
    girar = () => {
      if (palco.clientWidth === largura && palco.clientHeight === altura) return;
      const quanto = (repouso - corte) / (repouso - fim);
      ({ largura, altura, cena, unidade, meio, pontos, costura, repouso, fim } = medir(palco, c, ano, artes));
      corte = repouso - quanto * (repouso - fim);
      // O tecido é novo: o que já estava bordado volta de uma vez, sem vibrar nem soltar linha.
      for (let indice = 0; indice < feitos; indice++) { const ponto = pontos[indice]; if (ponto) bordar(cena.pincel, ponto); }
      cosidos = 0;
      abertos = esperando ? costura.filter((um) => um.y > corte - 8 * unidade).length : 0;
      if (parado()) cena.pintarMundo(c, { luz: 1, mundo: 9, relogio: 0 });
    };
    vigia.observe(palco);
    /** Entrega a costura: o resto abre sozinho. */
    const soltar = (): void => { if (aberta || !esperando) return; aberta = true; pegou = false; alca.hidden = true; dica.classList.remove("veio"); vibrar("tap"); };

    if (parado()) {
      // Sem movimento, a cena já chega pronta.
      cena.pintarMundo(c, { luz: 1, mundo: 9, relogio: 0 });
      frase.remove(); dica.remove(); pular.hidden = true; titulo.hidden = comecar.hidden = false;
      palco.classList.add("dia");
      comecar.focus({ preventScroll: true });
      await acabou;
      return;
    }

    alca.addEventListener("pointerdown", (evento) => { if (!esperando || aberta) return; pegou = true; try { alca.setPointerCapture(evento.pointerId); } catch { /* O ponteiro já soltou. */ } dica.classList.remove("veio"); vibrar("tick"); });
    alca.addEventListener("pointermove", (evento) => { if (pegou) corte = Math.min(repouso, Math.max(fim, evento.clientY - palco.getBoundingClientRect().top)); });
    // Depois de um terço do caminho, a costura termina de abrir. Antes disso, o botão volta.
    const largar = (): void => { if (!pegou) return; pegou = false; if (corte < repouso - (repouso - fim) * .33) soltar(); else dica.classList.add("veio"); };
    alca.addEventListener("pointerup", largar);
    alca.addEventListener("pointercancel", largar);
    // Teclado e leitor de tela: acionar o botão abre tudo.
    alca.addEventListener("click", (evento) => { if (evento.detail === 0) soltar(); });

    parar = animar((passou) => {
      tempo += passou;
      // A frase sai antes de a costura passar por ela.
      if (tempo > BORDA.numeros[1] - .25) frase.classList.add("foi");
      // Bordado: os pontos prontos vão para o tecido, e só o atual é desenhado a cada quadro.
      const numeros = trecho(tempo, ...BORDA.numeros) * pontos.length, meioFeito = suave(trecho(tempo, ...BORDA.costura)) * costura.length;
      while (feitos < Math.min(pontos.length, Math.floor(numeros))) { bordar(cena.pincel, pontos[feitos]!); feitos++; if (feitos % 6 === 0) vibrar("tick"); }
      while (cosidos < Math.floor(meioFeito)) cosidos++;

      if (aberta) { corte += (fim - 30 - corte) * Math.min(1, passou * 5.5); if (corte < fim + 14) mundo += passou; }
      else if (!pegou && esperando) corte += (repouso - corte) * Math.min(1, passou * 7);
      const luz = Math.min(1, (repouso - corte) / (repouso - fim));
      abertura += (Math.min(1, luz * 1.25) - abertura) * Math.min(1, passou * 14);
      const sai = suave(trecho(mundo, 0, .8));

      if (luz > 0 || mundo > 0) cena.pintarMundo(c, { luz, mundo, relogio: tempo });
      if (sai < 1) {
        cena.pintarNoite(c, corte, abertura, sai);
        // Cada ponto que o botão alcança arrebenta para um lado.
        while (esperando && abertos < costura.length && costura[costura.length - 1 - abertos]!.y > corte - 8 * unidade) {
          const um = costura[costura.length - 1 - abertos]!;
          if (um.y < repouso) { const lado = abertos % 2 ? 1 : -1; soltos.push({ ...um, vx: lado * (120 + Math.random() * 160), vy: -220 - Math.random() * 160, roda: lado * 9, vida: .9 }); if (abertos % 2) vibrar("tick"); }
          abertos++;
        }
        // Se o botão voltou, os pontos voltam com ele.
        while (!aberta && abertos > 0 && costura[costura.length - abertos]!.y < corte - 8 * unidade) abertos--;
        const presos = Math.min(cosidos, costura.length - abertos);
        if (!sai) for (let indice = 0; indice < presos; indice++) bordar(c, costura[indice]!);
        if (!sai && meioFeito > cosidos && cosidos < costura.length) bordar(c, costura[cosidos]!, meioFeito - cosidos);
      }
      voar(c, soltos, passou);

      // Agulha, com a linha que ela puxa.
      if (tempo < BORDA.costura[1] + .35) {
        const nosNumeros = tempo < BORDA.costura[0], onde = Math.min(pontos.length - 1, Math.floor(numeros)), proximo = pontos[Math.min(pontos.length - 1, onde + 1)]!, atual = pontos[onde]!, resto = numeros - Math.floor(numeros);
        const chega = suave(trecho(tempo, 0, BORDA.numeros[0])), desce = trecho(tempo, BORDA.numeros[1], BORDA.costura[0]);
        let x = atual.x + (proximo.x - atual.x) * resto, y = atual.y + (proximo.y - atual.y) * resto, giro = atual.giro, alta = Math.abs(Math.sin(numeros * Math.PI));
        if (chega < 1) { x += (1 - chega) * -largura * .9; y += Math.sin(chega * Math.PI) * -60; giro = -.2 + (atual.giro + .2) * chega; }
        if (desce > 0 && nosNumeros) { x += (meio - x) * suave(desce); y += (-40 - y) * suave(desce); giro = Math.PI / 2; }
        if (!nosNumeros) { x = meio; y = meioFeito / costura.length * (altura + 60); giro = Math.PI / 2; alta = Math.abs(Math.sin(meioFeito * Math.PI / 2)); }
        const tamanho = 92 * unidade, olhoX = x - Math.cos(giro) * tamanho * .92, olhoY = y - Math.sin(giro) * tamanho * .92, ultimo = nosNumeros ? pontos[Math.max(0, feitos - 1)]! : { x: meio, y: Math.max(0, y - tamanho) };
        c.strokeStyle = nosNumeros ? atual.cor : LINHA_DO_BOTAO;
        c.lineWidth = 3.4 * unidade;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(olhoX, olhoY);
        if (feitos || !nosNumeros) c.quadraticCurveTo((olhoX + ultimo.x) / 2 + 16 * unidade, Math.max(olhoY, ultimo.y) + 26 * unidade, ultimo.x, ultimo.y);
        else c.quadraticCurveTo(olhoX - 90, olhoY + 50, olhoX - 200, olhoY + 8);
        c.stroke();
        agulha(c, x, y, giro, alta, tamanho);
      }

      // O botão: cai, respira enquanto espera, segue o dedo e sobe para virar o sol.
      const caiu = trecho(tempo, ...BORDA.botao);
      if (caiu > 0 && mundo < 1.05) {
        const vira = suave(trecho(mundo, 0, .8)), [solX, solY] = cena.lugarDoSol(1), respira = esperando && !pegou && !aberta ? 1 + Math.sin(tempo * 4) * .045 : 1;
        const y = caiu < 1 ? repouso - (1 - caiu ** 2) * altura * .9 : corte + (solY - corte) * vira, tamanho = (78 + (pegou ? 10 : 0) + 62 * vira) * unidade * respira;
        c.globalAlpha = 1 - trecho(mundo, .7, 1.05);
        if (!vira) { c.fillStyle = "rgb(6 2 18 / .38)"; c.beginPath(); c.ellipse(meio + 2, y + 8 * unidade, tamanho * .47, tamanho * .46, 0, 0, 7); c.fill(); }
        cena.por(c, artes["botao-coral"]!, meio + (solX - meio) * vira, y, tamanho, (repouso - corte) * .012 + vira * 5);
        c.globalAlpha = 1;
        if (caiu === 1 && !bateu) { bateu = esperando = true; vibrar("tap"); alca.hidden = false; alca.style.top = `${repouso}px`; dica.querySelector("p")!.textContent = "Puxe o botão para cima"; dica.classList.add("veio"); }
        alca.style.top = `${corte}px`;
      }
      if (mundo > 0 && !palco.classList.contains("dia")) { palco.classList.add("dia"); vibrar("success"); for (let indice = 0; indice < 26; indice++) { const giro = indice / 26 * Math.PI * 2; soltos.push({ x: meio, y: corte, giro, cor: CORES_DA_LINHA[indice % 6]!, comprimento: 13 * unidade, grosso: 5 * unidade, vx: Math.cos(giro) * (110 + Math.random() * 290), vy: Math.sin(giro) * (90 + Math.random() * 260) - 200, roda: 7, vida: 1.5 }); } }
      if (mundo > 1.2 && titulo.hidden) titulo.hidden = false;
      if (mundo > 2.2 && !mostrou) { mostrou = true; vibrar("tap"); }
      if (mundo > 3.1 && comecar.hidden) { comecar.hidden = false; pular.hidden = true; comecar.focus({ preventScroll: true }); }
    });
    await acabou;
  } catch {
    // Sem as artes ou sem a tela de desenho, o app abre direto: a introdução nunca pode impedir o uso.
  } finally {
    vigia.disconnect();
    await sair(palco, 420);
    parar();
  }
}

/** Abertura de um segundo para o dia a dia: o botão gira, a noite abre e o app já está atrás. Um toque a encerra. */
export async function abrirCurta(raiz: HTMLElement, { vibrar, arte }: Pick<OpcoesDaIntro, "vibrar" | "arte">): Promise<void> {
  if (parado()) return;
  const palco = camada(raiz, "intro-curta", `<i></i><i></i><img src="${arte("pecas/botao-coral")}" alt="">`);
  const [esquerda, direita] = palco.querySelectorAll("i"), botao = palco.querySelector("img")!, mola = "cubic-bezier(.3, 1.5, .5, 1)", sai = { duration: 460, delay: 560, easing: "cubic-bezier(.6, 0, .3, 1)", fill: "both" } as const;
  await botao.decode().catch(() => undefined);
  botao.animate([{ transform: "scale(0) rotate(-200deg)", easing: mola }, { transform: "scale(1) rotate(0)", offset: .45 }, { transform: "scale(1.06) rotate(12deg)", offset: .62, easing: "ease-in" }, { transform: "scale(0) rotate(220deg)" }], { duration: 950, fill: "both" });
  esquerda!.animate([{ transform: "none" }, { transform: "translateX(-101%) rotate(-3deg)" }], sai);
  const fim = direita!.animate([{ transform: "none" }, { transform: "translateX(101%) rotate(3deg)" }], sai);
  setTimeout(() => vibrar("tick"), 520);
  palco.onpointerdown = () => fim.finish();
  await fim.finished.catch(() => undefined);
  palco.remove();
}
