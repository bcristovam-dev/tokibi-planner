/** O desenho de cada momento da lata. Aqui só se monta HTML; quem decide o que mostrar é `main.ts`. */
import type { Conferencia, Disco, Falha, Inicio } from "./ponte.ts";

export type Tela = "tampa" | "onde" | "costurando" | "pronto" | "remendo" | "aberto" | "falha" | "remover" | "desfazendo" | "guardada";
/** Tudo que as telas mostram. */
export interface Estado {
  inicio: Inicio;
  tela: Tela;
  /** Caminho no campo, que pode estar sendo digitado. */
  pasta: string;
  /** Última resposta sobre a pasta. */
  conferida: Conferencia;
  atalho: boolean;
  comOWindows: boolean;
  /** Meses já costurados, de 0 a 12. */
  feitos: number;
  falha: Falha | null;
  guardar: boolean;
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
/** Peça que enche a forminha de cada mês. */
const PECAS = ["sol", "botao-violeta", "botao-folha", "botao-agua", "botao-coral", "estrela", "botao-rio", "nuvem", "botao-ambar", "lua", "botao-creme", "envelope"];
const OVOS = ["ovo-noturno", "ovo-canoeiro", "ovo-arteiro", "ovo-lendario", "ovo-mateiro"];

/** Troca os sinais do HTML, para um caminho ou erro nunca virar código. */
export const limpo = (texto: string): string => texto.replace(/[&<>"']/g, (sinal) => `&#${sinal.charCodeAt(0)};`);
/** Tamanho em MB ou GB, como o Explorador mostra. */
export const tamanho = (bytes: number): string => bytes >= 2 ** 30 ? `${(bytes / 2 ** 30).toLocaleString("pt-BR", { maximumFractionDigits: bytes < 10 * 2 ** 30 ? 1 : 0 })} GB` : `${Math.max(1, Math.ceil(bytes / 2 ** 20))} MB`;
/** Caminho que cabe em uma linha: um longo perde o meio, e o começo e o fim continuam à vista. */
const curto = (caminho: string, limite = 58): string => caminho.length <= limite ? caminho : `${caminho.slice(0, 18)}…${caminho.slice(19 - limite)}`;
const imagem = (nome: string, classe = "", dizer = ""): string => `<img src="arte/${nome}.webp" alt="${dizer}"${classe && ` class="${classe}"`} draggable="false">`;
const botao = (acao: string, texto: string, classe = "forte", extra = ""): string => `<button class="${classe === "linha" ? classe : `bt ${classe}`}" data-a="${acao}"${extra}>${texto}</button>`;
const chave = (nome: string, ligada: boolean): string => `<input class="chave" type="checkbox" data-chave="${nome}"${ligada ? " checked" : ""}>`;

// ---------- A lata ----------
/** Posição da forminha de um mês em volta da lata, com o ângulo em radianos. */
function lugar(mes: number): [x: number, y: number, giro: number] {
  const giro = (mes / 12) * Math.PI * 2 - Math.PI / 2 + Math.PI / 12;
  return [350 + Math.cos(giro) * 231, 350 + Math.sin(giro) * 231, giro];
}

/**
 * Doze forminhas ligadas por uma linha.
 *
 * @param feitos Meses já cheios.
 * @param quebrada Mostra a linha arrebentada depois do último mês cheio.
 */
function anel(feitos: number, quebrada = false): string {
  const fios = MESES.slice(1).map((_, mes) => {
    const [x, y] = lugar(mes), [ateX, ateY] = lugar(mes + 1);
    return `<path class="fio${mes < feitos - 1 ? " ok" : ""}" d="M${x.toFixed(1)} ${y.toFixed(1)}A238 238 0 0 1 ${ateX.toFixed(1)} ${ateY.toFixed(1)}"/>`;
  }).join("");
  const [x, y, giro] = lugar(Math.max(0, feitos - 1));
  const ponta = quebrada ? `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(giro * 180 / Math.PI - 15).toFixed(1)})"><path class="fio ok" d="M0 0q-26 22 -58 24"/><path class="desfiado" d="M-58 24l-15 -7m15 7l-17 2m17 -2l-13 11"/></g>` : "";
  const forminhas = MESES.map((nome, mes) => {
    const [x, y] = lugar(mes);
    return `<div class="forminha${mes < feitos ? " ok" : ""}" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px">${imagem("forminha", "papel")}<b>${nome.slice(0, 3)}</b>${imagem(PECAS[mes]!, "peca")}</div>`;
  }).join("");
  return `<div class="anel" aria-hidden="true"><svg viewBox="0 0 700 700">${fios}${ponta}</svg>${forminhas}</div>`;
}

/** Faixa de papel por cima da tampa. `alto` é onde ela começa, e `altura` quanto ocupa. */
function faixa(dentro: string, alto: number, altura: number): string {
  const onda = (y: number): string => `M20 ${y}Q350 ${y + 26} 680 ${y}`, papel = `M20 ${alto - 10}Q350 ${alto + 16} 680 ${alto - 10}V${alto + altura - 10}Q350 ${alto + altura + 16} 20 ${alto + altura - 10}Z`;
  return `<div class="faixa"><svg viewBox="0 0 700 700" aria-hidden="true"><path d="${papel}" fill="#2a1030" opacity=".35" transform="translate(0 6)"/><path d="${papel}" fill="#fff1d6"/><g class="costura"><path d="${onda(alto)}"/><path d="${onda(alto + altura - 20)}"/></g></svg><div class="dentro" style="top:${alto + 20}px">${dentro}</div></div>`;
}

/** As partes da lata que ficam de uma tela para outra, para o movimento entre elas ser contínuo. */
export const lata = (): string => `
<div class="base"><div class="sombra"></div>${imagem("lata", "metal")}<div id="dentro"></div></div>
<div class="tampa"><div class="frente"><div class="sombra"></div>${imagem("tampa", "metal", "Tampa da lata: Tokibi Planner, 365 dias sortidos")}</div><div class="costas"><div class="sombra"></div>${imagem("verso", "metal")}</div></div>
<div id="papel"></div>
<button class="alca minimizar" data-a="minimizar" aria-label="Minimizar">${imagem("botao-creme")}<svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="21" r="9.5" fill="#fbeccb"/><path d="M16 22H28" stroke="#5b2452"/></svg></button>
<button class="alca fechar" data-a="fechar" aria-label="Fechar o instalador">${imagem("botao-coral")}<svg viewBox="0 0 44 44" aria-hidden="true"><path d="M16 16L28 28M28 16L16 28" stroke="#fff6e0"/></svg></button>`;

// ---------- Textos que dependem da situação ----------
/** Nota sobre a pasta. `digitando` evita trocar o que a pessoa ainda escreve. */
export function nota({ inicio, pasta, conferida }: Estado): { texto: string; ruim: boolean } {
  if (conferida.problema === "pasta") return { texto: "Escolha uma pasta dentro de um disco.", ruim: true };
  if (conferida.problema === "espaco") return { texto: `Não cabe: faltam ${tamanho(conferida.faltam)} neste disco.`, ruim: true };
  const onde = conferida.pasta === pasta ? `Ocupa ${tamanho(inicio.ocupa)}.` : `Vai para ${curto(conferida.pasta, 36)}.`;
  return { texto: conferida.permissao ? (conferida.pasta === pasta ? "O Windows vai pedir permissão de administrador." : `${onde} Pede administrador.`) : `${onde} Não pede senha.`, ruim: false };
}

/** Explicação e botão principal de cada falha. */
function explicar(falha: Falha): { texto: string; lugar: string; botao: string } {
  const de = (texto: string, lugar = falha.caminho, rotulo = "Dar um nó e tentar de novo") => ({ texto, lugar, botao: rotulo });
  switch (falha.codigo) {
    case "negado": return de("O Windows não deixou mexer aqui:");
    case "preso": return de("Outro programa está usando este arquivo:");
    case "espaco": return de("O disco ficou sem espaço para a lata:");
    case "pacote": return de("O instalador chegou amassado. Baixe de novo e tente outra vez.", "");
    case "pasta": return de("Esta pasta não serve:");
    case "aberto": return de("O Planner não fechou. Clique com o botão direito no ícone ao lado do relógio, escolha Sair e volte aqui.", "");
    case "permissao": return de("Esta pasta pede permissão de administrador, e ela não foi dada.", falha.caminho, "Pedir de novo");
    case "conta": return de("O Planner já está na pasta, mas faltou o atalho. Tente de novo para terminar.", "");
    default: return de("O Windows devolveu um erro:", falha.detalhe.slice(0, 120));
  }
}

// ---------- Telas ----------
/** Uma tela: classe da lata, o que vai dentro dela e o que vai por cima. */
export interface Desenho { classe: string; dentro?: string; papel?: string }

/** Cartão de um disco. */
function disco({ letra, nome, livre, total }: Disco, escolhido: boolean): string {
  return `<button class="disco${escolhido ? " sim" : ""}" data-a="disco:${letra}" aria-pressed="${escolhido}" style="--uso:${total ? Math.round((1 - livre / total) * 100) : 0}%"><b>${letra}: ${limpo(nome)}</b><span>${tamanho(livre)} livres</span><i></i></button>`;
}

const TELAS: Record<Tela, (estado: Estado) => Desenho> = {
  tampa: ({ inicio, conferida }) => ({
    classe: "",
    papel: faixa(`<p class="vai" title="${limpo(conferida.pasta)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18z" fill="#ffb940" stroke="#5b2452" stroke-width="1.6" stroke-linejoin="round"/></svg><span>Vai para ${limpo(curto(conferida.pasta))}</span></p><div class="lado">${botao("instalar", inicio.versaoAnterior === null ? "Instalar" : "Instalar de novo", "forte", " data-foco")}${botao("onde", "Escolher a pasta", "leve")}</div><p class="miudo">Ocupa ${tamanho(inicio.ocupa)}. ${conferida.permissao ? "O Windows vai pedir permissão." : "Não precisa criar conta."}</p>`, 392, 152),
  }),
  onde: (estado) => {
    const { inicio, pasta, atalho, comOWindows } = estado, { texto, ruim } = nota(estado);
    return {
      classe: "virada",
      papel: `<div class="onde"><h1>Onde instalar?</h1><div class="discos${inicio.discos.length > 3 ? " muitos" : ""}">${inicio.discos.map((cada) => disco(cada, pasta.slice(0, 2).toUpperCase() === `${cada.letra}:`)).join("")}</div>
<label for="pasta">Pasta</label><div class="campo"><input id="pasta" spellcheck="false" autocomplete="off" value="${limpo(pasta)}" title="${limpo(pasta)}" aria-describedby="nota">${botao("procurar", "Procurar", "leve baixo")}</div>
<p id="nota" role="status"${ruim ? ` class="ruim"` : ""}>${limpo(texto)}</p>
<label class="opcao"><span>Atalho na área de trabalho</span>${chave("atalho", atalho)}</label><label class="opcao"><span>Abrir junto com o Windows</span>${chave("comOWindows", comOWindows)}</label>
<p class="aviso-da-lata">Contém ovo. Não contém biscoito.</p><div class="lado pontas">${botao("voltar", "Voltar", "leve")}${botao("instalar", "Instalar aqui", "forte", ` data-foco${ruim ? " disabled" : ""}`)}</div></div>`,
    };
  },
  costurando: ({ feitos }) => ({
    classe: "aberta gira",
    dentro: `${anel(feitos)}<div class="meio">${imagem("novelo-coral", "novelo")}<strong class="quanto" id="quanto">0%</strong><h1 class="mes" id="mes" role="status">Abrindo a lata</h1><p id="fase">Copiando os arquivos</p>${botao("cancelar", "Cancelar", "linha", ` id="cancelar"`)}</div>`,
  }),
  pronto: ({ inicio }) => ({
    classe: "aberta",
    dentro: `${anel(12)}<div class="meio"><div class="ovos">${OVOS.map((ovo) => imagem(ovo)).join("")}</div>${inicio.modo === "atualizar" ? `<h1>Remendo pronto!</h1><p>Seu caderno está do jeito que você deixou.</p>` : `<h1 class="grande">2027, na lata!</h1><p>Não tem biscoito, mas tem ovo. Um deles vai crescer com você.</p>`}${botao("abrir-planner", "Abrir o Planner", "forte", " data-foco")}${botao("abrir-pasta", "Abrir a pasta", "linha")}</div>`,
  }),
  remendo: ({ inicio, conferida }) => ({
    classe: "",
    papel: `<div class="remendo"><svg viewBox="0 0 496 234" aria-hidden="true"><defs><pattern id="feltro" width="150" height="150" patternUnits="userSpaceOnUse"><image href="arte/feltro.webp" width="150" height="150"/></pattern></defs><rect x="6" y="6" width="484" height="222" rx="22" fill="#ffdc9c"/><rect class="trama" x="6" y="6" width="484" height="222" rx="22" fill="url(#feltro)"/><g class="pontos">${Array.from({ length: 17 }, (_, ponto) => `<path d="M${18 + ponto * 28} 1l12 15M${18 + ponto * 28} 218l12 15"/>`).join("")}${Array.from({ length: 7 }, (_, ponto) => `<path d="M1 ${(26 + ponto * 28.3).toFixed(1)}l15 12M480 ${(26 + ponto * 28.3).toFixed(1)}l15 12"/>`).join("")}</g></svg><div><h1>Chegou um remendo</h1><p><b>Da versão ${limpo(inicio.versaoAnterior ?? "")} para a ${limpo(inicio.versao)}</b></p><ul id="novidades"></ul><p>Seu caderno fica como está.${conferida.permissao ? " O Windows vai pedir permissão." : ""}</p><div class="lado">${botao("instalar", "Costurar o remendo", "forte", " data-foco")}${botao("fechar", "Agora não", "linha")}</div></div></div>`,
  }),
  aberto: () => ({
    classe: "torta",
    dentro: `<div class="escuro"></div>${[1, 2, 3].map((par) => `<div class="olhos par-${par}" aria-hidden="true"><i></i><i></i></div>`).join("")}`,
    papel: `<div class="bilhete"><h1>Tem gente na lata</h1><p>O Planner está aberto e precisa fechar por um instante. O que você escreveu já está guardado.</p><div class="lado">${botao("continuar", "Fechar e continuar", "forte", " data-foco")}${botao("voltar", "Agora não", "linha")}</div></div>`,
  }),
  falha: ({ falha, feitos, inicio }) => {
    const { texto, lugar, botao: rotulo } = explicar(falha!), removendo = inicio.modo === "remover";
    return {
      classe: "aberta",
      dentro: `${anel(Math.min(11, Math.max(2, feitos)), true)}<div class="meio folgado"><h1>A linha arrebentou</h1><p>${limpo(texto)}</p>${lugar ? `<code title="${limpo(lugar)}">${limpo(lugar === falha!.caminho ? curto(lugar, 76) : lugar)}</code>` : ""}${removendo || falha!.codigo === "conta" ? "" : `<p><b>Nada mudou no seu PC.</b></p>`}${botao(removendo ? "remover" : "continuar", rotulo, "forte", " data-foco")}<div class="lado">${removendo ? "" : botao("onde", "Mudar a pasta", "linha")}${botao("copiar-erro", "Copiar o erro", "linha")}</div></div>`,
    };
  },
  remover: ({ guardar }) => ({
    classe: "aberta",
    dentro: `${anel(12)}<div class="meio justo">${imagem("cochilo", "dorminhoco", "Cochilo dormindo")}<h1>Fechar a lata?</h1><p>O Planner sai deste computador.</p><label class="opcao"><span>Guardar meu caderno<small id="destino">${destino(guardar)}</small></span>${chave("guardar", guardar)}</label><div class="lado">${botao("remover", guardar ? "Remover" : "Apagar tudo", "perigo", ` id="remover"`)}${botao("fechar", "Ficar", "leve", " data-foco")}</div></div>`,
  }),
  desfazendo: () => ({ classe: "aberta gira ao-contrario", dentro: `${anel(12)}<div class="meio">${imagem("novelo-coral", "novelo")}<h1 class="mes" role="status">Guardando as peças</h1><p>Falta pouco para fechar a lata.</p></div>` }),
  guardada: ({ guardar }) => ({ classe: "", papel: faixa(`<h1>Lata guardada. Até logo!</h1><p><b>${guardar ? "Seu caderno ficou neste computador." : "O caderno saiu junto, como você pediu."}</b></p>${botao("fechar", "Fechar", "linha", " data-foco")}`, 396, 148) }),
};

/** O que acontece com o caderno na remoção. */
export const destino = (guardar: boolean): string => guardar ? "Se você voltar, tudo segue costurado" : "Páginas e ovo somem para sempre";
/** Desenha a tela atual. */
export const desenho = (estado: Estado): Desenho => TELAS[estado.tela](estado);
/** Mês que está sendo costurado. */
export const mesAtual = (feitos: number): string => feitos >= 12 ? "Ano costurado" : `Costurando ${MESES[feitos]!}`;
