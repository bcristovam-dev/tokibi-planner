/** A trilha: um botão por dia, costurados por um fio que atravessa os doze meses. */
import { costurados, tarefasDe } from "../nucleo/caderno.ts";
import { anoDaTrilha, diasNoMes, feriados, maiuscula, MESES, montar, porExtenso } from "../nucleo/datas.ts";
import { e } from "../interface/morfo.ts";
import type { Estado } from "../interface/estado.ts";
import { ateVirar, bichinho, botaoDoDia, formaAtual, icone, maisDe, peca, vespera } from "./comum.ts";

/** Botões por fileira e altura de cada fileira, na escala do desenho. */
const POR_FILEIRA = 8, LADO = 44, FILEIRA = 46;

/** Lugar de cada dia no caminho, que vai e volta como uma linha de costura. @param dias Dias do mês. @param mes Mês, para cada um ondular de um jeito. */
function caminho(dias: number, mes: number): { x: number; y: number }[] {
  return Array.from({ length: dias }, (_, indice) => {
    const fileira = Math.floor(indice / POR_FILEIRA), coluna = indice % POR_FILEIRA, x = fileira % 2 ? POR_FILEIRA - 1 - coluna : coluna;
    return { x: x * LADO + LADO / 2, y: fileira * FILEIRA + FILEIRA / 2 + Math.sin(x * 0.9 + mes) * 4 };
  });
}
/** Fio que passa pelos pontos, com curva nas viradas de fileira. @param pontos Lugares. */
const fio = (pontos: readonly { x: number; y: number }[]): string => pontos.map(({ x, y }, indice) => {
  if (!indice) return `M${x} ${y.toFixed(1)}`;
  const antes = pontos[indice - 1]!, lado = x > POR_FILEIRA * LADO / 2 ? 20 : -20;
  return y - antes.y > 24 ? `C${x + lado} ${(antes.y + 6).toFixed(1)} ${x + lado} ${(y - 6).toFixed(1)} ${x} ${y.toFixed(1)}` : `L${x} ${y.toFixed(1)}`;
}).join("");

/** Retalho de um mês. @param estado Tela. @param ano Ano. @param mes Mês, de 1 a 12. @param festas Feriados do ano. */
function retalho(estado: Estado, ano: number, mes: number, festas: Record<string, string>): string {
  const { caderno, hoje } = estado, dias = diasNoMes(ano, mes), pontos = caminho(dias, mes), largura = POR_FILEIRA * LADO, altura = Math.ceil(dias / POR_FILEIRA) * FILEIRA;
  const ate = pontos.filter((_, indice) => montar(ano, mes, indice + 1) <= hoje), prontos = pontos.filter((_, indice) => { const um = caderno.dias[montar(ano, mes, indice + 1)]; return um && !um.apagado; }).length;
  const botoes = pontos.map(({ x, y }, indice) => {
    const data = montar(ano, mes, indice + 1), costurado = caderno.dias[data], feito = costurado && !costurado.apagado, festa = festas[data], tem = !feito && data >= hoje && tarefasDe(caderno, data).some((uma) => !uma.serie);
    const nome = [porExtenso(data), festa, feito ? "costurado" : data < hoje ? "sem botão" : ""].filter(Boolean).join(", ");
    return `<button class="casa${feito ? " costurada" : ""}${data === hoje ? " de-hoje" : ""}${data < hoje ? " passou" : ""}${festa ? " feriado" : ""}${tem ? " tem" : ""}" style="left:${((x / largura) * 100).toFixed(2)}%;top:${((y / altura) * 100).toFixed(2)}%" data-a="folha-dia:${data}" aria-label="${e(nome)}" title="${e(nome)}">${feito ? botaoDoDia(caderno, costurado) + (costurado.humor === 5 ? peca("estrela", "brilho") : "") : indice + 1}</button>${data === hoje ? `<span class="aqui" style="left:${((x / largura) * 100).toFixed(2)}%;top:${((y / altura) * 100).toFixed(2)}%">${bichinho(formaAtual(caderno), "parado")}</span>` : ""}`;
  }).join("");
  return `<section class="retalho mes-${mes}" data-chave="${mes}" id="mes-${mes}" aria-label="${maiuscula(MESES[mes - 1]!)}"><h2>${maiuscula(MESES[mes - 1]!)}<small>${prontos ? `${prontos}/${dias}` : ""}</small></h2>
    <div class="caminho" style="aspect-ratio:${largura}/${altura}"><svg viewBox="0 0 ${largura} ${altura}" aria-hidden="true"><path class="trilho" d="${fio(pontos)}"/>${ate.length > 1 ? `<path class="passado" d="${fio(ate)}"/>` : ""}</svg>${botoes}</div></section>`;
}

/** Tela Ano. @param estado Tela. */
export function telaAno(estado: Estado): string {
  const { caderno, hoje } = estado, ano = anoDaTrilha(hoje), festas = feriados(ano), feitos = costurados(caderno, ano), zero = montar(ano - 1, 12, 31), virada = caderno.dias[zero], carta = caderno.cartas[String(ano)], prontos = feitos.length;
  const largada = virada && !virada.apagado;
  return `<div class="tela-ano"><header class="topo"><div><h1>A trilha de ${ano}</h1><p>${prontos ? maisDe(prontos, "dia costurado", "dias costurados") : "Cada dia que você fecha vira um botão"}</p></div></header>
    <div class="trilha"><section class="largada${vespera(hoje) ? " agora" : ""}"><button class="casa grande${largada ? " costurada" : ""}" data-a="folha-dia:${zero}" aria-label="Véspera, 31 de dezembro de ${ano - 1}">${largada ? botaoDoDia(caderno, virada) : peca("estrela")}</button>
        <div><h2>Largada</h2><p>${vespera(hoje) ? `${ano} começa em ${ateVirar(estado)}.` : `31 de dezembro de ${ano - 1}`}</p></div>${vespera(hoje) ? bichinho(formaAtual(caderno), "espera") : ""}</section>
      <div class="colcha">${Array.from({ length: 12 }, (_, indice) => retalho(estado, ano, indice + 1, festas)).join("")}</div>
      <section class="chegada">${peca("envelope")}<div><h2>Chegada</h2><p>${carta && !carta.apagado ? (hoje >= carta.abreEm ? "Sua carta já pode ser aberta." : `Sua carta abre em 31 de dezembro de ${ano}.`) : "Escreva uma carta para você ler no fim do ano."}</p>
        ${carta && !carta.apagado ? (hoje >= carta.abreEm ? `<button class="acao" data-a="folha:carta">Abrir a carta</button>` : "") : `<button class="acao" data-a="folha:carta">Escrever a carta</button>`}</div></section></div>
    ${vespera(hoje) ? "" : `<button class="ir-hoje" data-a="achar-hoje">${icone("volta")} Hoje</button>`}</div>`;
}
