/** Arrastar tarefas com mouse ou dedo. No toque, começa depois de segurar um pouco, para a rolagem continuar livre. */

const SEGURAR_MS = 240, FOLGA_PX = 6;

/**
 * Liga o arrasto em tudo que tem `data-arrasta`; os destinos são os elementos com `data-solta`.
 * @param raiz Elemento que contém a tela. @param soltou Recebe o identificador e o destino. @param pegou Avisa que algo foi pego, para vibrar.
 */
export function ligarArrasto(raiz: HTMLElement, soltou: (id: string, destino: string) => void, pegou: () => void): void {
  let origem: HTMLElement | null = null, fantasma: HTMLElement | null = null, alvo: Element | null = null;
  let inicio = { x: 0, y: 0 }, folga = { x: 0, y: 0 }, espera = 0, ponteiro = -1, segurarClique = false;

  /** Destaca o destino embaixo do ponteiro. @param x Posição. @param y Posição. */
  const mirar = (x: number, y: number): void => {
    const novo = document.elementFromPoint(x, y)?.closest("[data-solta]") ?? null;
    if (novo === alvo) return;
    alvo?.removeAttribute("data-mira");
    alvo = novo;
    alvo?.setAttribute("data-mira", "");
  };
  /** Tira a peça do lugar e a prende ao ponteiro. */
  const pegar = (): void => {
    if (!origem) return;
    const caixa = origem.getBoundingClientRect();
    folga = { x: inicio.x - caixa.left, y: inicio.y - caixa.top };
    fantasma = origem.cloneNode(true) as HTMLElement;
    fantasma.removeAttribute("data-chave");
    fantasma.setAttribute("aria-hidden", "true");
    fantasma.classList.add("fantasma");
    fantasma.style.cssText += `;width:${caixa.width}px;height:${caixa.height}px;left:${caixa.left}px;top:${caixa.top}px`;
    document.body.append(fantasma);
    origem.setAttribute("data-fora", "");
    raiz.setAttribute("data-arrastando", "");
    pegou();
  };
  /** Encerra e, se houver destino, entrega. @param entregar Soltou de verdade ou foi cancelado. */
  const largar = (entregar: boolean): void => {
    clearTimeout(espera);
    const id = origem?.dataset.arrasta, destino = alvo?.getAttribute("data-solta");
    origem?.removeAttribute("data-fora");
    alvo?.removeAttribute("data-mira");
    raiz.removeAttribute("data-arrastando");
    if (fantasma) { segurarClique = true; setTimeout(() => { segurarClique = false; }, 60); }
    const valeu = Boolean(fantasma) && entregar;
    fantasma?.remove();
    origem = fantasma = alvo = null;
    ponteiro = -1;
    if (valeu && id && destino) soltou(id, destino);
  };

  raiz.addEventListener("pointerdown", (evento) => {
    const peca = (evento.target as Element).closest<HTMLElement>("[data-arrasta]");
    if (!peca || evento.button !== 0 || origem) return;
    origem = peca;
    ponteiro = evento.pointerId;
    inicio = { x: evento.clientX, y: evento.clientY };
    if (evento.pointerType !== "mouse") espera = window.setTimeout(pegar, SEGURAR_MS);
  });
  window.addEventListener("pointermove", (evento) => {
    if (evento.pointerId !== ponteiro || !origem) return;
    const andou = Math.hypot(evento.clientX - inicio.x, evento.clientY - inicio.y);
    if (!fantasma) {
      if (andou < FOLGA_PX) return;
      if (evento.pointerType !== "mouse") { clearTimeout(espera); origem = null; ponteiro = -1; return; }
      pegar();
    }
    fantasma!.style.left = `${evento.clientX - folga.x}px`;
    fantasma!.style.top = `${evento.clientY - folga.y}px`;
    mirar(evento.clientX, evento.clientY);
  });
  window.addEventListener("pointerup", (evento) => { if (evento.pointerId === ponteiro) largar(true); });
  window.addEventListener("pointercancel", (evento) => { if (evento.pointerId === ponteiro) largar(false); });
  // Com a peça na mão, o dedo não rola a página nem abre o menu do sistema.
  window.addEventListener("touchmove", (evento) => { if (fantasma) evento.preventDefault(); }, { passive: false });
  raiz.addEventListener("contextmenu", (evento) => { if (origem) evento.preventDefault(); });
  raiz.addEventListener("dragstart", (evento) => evento.preventDefault());
  raiz.addEventListener("click", (evento) => { if (segurarClique) { evento.preventDefault(); evento.stopPropagation(); } }, true);
}
