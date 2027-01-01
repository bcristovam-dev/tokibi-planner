/** Conversa com o programa do instalador. A tela só conhece o que está aqui. */

/** Um disco do computador. Tamanhos em bytes. */
export interface Disco { letra: string; nome: string; livre: number; total: number }
/** Situação em que o instalador abriu. */
export interface Inicio {
  modo: "instalar" | "atualizar" | "remover";
  versao: string;
  versaoAnterior: string | null;
  pasta: string;
  /** Pasta padrão dentro da conta. */
  sugerida: string;
  ocupa: number;
  discos: Disco[];
  atalho: boolean;
  comOWindows: boolean;
}
/** Resposta sobre uma pasta. `pasta` é o caminho que será usado de verdade. */
export interface Conferencia { pasta: string; problema: "pasta" | "espaco" | null; faltam: number; permissao: boolean }
export type Parte = "copiar" | "trocar" | "atalhos";
export interface Falha { codigo: string; caminho: string; detalhe: string }
/** Recados que chegam durante a instalação ou a remoção. */
export type Evento = { tipo: "andamento"; parte: Parte; valor: number } | { tipo: "pronto" } | { tipo: "falhou"; falha: Falha };
/** Centro e raio, nas medidas da tela de 1000 × 700. */
export type Circulo = [x: number, y: number, raio: number];

interface Canal { onmessage: (evento: Evento) => void }
declare global {
  interface Window { __TAURI__: { core: { invoke<T>(comando: string, dados?: Record<string, unknown>): Promise<T>; Channel: new () => Canal } } }
}
const { invoke, Channel } = window.__TAURI__.core;

/** Canal que entrega cada recado a uma função. */
function canal(ouvir: (evento: Evento) => void): Canal {
  const novo = new Channel();
  novo.onmessage = ouvir;
  return novo;
}

export const ponte = {
  inicio: () => invoke<Inicio>("janela_inicio"),
  pronta: () => invoke("janela_pronta"),
  arrastar: () => invoke("janela_arrastar"),
  minimizar: () => invoke("janela_minimizar"),
  fechar: () => invoke("janela_fechar"),
  recortar: (circulos: Circulo[]) => invoke("janela_recortar", { circulos }),
  conferir: (pasta: string) => invoke<Conferencia>("pasta_conferir", { pasta }),
  escolher: () => invoke<string | null>("pasta_escolher"),
  aberto: () => invoke<boolean>("planner_aberto"),
  instalar: (escolha: { pasta: string; atalho: boolean; comOWindows: boolean }, ouvir: (evento: Evento) => void) => invoke("instalar", { escolha, canal: canal(ouvir) }),
  cancelar: () => invoke("cancelar"),
  remover: (guardar: boolean, ouvir: (evento: Evento) => void) => invoke("remover", { guardar, canal: canal(ouvir) }),
  abrirPlanner: () => invoke("abrir_planner"),
  abrirPasta: () => invoke("abrir_pasta"),
};
