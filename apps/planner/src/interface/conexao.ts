/** Mantém celular e computador com o mesmo caderno. O celular chama; o computador responde. */
import { juntar, lerCaderno, resumir } from "../nucleo/caderno.ts";
import { qrEmSvg } from "../nucleo/qr.ts";
import type { Conexao, Estado } from "./estado.ts";

/** Intervalo entre conferências com o app à vista, em ms. Longe do computador, o celular tenta menos para poupar bateria. */
const PERTO = 15_000, LONGE = 60_000;
/** Espera depois de uma mudança, para juntar várias em um envio só. */
const JUNTAR_MUDANCAS = 2_000;
/** Diferença de relógio que já pode trocar a ordem das mudanças. */
const TOLERANCIA = 120_000;
/** O que dizer em cada falha de pareamento. */
const ERROS: Record<string, string> = {
  rede: "Não consegui falar com o computador. Os dois precisam estar no mesmo Wi-Fi.",
  codigo: "Esse código não confere. Veja o que está na tela do computador agora.",
  "sem-convite": "O código venceu. Use o que está na tela do computador agora.",
  cheio: "Esse computador já tem oito celulares. Desconecte um deles para continuar.",
  seguranca: "Não deu para confirmar que é o seu computador. Use um código novo.",
  ocupado: "O computador está ocupado. Tente de novo.",
};

/** Conexão ainda sem nada. */
export const conexaoNova = (): Conexao => ({ pc: null, convite: null, pareado: null, achados: null, escolhido: "", lido: null, ocupada: "", erro: "", visto: 0, longe: false, relogioTorto: false });

/** O que a conexão usa do resto do app. */
interface Ajuda {
  desenhar(): void;
  /** Grava e desenha depois de o caderno mudar. */
  mudou(): void;
  avisar(texto: string): void;
  /** Chamado quando o primeiro caderno chega de outro aparelho. */
  recebeuTudo(): void;
}
/** Botões e avisos da conexão. */
export interface Ligacao {
  /** Um caderno mudou neste aparelho. */
  mudouAqui(): void;
  /** O app apareceu ou sumiu da tela. */
  visivel(sim: boolean): void;
  /** Outra folha abriu ou fechou. @param tipo Folha aberta, ou vazio. */
  folha(tipo: string): void;
  procurar(): Promise<void>;
  /** Pareia com um código digitado ou com o convite lido. @param codigo Código, ou vazio para usar o convite. */
  conectar(codigo: string): Promise<void>;
  sincronizar(): Promise<void>;
  esquecer(id: string): Promise<void>;
  bandeja(): Promise<void>;
}

/**
 * Liga a conexão. Chame só depois de ler o caderno guardado: antes disso, uma sincronização gravaria por cima dele.
 * @param estado Estado do app. @param ajuda Funções da tela.
 */
export function ligarConexao(estado: Estado, ajuda: Ajuda): Ligacao {
  const { conexao } = estado, { celular, computador } = estado.aparelho;
  let proxima = 0, renovar = 0, aVista = false, folhaAberta = "", deNovo = false;

  /** Junta o que chegou com o que já existe e grava, se algo mudou. @param dados Caderno recebido, ainda sem conferência. @returns `false` se não era um caderno. */
  function receber(dados: unknown): boolean {
    const outro = lerCaderno(JSON.stringify(dados ?? null));
    if (!outro) return false;
    const antes = resumir(estado.caderno), vazio = !estado.caderno.perfil;
    estado.caderno = juntar(estado.caderno, outro);
    if (resumir(estado.caderno) === antes) return true;
    if (vazio && estado.caderno.perfil) ajuda.recebeuTudo();
    ajuda.mudou();
    return true;
  }
  /** Compara os relógios. @param deles Instante informado pelo outro aparelho. */
  const conferirRelogio = (deles: unknown): void => { if (typeof deles === "number") conexao.relogioTorto = Math.abs(Date.now() - deles) > TOLERANCIA; };

  // ---------- Celular ----------
  /** Marca a próxima conferência. @param espera Tempo, em ms. */
  function marcar(espera: number): void {
    clearTimeout(proxima);
    if (aVista && conexao.pareado) proxima = window.setTimeout(() => void sincronizar(), espera);
  }
  /** Compara os resumos e, se diferem, troca os cadernos. Fora de casa, falha em silêncio e tenta depois. */
  async function sincronizar(): Promise<void> {
    if (!celular || !conexao.pareado) return;
    if (conexao.ocupada) { deNovo = true; return; }
    conexao.ocupada = "sincronizando";
    if (folhaAberta === "ajustes") ajuda.desenhar();
    let resposta = await celular.pedir("sincronizar", { resumo: resumir(estado.caderno), agora: Date.now() });
    conferirRelogio(resposta.agora);
    if (!resposta.erro && resposta.igual !== true) {
      resposta = await celular.pedir("sincronizar", { caderno: estado.caderno });
      if (!resposta.erro && !receber(resposta.caderno)) resposta = { erro: "resposta" };
    }
    conexao.ocupada = "";
    if (resposta.erro === "desconhecido") { conexao.pareado = null; ajuda.avisar("O computador desfez a conexão com este celular."); }
    conexao.longe = Boolean(resposta.erro);
    if (!resposta.erro) conexao.visto = Date.now();
    marcar(deNovo ? JUNTAR_MUDANCAS : conexao.longe ? LONGE : PERTO);
    deNovo = false;
    if (folhaAberta === "ajustes" || folhaAberta === "computador") ajuda.desenhar();
  }
  /** Procura computadores com o convite aberto. */
  async function procurar(): Promise<void> {
    if (!celular || conexao.ocupada) return;
    Object.assign(conexao, { ocupada: "procurando", erro: "" });
    ajuda.desenhar();
    const { computadores } = await celular.pedir("procurar", {});
    conexao.achados = Array.isArray(computadores) ? computadores as Conexao["achados"] : [];
    if (!conexao.achados!.some(({ id }) => id === conexao.escolhido)) conexao.escolhido = conexao.achados![0]?.id ?? "";
    conexao.ocupada = "";
    ajuda.desenhar();
    if (conexao.achados!.length) document.querySelector<HTMLElement>(".folha input[data-foco]")?.focus();
  }
  async function conectar(digitado: string): Promise<void> {
    const alvo = conexao.lido ?? conexao.achados?.find(({ id }) => id === conexao.escolhido), codigo = conexao.lido?.codigo ?? digitado.toUpperCase().replace(/[^0-9A-Z]/g, "");
    if (!celular || !alvo || conexao.ocupada) return;
    if (codigo.length !== 8) { conexao.erro = "O código tem oito letras e números."; return ajuda.desenhar(); }
    Object.assign(conexao, { ocupada: "conectando", erro: "" });
    ajuda.desenhar();
    const { erro } = await celular.pedir("parear", { endereco: alvo.endereco, porta: alvo.porta, id: alvo.id, codigo });
    conexao.ocupada = "";
    if (erro) { Object.assign(conexao, { erro: ERROS[erro] ?? ERROS.rede, lido: null }); return ajuda.desenhar(); }
    Object.assign(conexao, { pareado: celular.pareado(), lido: null, achados: null });
    estado.folha = null;
    ajuda.avisar(`Conectado a ${conexao.pareado?.nome ?? "seu computador"}`);
    await sincronizar();
  }
  /** Mostra o convite que a câmera leu. A pessoa ainda precisa confirmar. */
  function lerConvite(): void {
    const lido = celular?.convite();
    if (!lido) return;
    Object.assign(conexao, { lido, erro: "" });
    Object.assign(estado, { folha: { tipo: "computador" }, aviso: null });
    ajuda.desenhar();
  }

  // ---------- Computador ----------
  /** Lê a situação e desenha. */
  async function atualizar(): Promise<void> { conexao.pc = await computador!.estado(); ajuda.desenhar(); }
  /** Mostra um código novo e o troca pouco antes de vencer, enquanto a folha estiver aberta. */
  async function convidar(): Promise<void> {
    clearTimeout(renovar);
    if (!computador) return;
    try {
      const { codigo, link, segundos } = await computador.convidar();
      if (folhaAberta !== "celular") return void computador.cancelar();
      Object.assign(conexao, { convite: { codigo, qr: link ? qrEmSvg(link) : "" }, erro: "" });
      renovar = window.setTimeout(() => void convidar(), (segundos - 5) * 1000);
    } catch { Object.assign(conexao, { convite: null, erro: "Não consegui abrir a conexão. Feche o Planner por completo e abra de novo." }); }
    ajuda.desenhar();
  }
  /** Responde a um celular. @param texto Pedido. @returns Resposta. */
  function responder(texto: string): string {
    const pedido = JSON.parse(texto) as { resumo?: unknown; caderno?: unknown }, agora = Date.now();
    if (typeof pedido.resumo === "string") return JSON.stringify({ igual: pedido.resumo === resumir(estado.caderno), agora });
    return JSON.stringify(receber(pedido.caderno) ? { caderno: estado.caderno, agora } : { erro: "resposta" });
  }

  if (computador) {
    void atualizar().catch(() => undefined);
    computador.atender((texto) => { try { return responder(texto); } catch { return JSON.stringify({ erro: "resposta" }); } });
    computador.ouvir(({ pareado, visto }) => {
      if (visto) { conexao.visto = Date.now(); if (folhaAberta === "ajustes") ajuda.desenhar(); }
      if (!pareado) return;
      if (estado.folha?.tipo === "celular") estado.folha = null;
      ajuda.avisar(`${pareado} conectado`);
      void atualizar();
    });
  }
  if (celular) {
    conexao.pareado = celular.pareado();
    window.tokibiConvite = lerConvite;
    lerConvite();
  }

  return {
    mudouAqui: () => { if (conexao.ocupada === "sincronizando") deNovo = true; else marcar(JUNTAR_MUDANCAS); },
    visivel: (sim) => { aVista = sim; if (sim) void sincronizar(); else clearTimeout(proxima); },
    folha: (tipo) => {
      const antes = folhaAberta;
      folhaAberta = tipo;
      if (antes === "celular") { clearTimeout(renovar); conexao.convite = null; void computador?.cancelar(); }
      if (antes === "computador") Object.assign(conexao, { lido: null, erro: "", achados: null });
      if (tipo === "celular") void convidar();
      if (tipo === "computador" && !conexao.lido) void procurar();
    },
    procurar, conectar, sincronizar,
    esquecer: async (id) => {
      if (computador) { await computador.esquecer(id); return atualizar(); }
      celular?.esquecer();
      Object.assign(conexao, { pareado: null, visto: 0, longe: false });
      ajuda.desenhar();
    },
    bandeja: async () => { if (computador && conexao.pc) { await computador.bandeja(!conexao.pc.bandeja); await atualizar(); } },
  };
}
declare global { interface Window { tokibiConvite?: () => void } }
