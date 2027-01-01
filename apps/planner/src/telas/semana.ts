/** A semana como um organizador de parede: um bolso por dia e um para o que não tem data. */
import { tarefasDe } from "../nucleo/caderno.ts";
import { diaDaSemana, feriados, maiuscula, MESES, partes, SEMANA, semanaDe } from "../nucleo/datas.ts";
import type { Tarefa } from "../nucleo/tipos.ts";
import { e } from "../interface/morfo.ts";
import type { Estado } from "../interface/estado.ts";
import { botaoDoDia, corDe, icone, maisDe } from "./comum.ts";

/** Tiras de pano que aparecem para fora do bolso. @param estado Tela. @param lista Tarefas. @param cabem Quantas mostrar. */
const tiras = (estado: Estado, lista: readonly Tarefa[], cabem: number): string => lista.slice(0, cabem).map((uma) => `<span class="tira cor-${corDe(estado.caderno, uma.linha)}${uma.feita ? " feita" : ""}" data-chave="${e(uma.id)}" data-arrasta="${e(uma.id)}">${uma.hora ? `<b>${uma.hora}</b> ` : ""}${e(uma.titulo)}</span>`).join("");

/** Um bolso. @param estado Tela. @param dia Data. */
function bolso(estado: Estado, dia: string): string {
  const { caderno, hoje } = estado, lista = tarefasDe(caderno, dia).sort((a, b) => Number(Boolean(a.feita)) - Number(Boolean(b.feita))), abertas = lista.filter((uma) => !uma.feita).length, costurado = caderno.dias[dia], [ano, , numero] = partes(dia), feriado = feriados(ano)[dia];
  const resumo = lista.length ? (abertas ? maisDe(abertas, "aberta", "abertas") : "Tudo feito") : dia < hoje ? "Sem tarefas" : "Livre";
  return `<section class="bolso${dia === hoje ? " de-hoje" : dia < hoje ? " passou" : ""}" data-chave="${dia}" data-solta="dia:${dia}">
    <div class="bolso-dentro">${lista.length > 3 ? `<span class="mais">+${lista.length - 3}</span>` : ""}${tiras(estado, lista, 3)}</div>
    <button class="bolso-frente" data-a="folha-dia:${dia}">${costurado && !costurado.apagado ? `<i class="botao-do-bolso">${botaoDoDia(caderno, costurado)}</i>` : ""}<strong>${maiuscula(SEMANA[diaDaSemana(dia)]!)}</strong><b>${numero}</b><small>${e(feriado ?? resumo)}</small></button></section>`;
}

/** Tela Semana. @param estado Tela. */
export function telaSemana(estado: Estado): string {
  const dias = semanaDe(estado.semana), [, mesA, a] = partes(dias[0]!), [, mesB, b] = partes(dias[6]!), soltas = tarefasDe(estado.caderno, null).filter((uma) => !uma.feita);
  return `<div class="tela-semana"><header class="topo"><button class="redondo" data-a="andar-semana:-7" aria-label="Semana anterior">${icone("antes")}</button>
      <div><h1>${a}${mesA === mesB ? "" : ` de ${MESES[mesA - 1]!.slice(0, 3)}`} a ${b} de ${MESES[mesB - 1]!}</h1><p>${dias.includes(estado.hoje) ? "Esta semana" : `<button class="link" data-a="esta-semana">Voltar para esta semana</button>`}</p></div>
      <button class="redondo" data-a="andar-semana:7" aria-label="Próxima semana">${icone("depois")}</button></header>
    <div class="painel-de-bolsos">${dias.map((dia) => bolso(estado, dia)).join("")}
      <section class="bolso sem-data" data-chave="algum" data-solta="dia:"><div class="bolso-dentro">${soltas.length > 3 ? `<span class="mais">+${soltas.length - 3}</span>` : ""}${tiras(estado, soltas, 3)}</div>
        <button class="bolso-frente" data-a="folha:algum-dia"><strong>Algum dia</strong><small>${soltas.length ? maisDe(soltas.length, "ideia guardada", "ideias guardadas") : "Guarde aqui o que não tem data"}</small></button></section></div></div>`;
}
