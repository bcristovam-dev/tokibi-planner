/** O companheiro no Planner. As linhas, as formas e os níveis são os do Tokibi Desktop; aqui um dia costurado vale um nível. */
import type { Dia, LinhaDoPet } from "./tipos.ts";

/** Uma forma: `id` é a pasta das animações e `retrato`, o arquivo em `arte/formas`. `tamanho` e `chao` põem todas na mesma escala, com os pés no mesmo lugar. */
export interface Forma { id: string; retrato: string; nome: string; nivel: number; tamanho: number; chao: number }
/** Uma linha de evolução com as falas dela. */
export interface LinhaDeEvolucao { id: LinhaDoPet; nome: string; cor: string; sobre: string; formas: readonly Forma[]; falas: readonly string[] }

/** Dias costurados que cada forma pede. Cinco linhas de 40 dias cabem em um ano, com 165 de folga. */
export const NIVEIS = [0, 1, 10, 25, 40] as const;

/** Unidades que cabem no quadro e altura do chão, em % do quadro, de cada pasta. Vêm dos `.json` das sheets do Tokibi Desktop. */
const MEDIDAS: Readonly<Record<string, readonly [unidades: number, chao: number]>> = { arteiro: [140, 87], boitata: [192, 90], boto: [180, 83], brotinho: [148, 89], canoeiro: [148, 87], cochilo: [148, 87], corujao: [172, 85], curupira: [228, 90], fagulha: [132, 88], labareda: [180, 86], lendario: [152, 90], "mata-fechada": [156, 89], mateiro: [168, 87], matinta: [180, 93], noturno: [152, 85], "ovo-da-mata": [132, 88], "ovo-da-noite": [132, 88], "ovo-dagua": [132, 88], "ovo-de-brasa": [132, 88], "ovo-pintado": [132, 87], pingo: [148, 89], "pinta-o-sete": [188, 91], pororoca: [184, 87], rabisco: [132, 91], saci: [196, 92] };

/** Monta uma linha. @param id Linha. @param nome Nome. @param cor Cor de destaque. @param sobre Uma frase sobre ela. @param formas Pasta, retrato e nome de cada forma. @param falas O que ela diz no Planner. */
const linha = (id: LinhaDoPet, nome: string, cor: string, sobre: string, formas: readonly (readonly [string, string, string])[], falas: readonly string[]): LinhaDeEvolucao =>
  ({ id, nome, cor, sobre, falas, formas: formas.map(([pasta, retrato, titulo], indice) => ({ id: pasta, retrato, nome: titulo, nivel: NIVEIS[indice]!, tamanho: MEDIDAS[pasta]![0] / 140, chao: MEDIDAS[pasta]![1] })) });

export const LINHAS_DO_PET: readonly LinhaDeEvolucao[] = [
  linha("arteiro", "Arteiro", "#ffc23f", "Bagunça, tinta e vento. Termina em Saci.", [["ovo-pintado", "ovo-arteiro", "Ovo pintado"], ["rabisco", "rabisco", "Rabisco"], ["arteiro", "arteiro", "Arteiro"], ["pinta-o-sete", "pintaosete", "Pinta-o-Sete"], ["saci", "saci", "Saci"]], ["Não fui eu que embolei a linha. Foi o rabo.", "Posso pintar esse botão?", "Aquela tarefa ali já tava torta quando eu cheguei."]),
  linha("canoeiro", "Canoeiro", "#5fdccf", "Rio calmo e lanterna acesa. Termina em Boto.", [["ovo-dagua", "ovo-canoeiro", "Ovo d’água"], ["pingo", "pingo", "Pingo"], ["canoeiro", "canoeiro", "Canoeiro"], ["pororoca", "pororoca", "Pororoca"], ["boto", "boto", "Boto"]], ["Uma remada de cada vez.", "Rio calmo é o melhor lugar pra pensar.", "A lanterna tá acesa. Qual vem primeiro?"]),
  linha("noturno", "Noturno", "#c3a4ff", "Acorda quando escurece. Termina em Matinta.", [["ovo-da-noite", "ovo-noturno", "Ovo da noite"], ["cochilo", "cochilo", "Cochilo"], ["noturno", "noturno", "Noturno"], ["corujao", "corujao", "Corujão"], ["matinta", "matinta", "Matinta"]], ["Deixa a mais difícil pra quando a casa ficar quieta.", "Tô acordado. É que eu pisco devagar.", "De noite eu enxergo tudo."]),
  linha("lendario", "Lendário", "#ff9b4a", "Fogo que não queima. Termina em Boitatá.", [["ovo-de-brasa", "ovo-lendario", "Ovo de brasa"], ["fagulha", "fagulha", "Fagulha"], ["lendario", "lendario", "Lendário"], ["labareda", "labareda", "Labareda"], ["boitata", "boitata", "Boitatá"]], ["Uma tarefa de cada vez. O fogo não apaga.", "É pequeno, mas é meu.", "Bora esquentar esse dia."]),
  linha("mateiro", "Mateiro", "#b7e35e", "Conhece todos os atalhos. Termina em Curupira.", [["ovo-da-mata", "ovo-mateiro", "Ovo da mata"], ["brotinho", "brotinho", "Brotinho"], ["mateiro", "mateiro", "Mateiro"], ["mata-fechada", "matafechada", "Mata-Fechada"], ["curupira", "curupira", "Curupira"]], ["Conheço um atalho por aqui.", "Se você se perder, é só me seguir.", "O que se rega um pouco todo dia cresce."]),
];

/** Linha pelo nome. @param id Linha. */
export const linhaDoPet = (id: LinhaDoPet): LinhaDeEvolucao => LINHAS_DO_PET.find((uma) => uma.id === id) ?? LINHAS_DO_PET[0]!;
/** Nível de uma linha: quantos dias foram costurados com ela. @param dias Dias do caderno. @param id Linha. */
export const nivelDe = (dias: Record<string, Dia>, id: LinhaDoPet): number => Object.values(dias).filter((dia) => !dia.apagado && dia.pet === id).length;
/** Forma em um nível. @param id Linha. @param nivel Dias costurados. */
export const formaEm = (id: LinhaDoPet, nivel: number): Forma => linhaDoPet(id).formas.findLast((forma) => nivel >= forma.nivel)!;
/** Próxima forma, ou `undefined` na última. @param id Linha. @param nivel Dias costurados. */
export const proximaForma = (id: LinhaDoPet, nivel: number): Forma | undefined => linhaDoPet(id).formas.find((forma) => forma.nivel > nivel);

/** Gestos que a tela pede. */
export type Gesto = "parado" | "festa" | "carinho" | "sono" | "foco" | "espera" | "mal" | "fraco" | "andar" | "nascer";
/** Animação de cada gesto, com a versão do ovo, que ainda não tem braços. */
const GESTOS: Record<Gesto, readonly [pet: string, ovo: string]> = { parado: ["parado", "parado"], festa: ["comemorando", "balancar"], carinho: ["carinho", "carinho"], sono: ["dormir", "parado"], foco: ["modo-foco", "acordado"], espera: ["esperando", "acordado"], mal: ["deu-erro", "deu-erro"], fraco: ["fraquinho", "pegou-chuva"], andar: ["andar-direita", "balancar"], nascer: ["comemorando", "nascendo"] };
/** Endereço da animação. @param forma Forma. @param gesto Gesto. */
export const animacao = (forma: Forma, gesto: Gesto): string => `arte/pets/${forma.id}/${GESTOS[gesto][forma.nivel === 0 ? 1 : 0]}.webp`;
