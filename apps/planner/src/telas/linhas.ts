/** As linhas: áreas da vida ou objetivos, cada um com um novelo e os passos em pesponto. */
import { costurados } from "../nucleo/caderno.ts";
import { anoDaTrilha } from "../nucleo/datas.ts";
import type { Linha } from "../nucleo/tipos.ts";
import { e } from "../interface/morfo.ts";
import type { Estado } from "../interface/estado.ts";
import { icone, linhasVivas, maisDe, peca } from "./comum.ts";

/** Cartão de uma linha. @param estado Tela. @param linha Linha. */
function novelo(estado: Estado, linha: Linha): string {
  const dias = costurados(estado.caderno, anoDaTrilha(estado.hoje)).filter((dia) => dia.linhas.includes(linha.id)).length, feitos = linha.passos.filter((passo) => passo.feito).length;
  return `<section class="novelo cor-${linha.cor}" data-chave="${e(linha.id)}"><header>${peca(`novelo-${linha.cor}`)}<div><h2>${e(linha.nome)}</h2><p>${dias ? `Em ${maisDe(dias, "dia", "dias")} da trilha` : "Ainda sem dias na trilha"}${linha.passos.length ? ` · ${feitos} de ${linha.passos.length} passos` : ""}</p></div>
      <button class="redondo" data-a="folha-linha:${e(linha.id)}" aria-label="Editar ${e(linha.nome)}">${icone("lapis")}</button></header>
    <ol class="passos">${linha.passos.map((passo) => `<li class="${passo.feito ? "feito" : ""}" data-chave="${e(passo.id)}"><button class="marca" data-a="passo:${e(linha.id)}:${e(passo.id)}" aria-pressed="${Boolean(passo.feito)}" aria-label="${passo.feito ? "Reabrir" : "Concluir"} ${e(passo.texto)}">${passo.feito ? icone("certo") : ""}</button><span>${e(passo.texto)}</span>${passo.feito ? "" : `<button class="pendurar" data-a="pendurar:${e(linha.id)}:${e(passo.id)}">Pôr em hoje</button>`}</li>`).join("")}</ol>
    <form data-form="passo:${e(linha.id)}"><input name="texto" maxlength="120" autocomplete="off" aria-label="Novo passo em ${e(linha.nome)}" placeholder="Próximo passo"><button aria-label="Adicionar passo">+</button></form></section>`;
}
/** Tela Linhas. @param estado Tela. */
export function telaLinhas(estado: Estado): string {
  const linhas = linhasVivas(estado.caderno);
  return `<div class="tela-linhas"><header class="topo"><div><h1>Linhas</h1><p>As cores que costuram o seu ano</p></div><button class="acao" data-a="folha-linha">Nova linha</button></header>
    <div class="cesta-de-novelos">${linhas.map((linha) => novelo(estado, linha)).join("") || `<section class="vazio">${peca("novelo-ambar")}<h2>Nenhuma linha ainda</h2><p>Crie uma para cada parte da vida que você quer ver na trilha: saúde, trabalho, gente querida.</p></section>`}</div></div>`;
}
