/** Pedaços que várias telas usam. */
import { tarefasDe, sobras, vivos } from "../nucleo/caderno.ts";
import { curta, entre, montar, partes } from "../nucleo/datas.ts";
import { animacao, formaEm, linhaDoPet, nivelDe, type Forma, type Gesto } from "../nucleo/pets.ts";
import type { Caderno, Cor, Dia, Tarefa } from "../nucleo/tipos.ts";
import { e } from "../interface/morfo.ts";
import type { Estado } from "../interface/estado.ts";

export const NOME_DO_PERIODO = { manha: "Manhã", tarde: "Tarde", noite: "Noite" } as const;
/** Traços dos ícones, em uma caixa de 24. */
const TRACOS = { certo: "M5 12.5l4.5 4.5L19 7.5", antes: "M15 5l-7 7 7 7", depois: "M9 5l7 7-7 7", fechar: "M6 6l12 12M18 6L6 18", volta: "M4 12a8 8 0 1 1 2.5 5.8M4 12V7M4 12h5", relogio: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18", repete: "M4 11a7 7 0 0 1 12-4l3 3M19 5v5h-5M20 13a7 7 0 0 1-12 4l-3-3M5 19v-5h5", lixo: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13", ajustes: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4v6M9 14v6", minimizar: "M6 12h12", ampliar: "M6 6h12v12H6z", lapis: "M5 19l1-4L16 5l3 3L9 18z" } as const;
/** Ícone decorativo. @param nome Qual. */
export const icone = (nome: keyof typeof TRACOS): string => `<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="${TRACOS[nome]}"/></svg>`;
/** Peça de feltro decorativa. @param nome Arquivo. @param classe Classe. */
export const peca = (nome: string, classe = ""): string => `<img class="${classe}" src="arte/pecas/${nome}.webp" alt="" draggable="false">`;
/** Cor de uma linha, mesmo depois de apagada: o ano costurado não muda. @param caderno Caderno. @param id Linha. */
export const corDe = (caderno: Caderno, id: string | undefined): Cor => (id && caderno.linhas[id]?.cor) || "creme";
/** Forma atual do companheiro. @param caderno Caderno. */
export function formaAtual(caderno: Caderno): Forma { const pet = caderno.perfil?.pet ?? "arteiro"; return formaEm(pet, nivelDe(caderno.dias, pet)); }
/** Diz se a pessoa pediu ao sistema para remover animações. */
const semAnimacao = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Companheiro animado, ou o retrato parado para quem removeu as animações. @param forma Forma. @param gesto Gesto. @param classe Classe. */
export const bichinho = (forma: Forma, gesto: Gesto, classe = "bicho"): string => `<img class="${classe}" style="--tamanho:${semAnimacao() ? 0.72 : forma.tamanho.toFixed(3)};--chao:${semAnimacao() ? 96 : forma.chao}%" src="${semAnimacao() ? `arte/formas/${forma.retrato}.webp` : animacao(forma, gesto)}" alt="${e(forma.nome)}" draggable="false">`;

/** Botão costurado, com a linha em X na cor da segunda linha do dia. @param caderno Caderno. @param dia Dia costurado. */
export function botaoDoDia(caderno: Caderno, dia: Dia): string {
  const [primeira, segunda] = dia.linhas.map((id) => corDe(caderno, id));
  return `${peca(`botao-${primeira ?? "creme"}`, "botao-arte")}<svg class="xis" viewBox="0 0 100 100" aria-hidden="true"><path class="linha-${segunda ?? (primeira ? "creme" : "coral")}" d="M37 33L59 55M59 33L37 55"/></svg>`;
}

/** Quanto falta para o ano da trilha começar. @param estado Tela. */
export function ateVirar({ relogio }: Estado): string {
  const minutos = Math.max(1, Math.ceil((24 - relogio) * 60)), horas = Math.floor(minutos / 60), resto = minutos % 60;
  return horas ? `${horas} h${resto ? ` ${String(resto).padStart(2, "0")}` : ""}` : `${resto} min`;
}
/** Diz se é 31 de dezembro. @param iso Data. */
export const vespera = (iso: string): boolean => iso.endsWith("-12-31");

/** O que o companheiro diz e faz agora. @param estado Tela. */
export function falaDoPet(estado: Estado): { texto: string; gesto: Gesto; acao?: [rotulo: string, acao: string] } {
  const { caderno, hoje, dia, relogio, toques } = estado, lista = tarefasDe(caderno, dia), feitas = lista.filter((uma) => uma.feita).length, velhas = sobras(caderno, hoje).length;
  const costurado = caderno.dias[dia] && !caderno.dias[dia]!.apagado, ovo = formaAtual(caderno).nivel === 0, pet = linhaDoPet(caderno.perfil?.pet ?? "arteiro");
  if (toques) return { texto: ovo ? ["Tum tum!", "Crec… tá quentinho aqui.", "Tum… tum…"][toques % 3]! : pet.falas[toques % pet.falas.length]!, gesto: "carinho" };
  if (dia > hoje) return { texto: lista.length ? `${maisDe(lista.length, "tarefa pendurada", "tarefas penduradas")} para ${curta(dia, hoje)}.` : `Nada para ${curta(dia, hoje)} ainda.`, gesto: "parado" };
  if (costurado) return { texto: dia === hoje ? "Dia costurado. Agora é descansar." : "Esse dia já está na trilha.", gesto: "sono", acao: ["Ver na trilha", "tela:ano"] };
  if (velhas && dia === hoje) return { texto: `${velhas === 1 ? "Uma tarefa ficou" : `${velhas} tarefas ficaram`} de outro dia.`, gesto: "espera", acao: ["Resolver", "folha:sobras"] };
  if (lista.length && feitas === lista.length) return { texto: "Varal vazio! Bora costurar esse dia?", gesto: "festa", acao: ["Costurar o dia", `costurar:${dia}`] };
  if (vespera(hoje) && dia === hoje && ovo) return { texto: "Costure o dia de hoje e eu nasço ainda em " + partes(hoje)[0] + ".", gesto: "parado", acao: ["Costurar o dia", `costurar:${dia}`] };
  if (relogio >= 18 || dia < hoje) return { texto: feitas ? `${maisDe(feitas, "tarefa recolhida", "tarefas recolhidas")}. Quando quiser, a gente fecha.` : "Dia parado também vira botão.", gesto: "parado", acao: ["Costurar o dia", `costurar:${dia}`] };
  if (!lista.length) return { texto: "Varal livre. O que a gente pendura?", gesto: "espera", acao: ["Pendurar tarefa", "nova"] };
  return { texto: ovo ? "Tum… tum…" : pet.falas[entre(montar(2026, 1, 1), hoje) % pet.falas.length]!, gesto: relogio < 6 ? "sono" : "parado" };
}
/** Número com a palavra certa. @param quantos Número. @param uma Singular. @param varias Plural. */
export const maisDe = (quantos: number, uma: string, varias: string): string => `${quantos} ${quantos === 1 ? uma : varias}`;
/** Linhas que ainda existem, na ordem em que foram criadas. @param caderno Caderno. */
export const linhasVivas = (caderno: Caderno) => vivos(caderno.linhas).sort((a, b) => a.id.localeCompare(b.id));
/** Tarefa em uma lista, com o botão de concluir. @param estado Tela. @param uma Tarefa. */
export const linhaDeTarefa = (estado: Estado, uma: Tarefa): string => `<li data-chave="${e(uma.id)}" class="item cor-${corDe(estado.caderno, uma.linha)}${uma.feita ? " feita" : ""}">
  <button class="marca" data-a="feita:${e(uma.id)}" aria-pressed="${Boolean(uma.feita)}" aria-label="${uma.feita ? "Reabrir" : "Concluir"} ${e(uma.titulo)}">${uma.feita ? icone("certo") : ""}</button>
  <button class="item-titulo" data-a="editar:${e(uma.id)}"><span>${e(uma.titulo)}</span><small>${uma.hora ? e(uma.hora) : NOME_DO_PERIODO[uma.periodo]}${uma.serie ? " · repete" : ""}</small></button></li>`;
