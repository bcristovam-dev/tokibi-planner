/** O varal: as tarefas do dia penduradas de manhã, à tarde e à noite. */
import { PERIODOS, tarefasDe } from "../nucleo/caderno.ts";
import { curta, feriados, maiuscula, MESES, partes, SEMANA, diaDaSemana, semanaDe, somar } from "../nucleo/datas.ts";
import type { Periodo, Tarefa } from "../nucleo/tipos.ts";
import { e } from "../interface/morfo.ts";
import type { Estado } from "../interface/estado.ts";
import { ateVirar, bichinho, corDe, falaDoPet, formaAtual, icone, NOME_DO_PERIODO, peca, vespera } from "./comum.ts";

/** Horas em que cada parte do dia começa e termina. */
const HORAS: Record<Periodo, readonly [number, number]> = { manha: [5, 12], tarde: [12, 18], noite: [18, 24] };
/** Morro de feltro que separa uma faixa da outra. A cor vem da faixa. */
export const ONDA = `<svg class="onda" viewBox="0 0 400 26" preserveAspectRatio="none" aria-hidden="true"><path class="onda-cheia" d="M0 27V13C50 1 110 0 180 11S330 25 400 8V27Z"/><path class="ponto" d="M0 21C50 9 110 8 180 19S330 33 400 16"/></svg>`;

/** Um pano pendurado. @param estado Tela. @param uma Tarefa. */
const pano = (estado: Estado, uma: Tarefa): string => `<li class="pano cor-${corDe(estado.caderno, uma.linha)}${uma.hora ? " com-hora" : ""}" data-chave="${e(uma.id)}" data-arrasta="${e(uma.id)}">
  ${peca("prendedor", "prendedor um")}${peca("prendedor", "prendedor dois")}
  <button class="pano-corpo" data-a="editar:${e(uma.id)}"><strong>${e(uma.titulo)}</strong></button>
  <span class="pano-pe">${uma.hora ? `<b>${e(uma.hora)}</b>` : uma.serie ? icone("repete") : "<b></b>"}<button class="recolher" data-a="feita:${e(uma.id)}" aria-label="Concluir ${e(uma.titulo)}">${icone("certo")}</button></span></li>`;

/** Uma faixa do céu com a corda. @param estado Tela. @param periodo Parte do dia. @param lista Tarefas abertas dela. */
function faixa(estado: Estado, periodo: Periodo, lista: readonly Tarefa[]): string {
  const [de, ate] = HORAS[periodo], hora = Math.max(estado.relogio, 5), agora = estado.dia === estado.hoje && hora >= de && hora < ate, andou = Math.round(((hora - de) / (ate - de)) * 100);
  const astro = agora ? `<span class="astro" style="--andou:${andou}">${peca(periodo === "noite" ? "lua" : "sol")}</span>` : "";
  return `<section class="faixa ${periodo}${agora ? " agora" : ""}${lista.length ? "" : " vazia"}" data-chave="${periodo}" data-solta="periodo:${periodo}" aria-label="${NOME_DO_PERIODO[periodo]}">
    ${periodo === "manha" ? "" : ONDA}${periodo === "manha" ? peca("nuvem", "nuvem um") + peca("nuvem", "nuvem dois") : periodo === "noite" ? `<i class="estrelas" aria-hidden="true"></i>` : ""}${astro}
    <h2>${NOME_DO_PERIODO[periodo]}</h2>
    <div class="rolo"><ul class="corda">${lista.map((uma) => pano(estado, uma)).join("")}<li class="vaga" data-chave="vaga"><button data-a="nova:${periodo}">${lista.length ? "+" : "Pendurar"}<span class="so-leitor"> tarefa de ${NOME_DO_PERIODO[periodo].toLowerCase()}</span></button></li></ul></div></section>`;
}

/** Bolsinhos da semana ao lado do varal, para arrastar a outro dia. Só aparecem em janelas largas. @param estado Tela. */
const lateral = (estado: Estado): string => `<aside class="lateral" aria-label="Mandar para outro dia"><h2>Outro dia</h2>${[...semanaDe(estado.dia), ...semanaDe(somar(estado.dia, 7))].filter((dia) => dia >= estado.hoje && dia !== estado.dia).slice(0, 6).map((dia) => {
  const quantas = tarefasDe(estado.caderno, dia).length;
  return `<button class="bolsinho" data-chave="${dia}" data-solta="dia:${dia}" data-a="abrir-dia:${dia}"><span>${maiuscula(curta(dia, estado.hoje))}</span>${quantas ? `<b>${quantas}</b>` : ""}</button>`;
}).join("")}<button class="bolsinho sem-data" data-solta="dia:" data-a="folha:algum-dia"><span>Algum dia</span>${tarefasDe(estado.caderno, null).length ? `<b>${tarefasDe(estado.caderno, null).length}</b>` : ""}</button></aside>`;

/** Tela Hoje. @param estado Tela. */
export function telaHoje(estado: Estado): string {
  const { caderno, dia, hoje } = estado, lista = tarefasDe(caderno, dia), feitas = lista.filter((uma) => uma.feita).length, fala = falaDoPet(estado), [ano, mes, numero] = partes(dia);
  const festa = vespera(hoje) || hoje.endsWith("-01-01"), feriado = feriados(ano)[dia];
  const quando = dia === hoje ? (vespera(hoje) ? `Faltam ${ateVirar(estado)} para ${ano + 1}` : feriado ?? "Hoje") : [maiuscula(curta(dia, hoje).split(",")[0]!), feriado].filter(Boolean).join(" · ");
  return `<div class="tela-hoje${festa && dia === hoje ? " em-festa" : ""}">
    <header class="topo"><button class="redondo" data-a="andar-dia:-1" aria-label="Dia anterior">${icone("antes")}</button>
      <div><h1>${maiuscula(SEMANA[diaDaSemana(dia)]!)}, ${numero} de ${MESES[mes - 1]!}</h1><p>${e(quando)}${dia === hoje ? "" : ` · <button class="link" data-a="hoje">Voltar para hoje</button>`}</p></div>
      <button class="redondo" data-a="andar-dia:1" aria-label="Próximo dia">${icone("depois")}</button></header>
    ${festa && dia === hoje ? `<div class="bandeirinhas" aria-hidden="true"></div>` : ""}
    <div class="varal"><div class="faixas">${PERIODOS.map((periodo) => faixa(estado, periodo, lista.filter((uma) => uma.periodo === periodo && !uma.feita))).join("")}
      <footer class="chao">${ONDA}
        <button class="pet-botao" data-a="carinho" aria-label="Fazer carinho">${bichinho(formaAtual(caderno), estado.gesto ?? fala.gesto)}</button>
        <div class="fala"><p>${e(fala.texto)}</p>${fala.acao ? `<button data-a="${e(fala.acao[1])}">${e(fala.acao[0])}</button>` : ""}</div>
        <button class="cesto" data-solta="cesto" data-a="folha:cesto" aria-label="Cesto: ${feitas} de ${lista.length} concluídas">${feitas ? `<i class="dobrados">${lista.filter((uma) => uma.feita).slice(0, 4).map((uma) => `<i class="cor-${corDe(caderno, uma.linha)}"></i>`).join("")}</i>` : ""}${peca("cesto")}<b>${feitas}/${lista.length}</b></button>
      </footer></div>${lateral(estado)}</div></div>`;
}
