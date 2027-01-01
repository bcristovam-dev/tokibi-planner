/** Atualiza a página a partir de um texto HTML mexendo só no que mudou: imagens animadas, rolagem e foco continuam onde estavam. */

/** Iguala os atributos de um elemento aos de outro. @param atual Na página. @param novo Modelo. */
function atributos(atual: Element, novo: Element): void {
  for (const { name } of [...atual.attributes]) if (!novo.hasAttribute(name)) atual.removeAttribute(name);
  for (const { name, value } of novo.attributes) if (atual.getAttribute(name) !== value) atual.setAttribute(name, value);
}
/** Identidade de um nó entre irmãos, dada por `data-chave`. @param no Nó. */
const chave = (no: Node): string | null => (no instanceof Element ? no.getAttribute("data-chave") : null);

/** Iguala os filhos de um elemento aos de outro, reaproveitando os que têm a mesma chave ou o mesmo tipo na mesma posição. @param atual Na página. @param novo Modelo, que perde os filhos usados. */
function filhos(atual: Node, novo: Node): void {
  const comChave = new Map<string, Element>();
  for (const no of atual.childNodes) { const id = chave(no); if (id) comChave.set(id, no as Element); }
  let vez = atual.firstChild;
  // Percorre os filhos do modelo; `vez` aponta o próximo filho da página ainda não conferido.
  for (const modelo of [...novo.childNodes]) {
    const id = chave(modelo), igual = id ? comChave.get(id) : vez && !chave(vez) && vez.nodeName === modelo.nodeName ? vez : null;
    if (!igual) { atual.insertBefore(modelo, vez); continue; }
    if (igual === vez) vez = vez!.nextSibling;
    else atual.insertBefore(igual, vez);
    if (igual instanceof Element) { atributos(igual, modelo as Element); if (igual.tagName !== "TEXTAREA") filhos(igual, modelo); }
    else if (igual.nodeValue !== modelo.nodeValue) igual.nodeValue = modelo.nodeValue;
  }
  while (vez) { const proximo = vez.nextSibling; vez.remove(); vez = proximo; }
}
/** Mostra um HTML dentro de um elemento. @param alvo Elemento da página. @param html Conteúdo novo, com os textos do usuário já escapados. */
export function mostrar(alvo: Element, html: string): void {
  const modelo = document.createElement("template");
  modelo.innerHTML = html;
  filhos(alvo, modelo.content);
}
/** Protege um texto do usuário para entrar no HTML. @param texto Texto. */
export const e = (texto: string | number): string => String(texto).replace(/[&<>"']/g, (sinal) => `&#${sinal.charCodeAt(0)};`);
