/** O que a tela sabe além do caderno. */
import type { Caderno, Humor, LinhaDoPet, Periodo, Repete } from "../nucleo/tipos.ts";
import type { Gesto } from "../nucleo/pets.ts";
import type { Achado, Aparelho, ConviteLido, EstadoDoPc, Outro } from "./plataforma.ts";

export type Tela = "virada" | "hoje" | "semana" | "ano" | "linhas" | "pet" | "costura";
/** Campos de uma tarefa enquanto é escrita. Os que ficam `undefined` seguem o que o texto disser. */
export interface Rascunho { id?: string; texto: string; dia?: string | null; periodo?: Periodo; hora?: string; linha?: string; repete?: Repete | "nunca" }
/** Painel que sobe por cima da tela. */
export type Folha =
  | { tipo: "tarefa"; rascunho: Rascunho }
  | { tipo: "dia"; dia: string | null }
  | { tipo: "sobras" } | { tipo: "cesto" } | { tipo: "ajustes" }
  | { tipo: "linha"; id?: string }
  | { tipo: "carta" }
  | { tipo: "ovo" }
  | { tipo: "celular" } | { tipo: "computador" };
/** Passos da abertura. */
export interface Virada { passo: 0 | 1 | 2; pet: LinhaDoPet; nome: string; linhas: string[]; carta: string }
/** Fechamento de um dia. `pronto` mostra a festa. */
export interface Costura { dia: string; humor: Humor; frase: string; pronto?: { nasceu: boolean; evoluiu: boolean } }

/** Conexão com o outro aparelho. */
export interface Conexao {
  /** Windows: situação lida do app. */
  pc: EstadoDoPc | null;
  /** Windows: código à mostra. `qr` é o desenho pronto. */
  convite: { codigo: string; qr: string } | null;
  /** Celular: computador pareado. */
  pareado: Outro | null;
  /** Celular: computadores com convite aberto. `null` antes da primeira procura. */
  achados: Achado[] | null;
  /** Celular: a quem o código digitado vai. */
  escolhido: string;
  /** Celular: convite lido por QR Code, à espera do "sim". */
  lido: ConviteLido | null;
  ocupada: "" | "procurando" | "conectando" | "sincronizando";
  erro: string;
  /** Instante da última sincronização, em ms. */
  visto: number;
  /** Se a última tentativa falhou. */
  longe: boolean;
  /** Se os relógios diferem em mais de dois minutos. Isso confunde qual mudança é a mais nova. */
  relogioTorto: boolean;
}

export interface Estado {
  caderno: Caderno;
  aparelho: Aparelho;
  /** Data de hoje, refeita quando o relógio vira. */
  hoje: string;
  /** Hora atual, em horas com fração. */
  relogio: number;
  tela: Tela;
  /** Dia aberto no varal. */
  dia: string;
  /** Um dia qualquer da semana aberta. */
  semana: string;
  folha: Folha | null;
  virada: Virada;
  costura: Costura | null;
  aviso: { texto: string; desfazer?: () => void } | null;
  gesto: Gesto | null;
  conexao: Conexao;
  /** Conta os toques no companheiro, para variar a fala. */
  toques: number;
}
