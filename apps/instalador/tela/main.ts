/** Comanda o instalador: qual tela aparece, o que cada botão faz e o ritmo da costura. */
import novidades from "./novidades.json";
import { ponte, type Circulo, type Evento, type Falha, type Parte } from "./ponte.ts";
import { desenho, destino, lata, limpo, mesAtual, nota, type Estado, type Tela } from "./telas.ts";

/** Tempo mínimo da costura, em ms. A cópia leva menos, e os meses precisam ser vistos. */
const COSTURA = 4200;
/** Tempo da tampa girando, em ms, igual ao do CSS. */
const GIRO = 1150;
const FASES: Record<Parte, string> = { copiar: "Copiando os arquivos", trocar: "Colocando tudo no lugar", atalhos: "Criando os atalhos" };

const parado = matchMedia("(prefers-reduced-motion: reduce)").matches;
const esperar = (ms: number): Promise<void> => new Promise((pronto) => setTimeout(pronto, parado ? 0 : ms));
const inicio = await ponte.inicio();
const estado: Estado = { inicio, tela: inicio.modo === "atualizar" ? "remendo" : inicio.modo === "remover" ? "remover" : "tampa", pasta: inicio.pasta, conferida: { pasta: inicio.pasta, problema: null, faltam: 0, permissao: false }, atalho: inicio.atalho, comOWindows: inicio.comOWindows, feitos: 0, falha: null, guardar: true };
const raiz = document.createElement("main");
raiz.innerHTML = lata();
document.body.append(raiz);
const dentro = raiz.querySelector<HTMLElement>("#dentro")!, papel = raiz.querySelector<HTMLElement>("#papel")!;
const achar = <T extends HTMLElement>(seletor: string): T | null => raiz.querySelector<T>(seletor);

// ---------- Desenho ----------
/** Área da janela que recebe cliques em cada posição da lata. Fora dela, o clique vai para o que está atrás. */
const FORMAS = { fechada: [[500, 350, 385]], aberta: [[640, 350, 385], [350, 366, 385]], torta: [[500, 350, 385], [612, 340, 385]] } satisfies Record<string, Circulo[]>;
let formaAtual: keyof typeof FORMAS = "fechada", recorte = 0;

/** Ajusta o recorte da janela. Durante o movimento, valem a forma antiga e a nova. */
function recortar(forma: keyof typeof FORMAS): void {
  clearTimeout(recorte);
  void ponte.recortar(forma === formaAtual ? FORMAS[forma] : [...FORMAS[formaAtual], ...FORMAS[forma]]);
  if (forma !== formaAtual) recorte = setTimeout(() => void ponte.recortar(FORMAS[forma]), GIRO + 100);
  formaAtual = forma;
}

/** Mostra uma tela e põe o foco no botão principal dela. */
function ir(tela: Tela): void {
  const antes = raiz.className;
  estado.tela = tela;
  const { classe, dentro: miolo = "", papel: folha = "" } = desenho(estado), abre = classe.includes("aberta"), estavaAberta = antes.includes("aberta");
  // A tampa gira como moeda ao abrir; se ela estava de costas, o giro começa de costas.
  const movimento = abre && !estavaAberta && antes ? ` abrindo${antes.includes("virada") ? " de-costas" : ""}` : classe.includes("virada") !== antes.includes("virada") && !estavaAberta && antes ? " virando" : "";
  raiz.className = `lata ${classe}${movimento}`;
  raiz.dataset.tela = tela;
  // Ao fechar, o que está dentro só some quando a tampa já cobriu.
  if (miolo || !estavaAberta) dentro.innerHTML = miolo;
  else void esperar(700).then(() => { if (!raiz.classList.contains("aberta")) dentro.innerHTML = ""; });
  dentro.inert = !miolo;
  papel.innerHTML = folha;
  achar<HTMLImageElement>(".frente .metal")!.src = `arte/${tela === "guardada" ? "tampa-dorme" : "tampa"}.webp`;
  achar<HTMLButtonElement>(".alca.fechar")!.disabled = tela === "costurando" || tela === "desfazendo";
  recortar(abre ? "aberta" : classe === "torta" ? "torta" : "fechada");
  const lista = achar("#novidades");
  if (lista) lista.innerHTML = ((novidades as Record<string, string[]>)[inicio.versao] ?? []).map((item) => `<li>${limpo(item)}</li>`).join("");
  achar("[data-foco]")?.focus({ preventScroll: true });
}

/** Volta ao começo: o remendo, na atualização, ou a tampa. */
const comeco = (): void => ir(inicio.modo === "atualizar" ? "remendo" : "tampa");

// ---------- Escolha da pasta ----------
let pedido = 0, espera = 0;
/** Confere a pasta do campo e atualiza a nota. Uma resposta atrasada é ignorada. */
async function conferir(): Promise<void> {
  const numero = ++pedido, resposta = await ponte.conferir(estado.pasta.trim());
  if (numero !== pedido) return;
  estado.conferida = resposta;
  mostrarNota();
}

/** Atualiza nota, cartões e botão sem refazer a tela, para não tirar o cursor do campo. */
function mostrarNota(): void {
  const linha = achar("#nota");
  if (!linha) return;
  const { texto, ruim } = nota(estado);
  linha.textContent = texto;
  linha.classList.toggle("ruim", ruim);
  achar<HTMLButtonElement>(".onde [data-a=instalar]")!.disabled = ruim;
  const letra = estado.pasta.slice(0, 2).toUpperCase();
  for (const cartao of raiz.querySelectorAll<HTMLElement>(".disco")) {
    const sim = `${cartao.dataset.a!.slice(-1)}:` === letra;
    cartao.classList.toggle("sim", sim);
    cartao.setAttribute("aria-pressed", String(sim));
  }
}

/** Troca a pasta por uma que veio de um botão, já no formato final. */
async function usar(pasta: string): Promise<void> {
  estado.pasta = pasta;
  await conferir();
  if (!estado.conferida.problema) estado.pasta = estado.conferida.pasta;
  const campo = achar<HTMLInputElement>("#pasta")!;
  campo.value = campo.title = estado.pasta;
  mostrarNota();
}

/** Pasta do Planner em um disco: a atual ou a sugerida, se forem dele; senão, uma na raiz. */
const pastaNoDisco = (letra: string): string => [inicio.pasta, inicio.sugerida].find((pasta) => pasta.toUpperCase().startsWith(`${letra}:`)) ?? `${letra}:\\Tokibi Planner`;

// ---------- Costura ----------
let meta = 0, mostrado = 0, quadro = 0, desistiu = false, conferindo = false;

/** Mostra o avanço, de 0 a 1, no número, no mês e nas forminhas. */
function avancar(valor: number): void {
  mostrado = valor;
  const feitos = Math.min(12, Math.floor(valor * 12 + 1e-6));
  achar("#quanto")!.textContent = `${Math.round(valor * 100)}%`;
  achar("#fase")!.textContent = FASES[valor < 0.76 ? "copiar" : valor < 0.9 ? "trocar" : "atalhos"];
  if (feitos === estado.feitos && valor > 0) return;
  estado.feitos = feitos;
  achar("#mes")!.textContent = mesAtual(feitos);
  raiz.querySelectorAll(".forminha").forEach((forminha, mes) => forminha.classList.toggle("ok", mes < feitos));
  raiz.querySelectorAll(".fio").forEach((fio, mes) => fio.classList.toggle("ok", mes < feitos - 1));
}

/** Leva o número mostrado até o avanço de verdade, sem passar dele. Resolve quando chega a 100%. */
function costurar(): Promise<void> {
  return new Promise((pronto) => {
    let antes = performance.now();
    const passo = (agora: number): void => {
      avancar(Math.min(meta, parado ? 1 : mostrado + (agora - antes) / COSTURA));
      antes = agora;
      if (mostrado >= 1) pronto();
      else quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
  });
}

/** Confere tudo antes de começar: pasta, espaço e Planner aberto. Um segundo clique durante a conferência é ignorado. */
async function preparar(): Promise<void> {
  if (conferindo) return;
  conferindo = true;
  await conferir();
  const ruim = estado.conferida.problema, aberto = !ruim && await ponte.aberto();
  conferindo = false;
  if (ruim) return ir("onde");
  estado.pasta = estado.conferida.pasta;
  if (aberto) return ir("aberto");
  await instalar();
}

/** Abre a lata, instala e mostra o resultado. */
async function instalar(): Promise<void> {
  Object.assign(estado, { feitos: 0, falha: null });
  meta = mostrado = 0;
  desistiu = false;
  ir("costurando");
  avancar(0);
  // A cópia começa com a tampa já fora do caminho. Até aqui, cancelar não precisa desfazer nada.
  await esperar(GIRO);
  if (desistiu) return comeco();
  const chegou = costurar();
  const fim = await new Promise<Falha | null>((pronto) => {
    const ouvir = (evento: Evento): void => {
      if (evento.tipo === "pronto") return pronto(null);
      if (evento.tipo === "falhou") return pronto(evento.falha);
      meta = Math.max(meta, evento.valor * 0.98);
      if (evento.parte !== "copiar") achar("#cancelar")!.style.visibility = "hidden";
    };
    ponte.instalar({ pasta: estado.pasta, atalho: estado.atalho, comOWindows: estado.comOWindows }, ouvir).catch((erro) => pronto({ codigo: "windows", caminho: estado.pasta, detalhe: String(erro) }));
  });
  if (fim) {
    cancelAnimationFrame(quadro);
    if (fim.codigo === "cancelado") return comeco();
    estado.falha = fim;
    return ir("falha");
  }
  meta = 1;
  await chegou;
  await esperar(650);
  ir("pronto");
}

/** Remove o Planner enquanto as peças saem das forminhas. */
async function remover(): Promise<void> {
  ir("desfazendo");
  const forminhas = [...raiz.querySelectorAll(".forminha")].reverse(), fios = [...raiz.querySelectorAll(".fio")].reverse();
  forminhas.forEach((forminha, ordem) => setTimeout(() => { forminha.classList.remove("ok"); fios[ordem]?.classList.remove("ok"); }, parado ? 0 : 150 + ordem * 110));
  const [fim] = await Promise.all([
    new Promise<Falha | null>((pronto) => {
      const ouvir = (evento: Evento): void => { if (evento.tipo !== "andamento") pronto(evento.tipo === "falhou" ? evento.falha : null); };
      ponte.remover(estado.guardar, ouvir).catch((erro) => pronto({ codigo: "windows", caminho: inicio.pasta, detalhe: String(erro) }));
    }),
    esperar(1900),
  ]);
  estado.falha = fim;
  estado.feitos = 4;
  ir(fim ? "falha" : "guardada");
}

/** Copia o erro inteiro, para a pessoa mandar a quem for ajudar. */
async function copiarErro(botao: HTMLElement): Promise<void> {
  const { codigo, caminho, detalhe } = estado.falha!, texto = `Tokibi Planner ${inicio.versao}\n${codigo}\n${caminho}\n${detalhe}`;
  const deu = await navigator.clipboard.writeText(texto).then(() => true, () => false);
  botao.textContent = deu ? "Copiado" : "Não deu para copiar";
}

// ---------- Toques ----------
const ACOES: Record<string, (botao: HTMLElement) => unknown> = {
  minimizar: ponte.minimizar,
  fechar: ponte.fechar,
  instalar: preparar,
  continuar: instalar,
  onde: () => { ir("onde"); void conferir(); },
  voltar: () => {
    // Uma pasta que não serve não fica guardada.
    if (estado.conferida.problema) { estado.pasta = inicio.pasta; void conferir().then(comeco); } else { estado.pasta = estado.conferida.pasta; comeco(); }
  },
  procurar: async () => { const pasta = await ponte.escolher(); if (pasta) await usar(pasta); },
  cancelar: (botao) => { desistiu = true; botao.textContent = "Cancelando"; (botao as HTMLButtonElement).disabled = true; void ponte.cancelar(); },
  remover,
  "abrir-planner": ponte.abrirPlanner,
  "abrir-pasta": ponte.abrirPasta,
  "copiar-erro": copiarErro,
};

raiz.addEventListener("click", (evento) => {
  const botao = (evento.target as Element).closest<HTMLElement>("[data-a]");
  if (!botao) return;
  const [acao, letra] = botao.dataset.a!.split(":");
  if (acao === "disco") void usar(pastaNoDisco(letra!));
  else void ACOES[acao!]?.(botao);
});
raiz.addEventListener("input", (evento) => {
  const campo = evento.target as HTMLInputElement;
  if (campo.id === "pasta") {
    estado.pasta = campo.value;
    clearTimeout(espera);
    espera = setTimeout(conferir, 250);
  } else if (campo.dataset.chave === "atalho") estado.atalho = campo.checked;
  else if (campo.dataset.chave === "comOWindows") estado.comOWindows = campo.checked;
  else if (campo.dataset.chave === "guardar") {
    estado.guardar = campo.checked;
    achar("#destino")!.textContent = destino(campo.checked);
    achar("#remover")!.textContent = campo.checked ? "Remover" : "Apagar tudo";
  }
});
addEventListener("keydown", (evento) => {
  if (evento.key === "Enter" && (evento.target as HTMLElement).id === "pasta") achar<HTMLButtonElement>(".onde [data-a=instalar]")!.click();
  else if (evento.key === "Escape" && (estado.tela === "onde" || estado.tela === "aberto")) ACOES.voltar!(raiz);
  // Atalhos do navegador que recarregariam a página no meio da instalação.
  else if (evento.key === "F5" || (evento.ctrlKey && evento.key.toLowerCase() === "r")) evento.preventDefault();
});
// A roda do mouse rola a fila de discos, que é horizontal.
raiz.addEventListener("wheel", (evento) => { const fila = (evento.target as Element).closest(".discos"); if (fila) fila.scrollLeft += evento.deltaY; }, { passive: true });
// A lata inteira serve de barra de título.
raiz.addEventListener("mousedown", (evento) => { if (evento.button === 0 && !(evento.target as Element).closest("button, input, label, code")) void ponte.arrastar(); });
addEventListener("contextmenu", (evento) => { if ((evento.target as HTMLElement).id !== "pasta") evento.preventDefault(); });

if (inicio.modo !== "remover") await conferir();
// Entra com as imagens prontas, para a lata não aparecer aos pedaços.
ir(estado.tela);
await Promise.allSettled([document.fonts.ready, ...[...raiz.querySelectorAll("img")].map((imagem) => imagem.decode())]);
await ponte.pronta();
