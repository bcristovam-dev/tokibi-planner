/** Painéis que sobem por cima da tela. */
import { CORES, LIMITES, PERIODOS, sobras, tarefasDe } from "../nucleo/caderno.ts";
import { anoDaTrilha, curta, feriados, maiuscula, partes, porExtenso, somar } from "../nucleo/datas.ts";
import { interpretar, type Entendido } from "../nucleo/entrada.ts";
import type { Periodo } from "../nucleo/tipos.ts";
import { e } from "../interface/morfo.ts";
import type { Estado, Rascunho } from "../interface/estado.ts";
import { botaoDoDia, icone, linhaDeTarefa, linhasVivas, maisDe, NOME_DO_PERIODO, peca } from "./comum.ts";
import { HUMORES } from "./costura.ts";
import { ovos } from "./virada.ts";

/** Botão de escolha. @param acao Ação. @param marcado Se vale agora. @param rotulo Texto. @param classe Classe extra. */
const ficha = (acao: string, marcado: boolean, rotulo: string, classe = ""): string => `<button type="button" class="ficha-op ${classe}" data-a="${e(acao)}" aria-pressed="${marcado}">${e(rotulo)}</button>`;
/** Parte do dia sugerida pelo relógio. @param relogio Hora. */
export const periodoAgora = (relogio: number): Periodo => (relogio < 12 ? "manha" : relogio < 18 ? "tarde" : "noite");

/** Junta o que o texto diz com o que foi escolhido nos botões; a escolha manual ganha. @param estado Tela. @param rascunho Rascunho. */
export function resolver(estado: Estado, rascunho: Rascunho): Required<Pick<Entendido, "titulo" | "periodo">> & Entendido & { dia: string | null } {
  const lido: Entendido = rascunho.id ? { titulo: rascunho.texto.trim() } : interpretar(rascunho.texto, estado.hoje, linhasVivas(estado.caderno));
  const hora = rascunho.hora ?? lido.hora, repete = rascunho.repete ?? lido.repete, linha = rascunho.linha ?? lido.linha;
  const dia = rascunho.dia !== undefined ? rascunho.dia : lido.dia !== undefined ? lido.dia : estado.tela === "hoje" ? estado.dia : estado.hoje;
  return { titulo: lido.titulo.slice(0, LIMITES.titulo), dia: repete && repete !== "nunca" && dia === null ? estado.hoje : dia, periodo: rascunho.periodo ?? lido.periodo ?? (dia === estado.hoje ? periodoAgora(estado.relogio) : "manha"), ...(hora ? { hora } : {}), ...(linha ? { linha } : {}), ...(repete && repete !== "nunca" ? { repete } : {}) };
}

/** Formulário de tarefa, nova ou existente. @param estado Tela. @param rascunho Rascunho. */
function folhaTarefa(estado: Estado, rascunho: Rascunho): string {
  const { hoje, caderno } = estado, vale = resolver(estado, rascunho), nova = !rascunho.id, serie = rascunho.id ? caderno.tarefas[rascunho.id]?.serie : undefined, amanha = somar(hoje, 1), outra = vale.dia !== null && vale.dia !== hoje && vale.dia !== amanha;
  return `<form data-form="tarefa"><h2>${nova ? "Pendurar tarefa" : "Tarefa"}</h2>
    <label class="campo"><span class="so-leitor">O que é?</span><input data-campo="texto" data-foco name="texto" maxlength="200" autocomplete="off" enterkeyhint="done" value="${e(rascunho.texto)}" placeholder="Dentista sexta 14h #saúde"></label>
    <fieldset><legend>Dia</legend>${ficha(`r-dia:${hoje}`, vale.dia === hoje, "Hoje")}${ficha(`r-dia:${amanha}`, vale.dia === amanha, "Amanhã")}${ficha("r-dia:", vale.dia === null, "Algum dia")}<label class="ficha-op data${outra ? " marcada" : ""}"><span>${outra ? e(maiuscula(curta(vale.dia!, hoje))) : "Outra data"}</span><input type="date" data-campo="r-data" aria-label="Outra data" value="${e(vale.dia ?? "")}"></label></fieldset>
    <fieldset><legend>Parte do dia</legend>${PERIODOS.map((um) => ficha(`r-periodo:${um}`, vale.periodo === um, NOME_DO_PERIODO[um])).join("")}<label class="ficha-op data${vale.hora ? " marcada" : ""}"><span>${vale.hora ?? "Horário"}</span><input type="time" data-campo="r-hora" aria-label="Horário" value="${e(vale.hora ?? "")}"></label></fieldset>
    ${linhasVivas(caderno).length ? `<fieldset><legend>Linha</legend>${linhasVivas(caderno).map((linha) => ficha(`r-linha:${linha.id}`, vale.linha === linha.id, linha.nome, `cor-${linha.cor}`)).join("")}</fieldset>` : ""}
    ${nova ? `<fieldset><legend>Repete</legend>${([["nunca", "Não"], ["diaria", "Todo dia"], ["uteis", "Dias úteis"], ["semanal", "Toda semana"]] as const).map(([id, nome]) => ficha(`r-repete:${id}`, (vale.repete ?? "nunca") === id, nome)).join("")}</fieldset>` : ""}
    <div class="fim"><button class="acao forte"${vale.titulo ? "" : " disabled"}>${nova ? "Pendurar" : "Salvar"}</button>${nova ? "" : `<button type="button" class="acao" data-a="feita:${e(rascunho.id!)}">${caderno.tarefas[rascunho.id!]?.feita ? "Reabrir" : "Concluir"}</button><button type="button" class="link perigo" data-a="apagar:${e(rascunho.id!)}">Excluir</button>${serie ? `<button type="button" class="link perigo" data-a="apagar-serie:${e(rascunho.id!)}">Parar de repetir</button>` : ""}`}</div></form>`;
}

/** Lista de um dia, ou de "Algum dia". @param estado Tela. @param dia Data ou `null`. */
function folhaDia(estado: Estado, dia: string | null): string {
  const { caderno, hoje } = estado, lista = tarefasDe(caderno, dia), costurado = dia ? caderno.dias[dia] : undefined, ano = anoDaTrilha(hoje), feriado = dia ? feriados(partes(dia)[0])[dia] : undefined;
  return `<h2>${dia ? maiuscula(porExtenso(dia)) : "Algum dia"}</h2>${feriado ? `<p>${e(feriado)}</p>` : ""}
    ${costurado && !costurado.apagado ? `<div class="lembranca"><i>${botaoDoDia(caderno, costurado)}</i><div><strong>${HUMORES[costurado.humor - 1]![1]}</strong>${costurado.frase ? `<p>${e(costurado.frase)}</p>` : ""}</div></div>` : ""}
    ${lista.length ? `<ul class="lista">${lista.map((uma) => linhaDeTarefa(estado, uma)).join("")}</ul>` : `<p class="vazio-curto">${dia ? (dia < hoje ? "Nenhuma tarefa nesse dia." : "Nada pendurado ainda.") : "Guarde aqui o que ainda não tem data."}</p>`}
    <div class="fim">${dia && dia < hoje ? "" : `<button class="acao forte" data-a="nova-em:${dia ?? ""}">Pendurar tarefa</button>`}${dia && dia <= hoje && dia >= `${ano - 1}-12-31` ? `<button class="acao${dia < hoje ? " forte" : ""}" data-a="costurar:${dia}">${costurado && !costurado.apagado ? "Refazer o botão" : "Costurar este dia"}</button>` : ""}${dia ? `<button class="link" data-a="abrir-dia:${dia}">Abrir no varal</button>` : ""}</div>`;
}

/** Há quanto tempo foi a última sincronização. @param visto Instante, em ms, ou zero. */
function faz(visto: number): string {
  const minutos = Math.floor((Date.now() - visto) / 60_000);
  return !visto ? "" : minutos < 1 ? "Sincronizado agora" : minutos < 60 ? `Sincronizado há ${minutos} min` : `Sincronizado há ${Math.floor(minutos / 60)} h`;
}
/** Aparelho conectado, com o botão de desfazer. @param id Aparelho. @param nome Nome. @param sobre Situação. */
const conectado = (id: string, nome: string, sobre: string): string => `<li data-chave="${e(id)}"><span><strong>${e(nome)}</strong>${sobre ? `<small>${e(sobre)}</small>` : ""}</span><button class="link perigo" data-a="desconectar:${e(id)}">Desconectar</button></li>`;

/** Parte dos ajustes que cuida do outro aparelho. @param estado Tela. */
function ajustesDaConexao({ conexao, aparelho }: Estado): string {
  const { pc, pareado, ocupada, visto, longe, relogioTorto } = conexao;
  if (aparelho.computador) return `<h3>Celular</h3>${pc?.aparelhos.length ? `<ul class="conectados">${pc.aparelhos.map(({ id, nome }) => conectado(id, nome, "")).join("")}</ul><p>${faz(visto) || "Abra o Planner no celular, no mesmo Wi-Fi, para sincronizar."}</p>` : `<p>Use o mesmo caderno no celular, sem criar conta. Tudo passa só pelo seu Wi-Fi.</p>`}<div class="fim"><button class="acao" data-a="folha:celular">Conectar celular</button></div>`;
  if (!aparelho.celular) return "";
  if (!pareado) return `<h3>Computador</h3><p>Use o mesmo caderno no computador, sem criar conta. Tudo passa só pelo seu Wi-Fi.</p><div class="fim"><button class="acao" data-a="folha:computador">Conectar ao computador</button></div>`;
  return `<h3>Computador</h3><ul class="conectados">${conectado(pareado.id, pareado.nome, ocupada === "sincronizando" ? "Sincronizando…" : faz(visto))}</ul>
    ${relogioTorto ? `<p class="erro">O relógio do celular e o do computador estão diferentes. Acerte a hora dos dois para a mudança mais nova valer.</p>` : longe ? `<p>Fora de alcance agora. Sincroniza sozinho quando os dois estiverem no mesmo Wi-Fi com o Planner aberto.</p>` : ""}<div class="fim"><button class="acao" data-a="sincronizar"${ocupada ? " disabled" : ""}>Sincronizar agora</button></div>`;
}
/** Código e QR Code para conectar um celular. @param estado Tela. */
function folhaCelular({ conexao: { convite, erro } }: Estado): string {
  return `<h2>Conectar celular</h2>${erro ? `<p class="erro" role="alert">${e(erro)}</p>` : ""}${convite ? `<div class="convite">${convite.qr}<div><p>Aponte a câmera do celular para o QR Code. O Planner já precisa estar instalado nele.</p><p>Se a câmera não abrir o app, entre em <strong>Ajustes › Conectar ao computador</strong> no celular e digite:</p><output class="codigo">${convite.codigo.slice(0, 4)} ${convite.codigo.slice(4)}</output></div></div>
    <p>${convite.qr ? "" : "Este computador está sem rede. Conecte-o ao Wi-Fi do celular. "}Se o Windows perguntar sobre o firewall, permita em <strong>redes privadas</strong>.</p>` : erro ? "" : `<p class="vazio-curto">Preparando o código…</p>`}`;
}
/** Conectar este celular ao computador. @param estado Tela. */
function folhaComputador({ conexao: { achados, escolhido, lido, ocupada, erro } }: Estado): string {
  const falha = erro ? `<p class="erro" role="alert">${e(erro)}</p>` : "", conectando = ocupada === "conectando";
  if (lido) return `<h2>Conectar a este computador?</h2><p>Os cadernos dos dois serão somados e ficarão iguais. Aceite só se o QR Code estava na tela do seu computador.</p>${falha}<div class="fim"><button class="acao forte" data-foco data-a="aceitar-convite"${ocupada ? " disabled" : ""}>${conectando ? "Conectando…" : "Conectar"}</button><button class="acao" data-a="fechar-folha">Agora não</button></div>`;
  if (!achados?.length) return `<h2>Conectar ao computador</h2><p>No Planner do computador, abra <strong>Ajustes › Conectar celular</strong> e deixe o código na tela. Os dois precisam estar no mesmo Wi-Fi.</p>${falha}${achados && ocupada !== "procurando" ? `<p class="vazio-curto">Não achei nenhum computador esperando.</p>` : ""}<div class="fim"><button class="acao forte" data-foco data-a="procurar"${ocupada ? " disabled" : ""}>${ocupada === "procurando" ? "Procurando…" : "Procurar de novo"}</button></div>`;
  return `<form data-form="codigo"><h2>Conectar ao computador</h2>${achados.length > 1 ? `<fieldset><legend>Qual computador?</legend>${achados.map(({ id, nome }) => ficha(`escolher:${id}`, id === escolhido, nome)).join("")}</fieldset>` : `<p>Achei <strong>${e(achados[0]!.nome)}</strong>.</p>`}
    <label class="campo"><span>Código que está na tela dele</span><input class="codigo" data-foco name="codigo" required maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="ABCD 2345"></label>${falha}<div class="fim"><button class="acao forte"${conectando ? " disabled" : ""}>${conectando ? "Conectando…" : "Conectar"}</button></div></form>`;
}

/** Ajustes. @param estado Tela. */
function folhaAjustes(estado: Estado): string {
  const { caderno, aparelho, conexao } = estado;
  const perfil = caderno.perfil!;
  /** Chave de ligar e desligar. @param acao Ação. @param ligado Estado. @param nome Texto. @param sobre Explicação. */
  const chave = (acao: string, ligado: boolean, nome: string, sobre: string): string => `<button class="chave" role="switch" aria-checked="${ligado}" data-a="${acao}"><span><strong>${nome}</strong><small>${sobre}</small></span><i></i></button>`;
  return `<h2>Ajustes</h2><label class="campo"><span>Seu nome</span><input data-campo="nome" maxlength="${LIMITES.nome}" autocomplete="off" value="${e(perfil.nome)}"></label>
    ${aparelho.tipo === "web" ? "" : chave("ajuste:lembretes", perfil.lembretes, "Lembretes", "Avisa na hora das tarefas com horário")}${aparelho.tipo === "android" ? chave("ajuste:vibrar", perfil.vibrar, "Vibrar ao tocar", "Segue também o ajuste do celular") : ""}${conexao.pc ? chave("bandeja", conexao.pc.bandeja, "Continuar ao lado do relógio", "Ao fechar a janela, os lembretes e a sincronização seguem funcionando") : ""}
    ${ajustesDaConexao(estado)}
    <h3>Cópia em arquivo</h3><p>Serve de segurança e também leva o caderno a outro aparelho. Ao juntar, as mudanças dos dois são somadas.</p>
    <div class="fim"><button class="acao" data-a="exportar">Guardar uma cópia</button><label class="acao">Juntar com uma cópia<input type="file" accept=".json,application/json" data-campo="importar" class="so-leitor"></label></div>
    ${aparelho.tipo === "windows" ? "" : `<h3>Introdução</h3><div class="fim"><button class="acao" data-a="introducao">Ver a introdução</button></div>`}`;
}

/** Conteúdo do painel aberto. @param estado Tela. */
export function folha(estado: Estado): string {
  const { folha: aberta, caderno, hoje, dia } = estado;
  if (!aberta) return "";
  const ano = anoDaTrilha(hoje), carta = caderno.cartas[String(ano)];
  /** Desenho de cada painel. */
  const conteudo = (): string => {
    switch (aberta.tipo) {
      case "tarefa": return folhaTarefa(estado, aberta.rascunho);
      case "dia": return folhaDia(estado, aberta.dia);
      case "ajustes": return folhaAjustes(estado);
      case "celular": return folhaCelular(estado);
      case "computador": return folhaComputador(estado);
      case "cesto": { const feitas = tarefasDe(caderno, dia).filter((uma) => uma.feita); return `<h2>No cesto</h2>${feitas.length ? `<p>${maisDe(feitas.length, "tarefa concluída", "tarefas concluídas")}. Toque na marca para pendurar de novo.</p><ul class="lista">${feitas.map((uma) => linhaDeTarefa(estado, uma)).join("")}</ul>` : `<p class="vazio-curto">Conclua uma tarefa ou arraste até aqui.</p>`}`; }
      case "sobras": { const lista = sobras(caderno, hoje); return `<h2>Ficou de outros dias</h2><ul class="restos-lista">${lista.map((uma) => `<li data-chave="${e(uma.id)}"><span>${e(uma.titulo)}<small>${e(curta(uma.dia!, hoje))}</small></span><div><button data-a="mover:${e(uma.id)}:hoje">Hoje</button><button data-a="mover:${e(uma.id)}:algum">Algum dia</button><button data-a="feita:${e(uma.id)}">Já fiz</button><button data-a="soltar:${e(uma.id)}">Soltar</button></div></li>`).join("")}</ul>`; }
      case "ovo": return `<h2>Escolher ovo</h2><p>Cada linha espera por você de onde parou.</p>${ovos(caderno.perfil!.pet, "pet")}`;
      case "linha": { const linha = aberta.id ? caderno.linhas[aberta.id] : undefined, usadas = new Set(linhasVivas(caderno).map((uma) => uma.cor)), livre = linha?.cor ?? CORES.find((cor) => !usadas.has(cor)) ?? "ambar"; return `<form data-form="linha:${e(aberta.id ?? "")}"><h2>${linha ? "Editar linha" : "Nova linha"}</h2><label class="campo"><span>Nome</span><input data-foco name="nome" maxlength="${LIMITES.nome}" required autocomplete="off" value="${e(linha?.nome ?? "")}" placeholder="Saúde"></label>
        <fieldset class="cores"><legend>Cor</legend>${CORES.map((cor) => `<label><input type="radio" name="cor" value="${cor}"${cor === livre ? " checked" : ""}>${peca(`botao-${cor}`)}<span class="so-leitor">${cor}</span></label>`).join("")}</fieldset><div class="fim"><button class="acao forte">Salvar</button>${linha ? `<button type="button" class="link perigo" data-a="apagar-linha:${e(linha.id)}">Excluir linha</button>` : ""}</div></form>`; }
      case "carta": return carta && !carta.apagado ? `<h2>Sua carta para ${ano}</h2><p class="carta">${e(carta.texto)}</p>` : `<form data-form="carta"><h2>Carta para 31 de dezembro de ${ano}</h2><label class="campo"><span>Ela fica lacrada até o último dia do ano.</span><textarea data-foco name="texto" rows="7" required maxlength="${LIMITES.carta}" placeholder="Oi, eu do futuro…"></textarea></label><div class="fim"><button class="acao forte">Lacrar</button></div></form>`;
    }
  };
  return `<div class="veu" data-a="fechar-folha"></div><section class="folha" role="dialog" aria-modal="true" data-chave="folha-${aberta.tipo}"><button class="redondo fechar" data-a="fechar-folha" aria-label="Fechar">${icone("fechar")}</button><div class="folha-miolo">${conteudo()}</div></section>`;
}
