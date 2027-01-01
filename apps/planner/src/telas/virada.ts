/** Abertura: escolher o ovo, as linhas e escrever a carta para o fim do ano. */
import { anoDaTrilha } from "../nucleo/datas.ts";
import { LINHAS_DO_PET, linhaDoPet } from "../nucleo/pets.ts";
import { CORES, LIMITES } from "../nucleo/caderno.ts";
import { e } from "../interface/morfo.ts";
import type { Estado } from "../interface/estado.ts";
import { bichinho, icone, peca } from "./comum.ts";

/** Sugestões de linhas. A ordem define a cor. */
export const SUGESTOES = ["Trabalho", "Saúde", "Estudos", "Criar", "Casa", "Gente querida"] as const;

/** Escolha de ovo, usada também para trocar depois. @param escolhido Linha marcada. @param acao Ação de cada botão. */
export const ovos = (escolhido: string, acao: string): string => `<div class="ovos">${LINHAS_DO_PET.map((uma) => `<button data-a="${acao}:${uma.id}" aria-pressed="${uma.id === escolhido}" style="--cor:${uma.cor}">${bichinho(uma.formas[0]!, uma.id === escolhido ? "festa" : "parado", "ovo")}<strong>${uma.nome}</strong></button>`).join("")}</div>`;

/** Tela de abertura. @param estado Tela. */
export function telaVirada({ virada, hoje, aparelho }: Estado): string {
  const ano = anoDaTrilha(hoje), { passo, pet, nome, linhas, carta } = virada;
  const corpo = [
    () => `<h1>${ano} vai ser costurado<br>um dia de cada vez</h1><p>Escolha quem costura com você. O ovo choca quando você fechar o primeiro dia.</p>${ovos(pet, "v-pet")}<p class="sobre">${e(linhaDoPet(pet).sobre)}</p>${aparelho.celular ? `<button class="link" data-a="folha:computador">Já uso o Planner no computador</button>` : aparelho.computador ? `<button class="link" data-a="folha:celular">Já uso o Planner no celular</button>` : ""}`,
    () => `<h1>Quais linhas vão<br>costurar o seu ano?</h1><p>Cada parte da vida tem uma cor. No fim do ano, a trilha mostra para onde foram os seus dias.</p>
      <div class="escolhas">${SUGESTOES.map((uma, indice) => `<button data-a="v-linha:${indice}" class="cor-${CORES[indice]}" aria-pressed="${linhas.includes(uma)}">${peca(`novelo-${CORES[indice]}`)}<span>${uma}</span></button>`).join("")}</div>
      <label class="campo"><span>Como a gente te chama? <small>opcional</small></span><input data-campo="v-nome" maxlength="${LIMITES.nome}" autocomplete="given-name" value="${e(nome)}"></label>`,
    () => `<div class="envelope">${peca("envelope")}</div><h1>Uma carta para<br>31 de dezembro de ${ano}</h1><p>O que você quer ter vivido até lá? Ela fica lacrada até o último dia.</p>
      <label class="campo"><span class="so-leitor">Sua carta</span><textarea data-campo="v-carta" rows="6" maxlength="${LIMITES.carta}" placeholder="Oi, eu do futuro…">${e(carta)}</textarea></label>`,
  ][passo]!();
  return `<div class="tela-virada"><div class="bandeirinhas" aria-hidden="true"></div><div class="miolo" data-chave="passo-${passo}">${corpo}</div>
    <footer><span class="pontos" aria-label="Passo ${passo + 1} de 3">${[0, 1, 2].map((indice) => `<i class="${indice <= passo ? "feito" : ""}"></i>`).join("")}</span>${passo ? `<button class="redondo" data-a="v-passo:-1" aria-label="Voltar">${icone("antes")}</button>` : ""}
      <button class="acao forte" data-a="v-passo:1">${passo < 2 ? "Continuar" : carta.trim() ? "Lacrar e começar" : "Começar sem carta"}</button></footer></div>`;
}
