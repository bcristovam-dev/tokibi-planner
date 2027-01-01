/** Tudo que muda de um aparelho para outro: guardar, vibrar, avisar e trocar cópias. O resto do app só conhece `aparelho`. */
import type { Lembrete } from "../nucleo/caderno.ts";

/** Toques de vibração, com os mesmos nomes do Tokibi CAM. */
export type Vibracao = "tick" | "tap" | "success";
/** Um aparelho do outro lado. */
export interface Outro { id: string; nome: string }
/** Computador achado na rede. */
export interface Achado extends Outro { endereco: string; porta: number }
/** Conteúdo de um QR Code lido pela câmera. */
export interface ConviteLido { endereco: string; porta: number; id: string; codigo: string }
/** Resposta de um pedido de rede. `erro` diz o motivo da falha. */
export type Resposta = Record<string, unknown> & { erro?: string };
/** Lado do celular: procura e chama o computador. */
export interface LadoCelular {
  /** Computador pareado, ou `null`. */
  pareado(): Outro | null;
  esquecer(): void;
  /** Convite recebido por QR Code. Cada um é entregue uma vez. */
  convite(): ConviteLido | null;
  /** Faz um pedido. Nunca rejeita: a falha vem em `erro`. @param tipo O que fazer. @param dados Conteúdo. */
  pedir(tipo: "procurar" | "parear" | "sincronizar", dados: object): Promise<Resposta>;
}
/** Situação da conexão no Windows. */
export interface EstadoDoPc { ligada: boolean; nome: string; bandeja: boolean; aparelhos: Outro[] }
/** Lado do computador: convida celulares e responde aos pedidos deles. */
export interface LadoComputador {
  estado(): Promise<EstadoDoPc>;
  /** Abre um convite. `link` vem vazio se o computador está sem rede. */
  convidar(): Promise<{ codigo: string; link: string | null; segundos: number }>;
  cancelar(): Promise<void>;
  esquecer(id: string): Promise<void>;
  bandeja(ligada: boolean): Promise<void>;
  /** Avisa quando um celular pareou ou sincronizou. */
  ouvir(aviso: (dados: { pareado?: string; visto?: string }) => void): void;
  /** Responde aos pedidos dos celulares. @param responder Recebe o texto do pedido e devolve o da resposta. */
  atender(responder: (texto: string) => string): void;
}
/** O que cada aparelho oferece. */
export interface Aparelho {
  tipo: "windows" | "android" | "web";
  /** Lê o caderno guardado, ou `null` na primeira vez. */
  ler(): Promise<string | null>;
  /** Guarda o caderno. Rejeita se não conseguir. @param texto JSON. */
  gravar(texto: string): Promise<void>;
  vibrar(tipo: Vibracao): void;
  /** Troca todos os avisos marcados pelos desta lista. */
  agendar(lista: readonly Lembrete[]): void;
  /** Salva uma cópia onde a pessoa possa achar. Devolve onde ficou, ou `null` se o próprio aparelho já mostra. */
  exportar(nome: string, texto: string): Promise<string | null>;
  /** Botões da janela. Só no Windows. */
  janela?: { minimizar(): void; ampliar(): void; fechar(): void };
  /** Conexão com o outro aparelho. Cada sistema tem um dos lados; o navegador, nenhum. */
  celular?: LadoCelular;
  computador?: LadoComputador;
}

/** Ponte que o app Android injeta na página. */
interface PonteAndroid { ler(): string; gravar(texto: string): boolean; vibrar(tipo: string): void; agendar(lista: string): void; exportar(nome: string, texto: string): void; conexao(): string; esquecer(): void; convite(): string; pedir(numero: number, tipo: string, dados: string): void; resposta(numero: number): string }
/** Parte do Tauri usada aqui, exposta pela janela do Windows. */
interface PonteTauri { core: { invoke<T>(comando: string, dados?: Record<string, unknown>): Promise<T> }; window: { getCurrentWindow(): { minimize(): Promise<void>; toggleMaximize(): Promise<void>; close(): Promise<void> } }; event: { listen<T>(nome: string, aviso: (evento: { payload: T }) => void): Promise<unknown> } }
declare global { interface Window { TokibiAndroid?: PonteAndroid; __TAURI__?: PonteTauri; tokibiRede?: (numero: number) => void } }

const CHAVE = "tokibi-planner.caderno.v1";

/** Lê JSON que veio do próprio app. @param texto JSON, ou vazio. */
const abrirJson = <T>(texto: string): T | null => { try { return texto ? JSON.parse(texto) as T : null; } catch { return null; } };

/** Conexão pelo lado do celular. Os pedidos demoram, então o app avisa por `tokibiRede` quando cada resposta está pronta. @param android Ponte. */
function ladoCelular(android: PonteAndroid): LadoCelular {
  const esperando = new Map<number, (resposta: Resposta) => void>();
  let numero = 0;
  window.tokibiRede = (pronto) => { const entregar = esperando.get(pronto); esperando.delete(pronto); entregar?.(abrirJson<Resposta>(android.resposta(pronto)) ?? { erro: "resposta" }); };
  return {
    pareado: () => abrirJson<{ computador?: Outro }>(android.conexao())?.computador ?? null,
    esquecer: () => android.esquecer(),
    convite: () => abrirJson<ConviteLido>(android.convite()),
    pedir: (tipo, dados) => new Promise((pronto) => { numero += 1; esperando.set(numero, pronto); android.pedir(numero, tipo, JSON.stringify(dados)); }),
  };
}
/** Conexão pelo lado do computador. @param tauri Ponte. */
const ladoComputador = ({ core, event }: PonteTauri): LadoComputador => ({
  estado: () => core.invoke("conexao_estado"),
  convidar: () => core.invoke("conexao_convidar"),
  cancelar: () => core.invoke("conexao_cancelar"),
  esquecer: (id) => core.invoke("conexao_esquecer", { id }),
  bandeja: (ligada) => core.invoke("ajustar_bandeja", { ligada }),
  ouvir: (aviso) => void event.listen<{ pareado?: string; visto?: string }>("conexao", ({ payload }) => aviso(payload)),
  atender: (responder) => void event.listen<number>("sincronizar", async ({ payload: numero }) => {
    const texto = await core.invoke<string | null>("conexao_pedido", { numero });
    if (texto !== null) await core.invoke("conexao_responder", { numero, texto: responder(texto) });
  }),
});

/** Descobre onde o app está rodando. */
export function criarAparelho(): Aparelho {
  const { TokibiAndroid: android, __TAURI__: tauri } = window;
  if (android) return {
    tipo: "android",
    ler: async () => android.ler() || null,
    gravar: async (texto) => { if (!android.gravar(texto)) throw new Error("O celular recusou a gravação."); },
    vibrar: (tipo) => android.vibrar(tipo),
    agendar: (lista) => android.agendar(JSON.stringify(lista)),
    exportar: async (nome, texto) => { android.exportar(nome, texto); return null; },
    celular: ladoCelular(android),
  };
  if (tauri) {
    const janela = tauri.window.getCurrentWindow();
    return {
      tipo: "windows",
      ler: () => tauri.core.invoke<string | null>("ler_caderno"),
      gravar: (texto) => tauri.core.invoke("gravar_caderno", { texto }),
      vibrar: () => undefined,
      agendar: (lista) => void tauri.core.invoke("agendar_lembretes", { lista }),
      exportar: (nome, texto) => tauri.core.invoke<string>("exportar_copia", { nome, texto }),
      janela: { minimizar: () => void janela.minimize(), ampliar: () => void janela.toggleMaximize(), fechar: () => void janela.close() },
      computador: ladoComputador(tauri),
    };
  }
  return {
    tipo: "web",
    ler: async () => { try { return localStorage.getItem(CHAVE); } catch { return null; } },
    gravar: async (texto) => localStorage.setItem(CHAVE, texto),
    vibrar: (tipo) => void navigator.vibrate?.(tipo === "success" ? [18, 40, 30] : tipo === "tap" ? 16 : 8),
    agendar: () => undefined,
    exportar: async (nome, texto) => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([texto], { type: "application/json" }));
      link.download = nome;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      return null;
    },
  };
}
