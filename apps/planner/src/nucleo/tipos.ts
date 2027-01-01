/** Formatos de tudo que o Planner guarda. Um arquivo só, `Caderno`, contém o ano inteiro. */

/** Cor de uma linha. Cada nome tem um botão e um novelo em `public/arte/pecas`. */
export type Cor = "ambar" | "coral" | "agua" | "violeta" | "folha" | "rio" | "creme";
/** Parte do dia em que a tarefa fica pendurada. */
export type Periodo = "manha" | "tarde" | "noite";
/** Linha de evolução do companheiro, igual à do Tokibi Desktop. */
export type LinhaDoPet = "arteiro" | "canoeiro" | "noturno" | "lendario" | "mateiro";
/** De quanto em quanto tempo uma tarefa volta. */
export type Repete = "diaria" | "uteis" | "semanal";
/** Como foi o dia, do pior (1) ao melhor (5). */
export type Humor = 1 | 2 | 3 | 4 | 5;

/** Base de todo registro. `mudouEm` (ms) decide qual versão vale ao juntar dois aparelhos; `apagado` guarda a exclusão para ela também viajar. */
export interface Registro { id: string; mudouEm: number; apagado?: true }

/** Uma tarefa. `dia` é AAAA-MM-DD no calendário local, ou `null` em "Algum dia". */
export interface Tarefa extends Registro {
  titulo: string;
  dia: string | null;
  periodo: Periodo;
  /** Horário opcional, HH:MM. Só tarefas com horário geram lembrete. */
  hora?: string;
  /** Identificador da linha a que ela pertence. */
  linha?: string;
  /** Instante em que foi concluída, em ms. */
  feita?: number;
  /** Presente só no molde de uma repetição. O molde não aparece no varal. */
  repete?: Repete;
  /** Molde que criou esta tarefa. */
  serie?: string;
}

/** Um passo de uma linha. */
export interface Passo { id: string; texto: string; feito?: true }

/** Área da vida ou objetivo, com cor própria. */
export interface Linha extends Registro { nome: string; cor: Cor; passos: Passo[] }

/** Um dia costurado. `id` é a data. `linhas` vai da mais usada para a menos usada. */
export interface Dia extends Registro { humor: Humor; frase: string; linhas: string[]; pet: LinhaDoPet }

/** Carta lacrada para o fim do ano. `id` é o ano. */
export interface Carta extends Registro { texto: string; abreEm: string }

/** Quem usa e como prefere. */
export interface Perfil extends Registro { nome: string; pet: LinhaDoPet; cena: string; lembretes: boolean; vibrar: boolean }

/** O arquivo inteiro. */
export interface Caderno {
  versao: 1;
  perfil: Perfil | null;
  tarefas: Record<string, Tarefa>;
  linhas: Record<string, Linha>;
  dias: Record<string, Dia>;
  cartas: Record<string, Carta>;
}
