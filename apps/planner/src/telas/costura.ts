/** Fechar o dia: resolver o que sobrou, dizer como foi e costurar o botão. */
import { linhasDoDia, tarefasDe } from "../nucleo/caderno.ts";
import { maiuscula, porExtenso } from "../nucleo/datas.ts";
import type { Gesto } from "../nucleo/pets.ts";
import type { Dia, Humor } from "../nucleo/tipos.ts";
import { e } from "../interface/morfo.ts";
import type { Estado } from "../interface/estado.ts";
import { bichinho, botaoDoDia, corDe, formaAtual, icone, maisDe } from "./comum.ts";

/** Como foi o dia, na cara do companheiro. */
export const HUMORES: readonly (readonly [Humor, string, Gesto])[] = [[1, "Embolado", "mal"], [2, "Puxado", "fraco"], [3, "Normal", "parado"], [4, "Gostoso", "carinho"], [5, "Memorável", "festa"]];

/** Tela de costurar um dia. @param estado Tela. */
export function telaCostura(estado: Estado): string {
  const { caderno, costura } = estado;
  if (!costura) return "";
  const { dia, humor, frase, pronto } = costura, forma = formaAtual(caderno), lista = tarefasDe(caderno, dia), abertas = lista.filter((uma) => !uma.feita), usadas = linhasDoDia(caderno, dia);
  const modelo: Dia = { id: dia, mudouEm: 0, humor, frase, linhas: usadas, pet: "arteiro" };
  if (pronto) return `<div class="tela-costura pronto"><div class="festa"><div class="botao-grande">${botaoDoDia(caderno, caderno.dias[dia] ?? modelo)}</div>${bichinho(forma, pronto.nasceu ? "nascer" : "festa")}
      <h1>${pronto.nasceu ? `${e(forma.nome)} nasceu!` : pronto.evoluiu ? `Agora ele é ${e(forma.nome)}!` : "Dia costurado"}</h1><p>${pronto.nasceu ? "O primeiro botão está na trilha, e o companheiro chegou junto." : maiuscula(porExtenso(dia)) + " já está na sua trilha."}</p>
      <button class="acao forte" data-a="tela:ano">Ver a trilha</button><button class="link" data-a="hoje">Voltar para hoje</button></div></div>`;
  return `<div class="tela-costura"><header class="topo"><button class="redondo" data-a="tela:hoje" aria-label="Voltar">${icone("antes")}</button><div><h1>Costurar o dia</h1><p>${maiuscula(porExtenso(dia))}</p></div></header>
    <div class="bancada"><div class="botao-grande">${botaoDoDia(caderno, modelo)}</div>
      <p class="de-que">${usadas.length ? `Feito com ${usadas.map((id) => `<b class="cor-${corDe(caderno, id)}">${e(caderno.linhas[id]?.nome ?? "")}</b>`).join(" ")}` : lista.some((uma) => uma.feita) ? "Feito com o que você recolheu hoje" : "Dia sem tarefa também entra na trilha"}</p>
      ${abertas.length ? `<section class="restos"><h2>${maisDe(abertas.length, "tarefa ficou", "tarefas ficaram")} no varal</h2>${abertas.length > 1 ? `<button class="acao" data-a="todas-amanha:${dia}">Levar todas para amanhã</button>` : ""}<ul>${abertas.map((uma) => `<li data-chave="${e(uma.id)}"><span>${e(uma.titulo)}</span><div><button data-a="mover:${e(uma.id)}:amanha">Amanhã</button><button data-a="mover:${e(uma.id)}:algum">Algum dia</button><button data-a="feita:${e(uma.id)}">Já fiz</button><button data-a="soltar:${e(uma.id)}">Soltar</button></div></li>`).join("")}</ul></section>` : ""}
      <fieldset class="humores"><legend>Como foi?</legend>${HUMORES.map(([valor, nome, gesto]) => `<button data-a="humor:${valor}" aria-pressed="${humor === valor}">${bichinho(forma, gesto, "carinha")}<span>${nome}</span></button>`).join("")}</fieldset>
      <label class="campo"><span>Uma frase para lembrar <small>opcional</small></span><input data-campo="frase" maxlength="200" autocomplete="off" value="${e(frase)}"></label>
      <button class="acao forte" data-a="concluir-costura">Costurar</button></div></div>`;
}
