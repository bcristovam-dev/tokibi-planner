/** O canto do companheiro: cenário, evolução e coleção. */
import { linhaDoPet, LINHAS_DO_PET, nivelDe, proximaForma } from "../nucleo/pets.ts";
import { e } from "../interface/morfo.ts";
import type { Estado } from "../interface/estado.ts";
import { bichinho, falaDoPet, formaAtual, icone, maisDe } from "./comum.ts";

const CENAS = { mesa: "Mesa", quarto: "Quarto", enseada: "Enseada", trapiche: "Trapiche", acampamento: "Acampamento", natal: "Natal" } as const;

/** Tela do companheiro. @param estado Tela. */
export function telaPet(estado: Estado): string {
  const { caderno } = estado, perfil = caderno.perfil!, linha = linhaDoPet(perfil.pet), nivel = nivelDe(caderno.dias, perfil.pet), forma = formaAtual(caderno), proxima = proximaForma(perfil.pet, nivel), fala = falaDoPet({ ...estado, toques: estado.toques || 1 });
  const base = forma.nivel, porcento = proxima ? Math.round(((nivel - base) / (proxima.nivel - base)) * 100) : 100;
  const tidas = LINHAS_DO_PET.reduce((soma, uma) => { const n = nivelDe(caderno.dias, uma.id); return soma + (n || uma.id === perfil.pet ? uma.formas.filter((f) => f.nivel <= n).length : 0); }, 0);
  return `<div class="tela-pet"><header class="topo"><button class="redondo" data-a="tela:hoje" aria-label="Voltar para hoje">${icone("antes")}</button><div><h1>${e(forma.nome)}</h1><p>${e(linha.sobre)}</p></div><button class="redondo" data-a="folha:ajustes" aria-label="Ajustes">${icone("ajustes")}</button></header>
    <div class="canto"><section class="palco" style="background-image:url('arte/cenas/${e(perfil.cena)}.webp')"><p class="balao">${e(fala.texto)}</p><button class="pet-botao" data-a="carinho" aria-label="Fazer carinho">${bichinho(forma, estado.gesto ?? "parado")}</button></section>
      <section class="ficha"><h2>${nivel ? maisDe(nivel, "dia costurado", "dias costurados") : "Quase nascendo"}</h2><div class="barra" role="img" aria-label="${porcento}% até a próxima forma"><i style="width:${porcento}%"></i></div>
        <p>${proxima ? (nivel ? `${proxima.nome} chega em ${maisDe(proxima.nivel - nivel, "dia", "dias")}.` : `${proxima.nome} nasce no primeiro dia que você costurar.`) : "Chegou à forma lendária. Escolha outro ovo para continuar a coleção."}</p>
        ${nivel >= 10 || !nivel ? `<button class="acao" data-a="folha:ovo">${nivel ? "Escolher outro ovo" : "Trocar de ovo"}</button>` : ""}</section>
      <section class="cenas"><h2>Cenário</h2><div>${Object.entries(CENAS).map(([id, nome]) => `<button data-a="cena:${id}" aria-pressed="${perfil.cena === id}"><img src="arte/cenas/${id}.webp" alt="" loading="lazy"><span>${nome}</span></button>`).join("")}</div></section>
      <section class="colecao"><h2>Coleção <small>${tidas} de 25</small></h2>${LINHAS_DO_PET.map((uma) => {
        const n = nivelDe(caderno.dias, uma.id), comecou = n > 0 || uma.id === perfil.pet;
        return `<div class="prateleira" style="--cor:${uma.cor}"><h3>${uma.nome}</h3><ul>${uma.formas.map((f) => { const tem = comecou && f.nivel <= n; return `<li class="${tem ? "" : "falta"}"><img src="arte/formas/${f.retrato}.webp" alt="" loading="lazy"><span>${tem ? e(f.nome) : f.nivel ? maisDe(f.nivel, "dia", "dias") : "Ovo"}</span></li>`; }).join("")}</ul></div>`;
      }).join("")}</section></div></div>`;
}
