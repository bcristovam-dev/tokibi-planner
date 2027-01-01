/** Liga o caderno às telas: guarda o estado, responde aos toques e grava. */
import { agora, apagarTarefa, cadernoNovo, CORES, juntar, lembretes, lerCaderno, LIMITES, linhasDoDia, novoId, podeCosturar, preencherRepeticoes, proximosDias, tarefasDe } from "./nucleo/caderno.ts";
import { anoDaTrilha, dataValida, isoDe, montar, semanaDe, somar } from "./nucleo/datas.ts";
import { periodoDaHora } from "./nucleo/entrada.ts";
import { formaEm, nivelDe, type Gesto } from "./nucleo/pets.ts";
import type { Humor, LinhaDoPet, Perfil, Periodo, Tarefa } from "./nucleo/tipos.ts";
import { ligarArrasto } from "./interface/arrasto.ts";
import { conexaoNova, ligarConexao, type Ligacao } from "./interface/conexao.ts";
import type { Estado, Folha, Rascunho, Tela } from "./interface/estado.ts";
import { mostrar } from "./interface/morfo.ts";
import { criarAparelho } from "./interface/plataforma.ts";
import { abrirCurta, contarIntro } from "./intro/intro.ts";
import { telaAno } from "./telas/ano.ts";
import { formaAtual, icone, linhasVivas, peca } from "./telas/comum.ts";
import { telaCostura } from "./telas/costura.ts";
import { folha, resolver } from "./telas/folhas.ts";
import { telaHoje } from "./telas/hoje.ts";
import { telaLinhas } from "./telas/linhas.ts";
import { telaPet } from "./telas/pet.ts";
import { telaSemana } from "./telas/semana.ts";
import { SUGESTOES, telaVirada } from "./telas/virada.ts";

const raiz = document.querySelector<HTMLElement>("#app")!;
/** Hora local com fração. */
const horaAgora = (): number => { const relogio = new Date(); return relogio.getHours() + relogio.getMinutes() / 60; };
const hoje = isoDe();
const estado: Estado = { caderno: cadernoNovo(), aparelho: criarAparelho(), hoje, relogio: horaAgora(), tela: "virada", dia: hoje, semana: hoje, folha: null, virada: { passo: 0, pet: "canoeiro", nome: "", linhas: ["Trabalho", "Saúde", "Criar"], carta: "" }, costura: null, aviso: null, gesto: null, conexao: conexaoNova(), toques: 0 };
const { aparelho } = estado;
/** Conversa com o outro aparelho. Existe depois que o caderno guardado é lido. */
let ligacao: Ligacao | null = null;

// ---------- Desenho ----------
const TELAS: Record<Tela, (estado: Estado) => string> = { virada: telaVirada, hoje: telaHoje, semana: telaSemana, ano: telaAno, linhas: telaLinhas, pet: telaPet, costura: telaCostura };
const ABAS = [["hoje", "Hoje", "prendedor"], ["semana", "Semana", "bolso"], ["ano", "Ano", "botao-agua"], ["linhas", "Linhas", "novelo-violeta"]] as const;
let focoAntes: HTMLElement | null = null, folhaAntes = "";

/** Refaz a tela a partir do estado. */
function desenhar(): void {
  const { tela } = estado, abas = tela === "virada" || tela === "costura" ? "" : `<nav class="estante" aria-label="Partes do app">${ABAS.map(([id, nome, arte], indice) => `${indice === 2 ? `<button class="mais-tarefa" data-chave="mais" data-a="nova" aria-label="Pendurar tarefa">${peca("botao-ambar")}<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 27V67M30 47H70"/></svg></button>` : ""}<button data-chave="${id}" data-a="tela:${id}"${tela === id ? ` aria-current="page"` : ""}>${peca(arte)}<span>${nome}</span></button>`).join("")}<button class="aba-pet" data-chave="pet" data-a="tela:pet"${tela === "pet" ? ` aria-current="page"` : ""}><img src="arte/formas/${formaAtual(estado.caderno).retrato}.webp" alt=""><span>Companheiro</span></button></nav>`;
  const barra = aparelho.janela ? `<div class="barra-da-janela" data-tauri-drag-region><strong data-tauri-drag-region>Tokibi Planner</strong><button data-a="janela:minimizar" aria-label="Minimizar">${icone("minimizar")}</button><button data-a="janela:ampliar" aria-label="Maximizar">${icone("ampliar")}</button><button data-a="janela:fechar" aria-label="Fechar">${icone("fechar")}</button></div>` : "";
  raiz.dataset.tela = tela;
  raiz.dataset.aparelho = aparelho.tipo;
  mostrar(raiz, `${barra}${abas}<main data-chave="tela-${tela}">${TELAS[tela](estado)}</main><div class="sobre-tudo" data-chave="folha">${folha(estado)}</div><div class="aviso" role="status" data-chave="aviso">${estado.aviso ? `<span></span>${estado.aviso.desfazer ? `<button data-a="desfazer">Desfazer</button>` : ""}` : ""}</div>`);
  if (estado.aviso) raiz.querySelector(".aviso span")!.textContent = estado.aviso.texto;
  const chaveDaFolha = estado.folha?.tipo ?? "";
  if (chaveDaFolha === folhaAntes) return;
  if (!folhaAntes) focoAntes = document.activeElement as HTMLElement | null;
  folhaAntes = chaveDaFolha;
  ligacao?.folha(chaveDaFolha);
  // No Android, o teclado só deve subir sozinho quando a folha existe para escrever.
  if (chaveDaFolha) (raiz.querySelector<HTMLElement>(".folha [data-foco]") ?? raiz.querySelector<HTMLElement>(".folha .fechar"))?.focus({ preventScroll: true });
  else if (focoAntes?.isConnected) focoAntes.focus({ preventScroll: true });
}

// ---------- Gravação ----------
let gravando: Promise<void> = Promise.resolve();
/** Preenche repetições, desenha, grava e refaz os lembretes. As gravações entram em fila para a última sempre valer. */
function mudou(): void {
  preencherRepeticoes(estado.caderno, [...new Set([...proximosDias(estado.hoje), ...semanaDe(estado.semana), estado.dia])], estado.hoje);
  desenhar();
  const texto = JSON.stringify(estado.caderno);
  gravando = gravando.then(() => aparelho.gravar(texto)).catch(() => avisar("Não consegui guardar. Libere espaço no aparelho e tente de novo."));
  aparelho.agendar(lembretes(estado.caderno, Date.now(), estado.hoje));
  ligacao?.mudouAqui();
}
/** Muda campos de uma tarefa. @param id Tarefa. @param campos Campos novos. */
const alterar = (id: string, campos: Partial<Tarefa>): void => { const uma = estado.caderno.tarefas[id]; if (uma) estado.caderno.tarefas[id] = { ...uma, ...campos, mudouEm: agora() }; };
/** Muda campos do perfil. @param campos Campos novos. */
const perfil = (campos: Partial<Perfil>): void => { if (estado.caderno.perfil) estado.caderno.perfil = { ...estado.caderno.perfil, ...campos, mudouEm: agora() }; };

let relogioDoAviso = 0, relogioDoGesto = 0;
/** Mostra um recado por alguns segundos. @param texto Recado. @param desfazer O que fazer em "Desfazer". */
function avisar(texto: string, desfazer?: () => void): void {
  estado.aviso = { texto, ...(desfazer ? { desfazer } : {}) };
  clearTimeout(relogioDoAviso);
  relogioDoAviso = window.setTimeout(() => { estado.aviso = null; desenhar(); }, 5000);
  desenhar();
}
/** Faz o companheiro reagir por um instante. @param gesto Gesto. @param tempo Duração, em ms. */
function reagir(gesto: Gesto, tempo = 2200): void {
  estado.gesto = gesto;
  clearTimeout(relogioDoGesto);
  relogioDoGesto = window.setTimeout(() => { estado.gesto = null; estado.toques = 0; desenhar(); }, tempo);
}
/** Guarda uma tarefa como está e devolve a função que a restaura. @param id Tarefa. */
const lembrar = (id: string): (() => void) => { const antes = estado.caderno.tarefas[id]!; return () => { estado.caderno.tarefas[id] = { ...antes, mudouEm: agora() }; mudou(); }; };
/** Vibra, se a pessoa deixou. @param tipo Toque. */
const vibrar = (tipo: "tick" | "tap" | "success"): void => { if (estado.caderno.perfil?.vibrar !== false) aparelho.vibrar(tipo); };

/** Abre outra tela, do começo. @param tela Tela. */
function abrir(tela: Tela): void {
  Object.assign(estado, { tela, folha: null, toques: 0, gesto: null, aviso: null });
  desenhar();
  if (tela === "ano") acharHoje("instant");
}
/** Rola a trilha até hoje. @param jeito Animado ou direto. */
function acharHoje(jeito: ScrollBehavior): void { raiz.querySelector(".casa.de-hoje")?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : jeito }); }

/** Move uma tarefa para o destino em que foi solta. @param id Tarefa. @param destino `periodo:…`, `dia:…` ou `cesto`. */
function mover(id: string, destino: string): void {
  const uma = estado.caderno.tarefas[id], [tipo, valor = ""] = destino.split(":");
  if (!uma) return;
  if (tipo === "cesto") return concluir(id);
  if (tipo === "periodo") {
    if (uma.periodo === valor) return;
    const { hora: _, ...semHora } = uma;
    // Um horário de outra parte do dia deixaria de fazer sentido, então ele sai junto.
    estado.caderno.tarefas[id] = { ...semHora, periodo: valor as Periodo, mudouEm: agora() };
  } else {
    const dia = valor || null;
    if (uma.dia === dia) return;
    const volta = lembrar(id);
    alterar(id, { dia });
    avisar(dia ? "Tarefa mudou de dia" : "Guardada em Algum dia", volta);
  }
  vibrar("tap");
  mudou();
}
/** Conclui ou reabre uma tarefa. @param id Tarefa. */
function concluir(id: string): void {
  const uma = estado.caderno.tarefas[id];
  if (!uma) return;
  const volta = lembrar(id);
  if (uma.feita) { const { feita: _, ...aberta } = uma; estado.caderno.tarefas[id] = { ...aberta, mudouEm: agora() }; }
  else { alterar(id, { feita: Date.now() }); reagir("festa"); avisar("Tarefa concluída", volta); vibrar("success"); }
  if (estado.folha?.tipo === "tarefa") estado.folha = null;
  mudou();
}
/** Muda o rascunho aberto. @param campos Campos novos. */
function rascunhar(campos: Partial<Rascunho>): void {
  if (estado.folha?.tipo !== "tarefa") return;
  estado.folha.rascunho = { ...estado.folha.rascunho, ...campos };
  desenhar();
}
/** Abre o formulário de tarefa nova. @param inicio Campos já escolhidos. */
const novaTarefa = (inicio: Partial<Rascunho> = {}): void => { estado.folha = { tipo: "tarefa", rascunho: { texto: "", ...inicio } }; desenhar(); };

/** Termina a abertura e cria o caderno. */
function comecar(): void {
  const { pet, nome, linhas, carta } = estado.virada, ano = anoDaTrilha(estado.hoje), quando = agora();
  estado.caderno.perfil = { id: "perfil", mudouEm: quando, nome: nome.trim(), pet, cena: "mesa", lembretes: true, vibrar: true };
  SUGESTOES.forEach((uma, indice) => { if (linhas.includes(uma)) { const id = `linha-${indice}`; estado.caderno.linhas[id] = { id, nome: uma, cor: CORES[indice]!, passos: [], mudouEm: quando }; } });
  if (carta.trim()) estado.caderno.cartas[String(ano)] = { id: String(ano), texto: carta.trim(), abreEm: montar(ano, 12, 31), mudouEm: quando };
  abrir("hoje");
  mudou();
}
/** Costura o dia aberto e prepara a festa. */
function costurar(): void {
  const { costura, caderno, hoje: atual } = estado;
  if (!costura || !caderno.perfil || !podeCosturar(costura.dia, atual, anoDaTrilha(atual))) return;
  const { dia, humor, frase } = costura, antigo = caderno.dias[dia], pet = antigo && !antigo.apagado ? antigo.pet : caderno.perfil.pet, antes = formaEm(pet, nivelDe(caderno.dias, pet));
  caderno.dias[dia] = { id: dia, humor, frase: frase.trim().slice(0, LIMITES.frase), linhas: linhasDoDia(caderno, dia), pet, mudouEm: agora() };
  const depois = formaEm(pet, nivelDe(caderno.dias, pet));
  estado.costura = { ...costura, pronto: { nasceu: antes.nivel === 0 && depois.nivel > 0, evoluiu: depois.id !== antes.id } };
  vibrar("success");
  mudou();
}

// ---------- Ações dos botões ----------
/** Cada botão tem `data-a="nome:valor:valor"`. */
const ACOES: Record<string, (a: string, b: string) => void> = {
  tela: (tela) => abrir(tela as Tela),
  hoje: () => { estado.dia = estado.hoje; abrir("hoje"); },
  "abrir-dia": (dia) => { estado.dia = dia; abrir("hoje"); mudou(); },
  "andar-dia": (passo) => { estado.dia = somar(estado.dia, Number(passo)); estado.toques = 0; mudou(); },
  "andar-semana": (passo) => { estado.semana = somar(estado.semana, Number(passo)); mudou(); },
  "esta-semana": () => { estado.semana = estado.hoje; desenhar(); },
  "achar-hoje": () => acharHoje("smooth"),
  nova: (periodo) => novaTarefa(periodo ? { periodo: periodo as Periodo } : {}),
  "nova-em": (dia) => novaTarefa({ dia: dia || null }),
  editar: (id) => { const uma = estado.caderno.tarefas[id]; if (uma) novaTarefa({ id, texto: uma.titulo, dia: uma.dia, periodo: uma.periodo, ...(uma.hora ? { hora: uma.hora } : {}), ...(uma.linha ? { linha: uma.linha } : {}) }); },
  feita: (id) => concluir(id),
  apagar: (id) => { const volta = lembrar(id); apagarTarefa(estado.caderno, id); estado.folha = null; avisar("Tarefa excluída", volta); mudou(); },
  "apagar-serie": (id) => { apagarTarefa(estado.caderno, id, true); estado.folha = null; avisar("Ela não repete mais"); mudou(); },
  soltar: (id) => { const volta = lembrar(id); apagarTarefa(estado.caderno, id); if (estado.folha?.tipo === "sobras" && !raiz.querySelector(".restos-lista li:nth-child(2)")) estado.folha = null; avisar("Tarefa solta. Tudo bem deixar ir.", volta); mudou(); },
  mover: (id, onde) => { alterar(id, { dia: onde === "algum" ? null : onde === "amanha" ? somar(estado.hoje, 1) : estado.hoje }); vibrar("tick"); if (estado.folha?.tipo === "sobras" && !raiz.querySelector(".restos-lista li:nth-child(2)")) estado.folha = null; mudou(); },
  "todas-amanha": (dia) => { for (const uma of tarefasDe(estado.caderno, dia)) if (!uma.feita) alterar(uma.id, { dia: somar(estado.hoje, 1) }); vibrar("tap"); mudou(); },
  "r-dia": (dia) => rascunhar({ dia: dia || null }),
  "r-periodo": (periodo) => { const aberta = estado.folha; if (aberta?.tipo !== "tarefa") return; const hora = resolver(estado, aberta.rascunho).hora; rascunhar({ periodo: periodo as Periodo, ...(hora && periodoDaHora(hora) !== periodo ? { hora: "" } : {}) }); },
  "r-linha": (linha) => { if (estado.folha?.tipo === "tarefa") rascunhar({ linha: resolver(estado, estado.folha.rascunho).linha === linha ? "" : linha }); },
  "r-repete": (repete) => rascunhar({ repete: repete as "nunca" }),
  folha: (tipo) => { estado.folha = tipo === "algum-dia" ? { tipo: "dia", dia: null } : { tipo } as Folha; desenhar(); },
  "folha-dia": (dia) => { estado.folha = { tipo: "dia", dia }; desenhar(); },
  "folha-linha": (id) => { estado.folha = { tipo: "linha", ...(id ? { id } : {}) }; desenhar(); },
  "fechar-folha": () => { estado.folha = null; desenhar(); },
  desfazer: () => { const volta = estado.aviso?.desfazer; estado.aviso = null; if (volta) volta(); else desenhar(); },
  carinho: () => { estado.toques += 1; reagir("carinho", 3200); vibrar("tick"); desenhar(); },
  costurar: (dia) => { const antigo = estado.caderno.dias[dia]; estado.costura = { dia, humor: antigo && !antigo.apagado ? antigo.humor : 3, frase: antigo && !antigo.apagado ? antigo.frase : "" }; abrir("costura"); },
  humor: (valor) => { if (estado.costura) estado.costura.humor = Number(valor) as Humor; vibrar("tick"); desenhar(); },
  "concluir-costura": () => costurar(),
  passo: (linha, id) => { const uma = estado.caderno.linhas[linha]; if (!uma) return; estado.caderno.linhas[linha] = { ...uma, mudouEm: agora(), passos: uma.passos.map((passo) => (passo.id === id ? { id, texto: passo.texto, ...(passo.feito ? {} : { feito: true as const }) } : passo)) }; vibrar("tap"); mudou(); },
  pendurar: (linha, id) => { const passo = estado.caderno.linhas[linha]?.passos.find((um) => um.id === id); if (!passo) return; const nova = novoId(); estado.caderno.tarefas[nova] = { id: nova, titulo: passo.texto, dia: estado.hoje, periodo: estado.relogio < 12 ? "manha" : estado.relogio < 18 ? "tarde" : "noite", linha, mudouEm: agora() }; avisar("Pendurada no varal de hoje", () => { apagarTarefa(estado.caderno, nova); mudou(); }); mudou(); },
  "apagar-linha": (id) => { const uma = estado.caderno.linhas[id]; if (!uma) return; estado.caderno.linhas[id] = { ...uma, apagado: true, mudouEm: agora() }; estado.folha = null; avisar("Linha excluída. Os dias costurados com ela continuam.", () => { estado.caderno.linhas[id] = { ...uma, mudouEm: agora() }; mudou(); }); mudou(); },
  pet: (pet) => { perfil({ pet: pet as LinhaDoPet }); estado.folha = null; mudou(); },
  cena: (cena) => { perfil({ cena }); mudou(); },
  ajuste: (campo) => { const atual = estado.caderno.perfil; if (atual) perfil(campo === "vibrar" ? { vibrar: !atual.vibrar } : { lembretes: !atual.lembretes }); mudou(); },
  exportar: () => { void aparelho.exportar(`tokibi-planner-${estado.hoje}.json`, JSON.stringify(estado.caderno)).then((onde) => { if (onde) avisar(`Cópia guardada em ${onde}`); }).catch(() => avisar("Não consegui guardar a cópia.")); },
  introducao: () => { estado.folha = null; desenhar(); void apresentar("completa"); },
  procurar: () => void ligacao?.procurar(),
  escolher: (id) => { estado.conexao.escolhido = id; desenhar(); },
  "aceitar-convite": () => void ligacao?.conectar(""),
  sincronizar: () => void ligacao?.sincronizar(),
  desconectar: (id) => void ligacao?.esquecer(id),
  bandeja: () => void ligacao?.bandeja(),
  janela: (acao) => aparelho.janela?.[acao as "fechar"](),
  "v-pet": (pet) => { estado.virada.pet = pet as LinhaDoPet; desenhar(); },
  "v-linha": (indice) => { const nome = SUGESTOES[Number(indice)]!, { linhas } = estado.virada; estado.virada.linhas = linhas.includes(nome) ? linhas.filter((uma) => uma !== nome) : [...linhas, nome]; desenhar(); },
  "v-passo": (passo) => { const novo = estado.virada.passo + Number(passo); if (novo > 2) return comecar(); estado.virada.passo = Math.max(0, novo) as 0; desenhar(); },
};
raiz.addEventListener("click", (evento) => {
  const [nome = "", a = "", b = ""] = (evento.target as Element).closest<HTMLElement>("[data-a]")?.dataset.a?.split(":") ?? [];
  ACOES[nome]?.(a, b);
});

// ---------- Campos ----------
/** Campos que mudam o estado enquanto a pessoa escreve. */
const CAMPOS: Record<string, (campo: HTMLInputElement) => void> = {
  // O texto novo recomeça a leitura: data e hora lidas antes não ficam presas.
  texto: ({ value }) => rascunhar({ texto: value }),
  "r-data": ({ value }) => { if (dataValida(value)) rascunhar({ dia: value }); },
  "r-hora": ({ value }) => rascunhar(value ? { hora: value, periodo: periodoDaHora(value) } : { hora: "" }),
  frase: ({ value }) => { if (estado.costura) estado.costura.frase = value; },
  nome: ({ value }) => { perfil({ nome: value.trim() }); mudou(); },
  "v-nome": ({ value }) => { estado.virada.nome = value; },
  "v-carta": ({ value }) => { estado.virada.carta = value; desenhar(); },
  importar: (campo) => { const arquivo = campo.files?.[0]; if (arquivo) void importar(arquivo); campo.value = ""; },
};
raiz.addEventListener("input", (evento) => { const campo = evento.target as HTMLInputElement; if (campo.dataset.campo && campo.dataset.campo !== "importar") CAMPOS[campo.dataset.campo]?.(campo); });
raiz.addEventListener("change", (evento) => { const campo = evento.target as HTMLInputElement; if (campo.dataset.campo === "importar") CAMPOS.importar!(campo); });

/** Junta o caderno com uma cópia de outro aparelho. @param arquivo Cópia escolhida, de até 20 MB. */
async function importar(arquivo: File): Promise<void> {
  const outro = arquivo.size < 20_000_000 ? lerCaderno(await arquivo.text()) : null;
  if (!outro) return avisar("Esse arquivo não é uma cópia do Tokibi Planner.");
  estado.caderno = juntar(estado.caderno, outro);
  estado.folha = null;
  avisar("Tudo junto. Os dois aparelhos foram somados.");
  mudou();
}

raiz.addEventListener("submit", (evento) => {
  evento.preventDefault();
  const formulario = evento.target as HTMLFormElement, [tipo, alvo = ""] = formulario.dataset.form!.split(":"), dados = new FormData(formulario), texto = String(dados.get("texto") ?? "").trim(), { caderno } = estado;
  if (tipo === "codigo") return void ligacao?.conectar(String(dados.get("codigo") ?? ""));
  if (tipo === "tarefa" && estado.folha?.tipo === "tarefa") {
    const { rascunho } = estado.folha, { titulo, dia, periodo, hora, linha, repete } = resolver(estado, rascunho);
    if (!titulo) return;
    const id = rascunho.id ?? novoId(), { hora: _h, linha: _l, ...antiga } = caderno.tarefas[id] ?? { id };
    caderno.tarefas[id] = { ...antiga, id, titulo, dia, periodo, ...(hora ? { hora } : {}), ...(linha ? { linha } : {}), ...(repete ? { repete } : {}), mudouEm: agora() };
    estado.folha = null;
    if (!rascunho.id && dia !== estado.dia) avisar(dia ? `Pendurada em ${dia.split("-").reverse().slice(0, 2).join("/")}` : "Guardada em Algum dia");
    vibrar("tap");
  } else if (tipo === "passo" && texto) {
    const linha = caderno.linhas[alvo];
    if (!linha || linha.passos.length >= LIMITES.passos) return;
    caderno.linhas[alvo] = { ...linha, passos: [...linha.passos, { id: novoId(), texto }], mudouEm: agora() };
    formulario.reset();
  } else if (tipo === "linha") {
    const nome = String(dados.get("nome")).trim(), cor = CORES.find((uma) => uma === dados.get("cor")) ?? "ambar", id = alvo || novoId();
    if (!nome) return;
    if (!alvo && linhasVivas(caderno).length >= 12) return avisar("Doze linhas é o máximo. Exclua uma para criar outra.");
    caderno.linhas[id] = { ...(caderno.linhas[id] ?? { passos: [] }), id, nome, cor, mudouEm: agora() };
    estado.folha = null;
  } else if (tipo === "carta" && texto) {
    const ano = anoDaTrilha(estado.hoje);
    caderno.cartas[String(ano)] = { id: String(ano), texto, abreEm: montar(ano, 12, 31), mudouEm: agora() };
    estado.folha = null;
    avisar("Carta lacrada");
  }
  mudou();
});

// ---------- Teclado, arrasto e relógio ----------
/** Fecha o que estiver por cima. O botão Voltar do Android usa isto. @returns `true` se havia algo para fechar. */
function voltar(): boolean {
  if (estado.folha) { estado.folha = null; desenhar(); return true; }
  if (estado.tela === "virada") { if (!estado.virada.passo) return false; ACOES["v-passo"]!("-1", ""); return true; }
  if (estado.tela !== "hoje" || estado.dia !== estado.hoje) { ACOES.hoje!("", ""); return true; }
  return false;
}
declare global { interface Window { tokibiVoltar?: () => boolean } }
window.tokibiVoltar = voltar;
document.addEventListener("keydown", (evento) => {
  if (evento.key === "Escape") voltar();
  if (evento.key === "Tab" && estado.folha) {
    // Com um painel aberto, o Tab dá a volta dentro dele.
    const itens = [...raiz.querySelectorAll<HTMLElement>(".folha :is(button:not(:disabled), input, textarea)")], primeiro = itens[0], ultimo = itens.at(-1);
    if (evento.shiftKey && document.activeElement === primeiro) { evento.preventDefault(); ultimo?.focus(); }
    else if (!evento.shiftKey && document.activeElement === ultimo) { evento.preventDefault(); primeiro?.focus(); }
  }
  const escrevendo = (evento.target as Element).matches?.("input, textarea");
  if (!escrevendo && !estado.folha && !evento.ctrlKey && !evento.metaKey && evento.key.toLowerCase() === "n" && estado.tela !== "virada" && estado.tela !== "costura") { evento.preventDefault(); novaTarefa(); }
});
ligarArrasto(raiz, mover, () => vibrar("tap"));

/** Confere o relógio. Quando o dia vira, quem estava em "hoje" vai para o novo dia. */
function conferirRelogio(): void {
  const atual = isoDe();
  estado.relogio = horaAgora();
  if (atual !== estado.hoje) { if (estado.dia === estado.hoje) estado.dia = atual; if (estado.semana === estado.hoje) estado.semana = atual; estado.hoje = atual; if (estado.caderno.perfil) return mudou(); }
  desenhar();
}
let batida = 0;
/** Liga o relógio só com o app à vista. */
function vigiar(): void {
  const visivel = document.visibilityState === "visible";
  clearInterval(batida);
  ligacao?.visivel(visivel);
  if (!visivel) return;
  conferirRelogio();
  batida = window.setInterval(conferirRelogio, 30_000);
}

// ---------- Introdução ----------
/** Mostra uma introdução por cima do app, que fica parado atrás dela. @param qual A completa ou a de um segundo. */
async function apresentar(qual: "completa" | "curta"): Promise<void> {
  const opcoes = { ano: anoDaTrilha(estado.hoje), vibrar, arte: (nome: string) => `arte/${nome}.webp` };
  raiz.inert = true;
  try { await (qual === "curta" ? abrirCurta(document.body, opcoes) : contarIntro(document.body, opcoes)); } finally { raiz.inert = false; }
}

/** Lê o que está guardado e abre a primeira tela. */
async function iniciar(): Promise<void> {
  const texto = await aparelho.ler().catch(() => null), guardado = texto ? lerCaderno(texto) : null;
  if (guardado) estado.caderno = guardado;
  // Um arquivo que existe mas não abre é salvo à parte antes de qualquer gravação nova, para nada se perder.
  else if (texto) await aparelho.exportar(`tokibi-planner-recuperar-${estado.hoje}.json`, texto).catch(() => null);
  if (estado.caderno.perfil) { estado.tela = "hoje"; mudou(); }
  ligacao = ligarConexao(estado, { desenhar, mudou, avisar, recebeuTudo: () => { if (estado.tela === "virada") abrir("hoje"); } });
  document.addEventListener("visibilitychange", vigiar);
  vigiar();
  // Só no celular. Quem chegou pela câmera veio conectar, e o código vence logo: vai direto.
  if (aparelho.tipo !== "windows" && !estado.conexao.lido) await apresentar(estado.caderno.perfil ? "curta" : "completa");
}
void iniciar();
