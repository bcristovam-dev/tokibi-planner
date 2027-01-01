/**
 * Gera a lata do instalador: tampa, tampa dormindo, verso, interior e forminha, em `apps/instalador/tela/arte`.
 * O navegador desenha cor e relevo; `lata_metal.py` ilumina. Uso: node ferramentas/gerar-lata.mjs
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rodarPagina } from "./navegador.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url)), SAIDA = path.join(AQUI, "../apps/instalador/tela/arte"), PROVISORIA = mkdtempSync(path.join(tmpdir(), "tokibi-lata-"));
const FONTE = readFileSync(path.join(AQUI, "../apps/planner/public/arte/fontes/BagelFatOne-Latin.ttf")).toString("base64");

// ---------- Desenho, com o centro da lata em 0,0 e raio 640 ----------
/** Degradês e caminhos do texto em arco. */
const defs = `<defs><clipPath id="disco"><circle r="462"/></clipPath>
<linearGradient id="manha" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f8f9f"/><stop offset="1" stop-color="#8fe0dc"/></linearGradient><linearGradient id="tarde" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc864"/><stop offset="1" stop-color="#ff8a4c"/></linearGradient><linearGradient id="noite" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a48b4"/><stop offset="1" stop-color="#2c1d66"/></linearGradient>
<linearGradient id="corpo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4dc"/><stop offset=".6" stop-color="#ffd896"/><stop offset="1" stop-color="#f0a65a"/></linearGradient><linearGradient id="chifre" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a03a72"/><stop offset="1" stop-color="#3a1240"/></linearGradient>
<path id="cima" d="M-500 0A500 500 0 0 1 500 0"/><path id="baixo" d="M-566 0A566 566 0 0 0 566 0"/></defs>`;
/** Bandeirinha do varal; `f` corta a ponta. */
const pano = (x,y,c,f=0)=>`<path d="M${x-34} ${y}h68v${f?78:64}${f?`l-34 -20 l-34 20`:`q-34 12 -68 0`}z" fill="${c}"/>`;
/** Companheiro com olho de botão, o mesmo do ícone. */
const rosto = `<g transform="translate(-256 -330)"><path d="M136 226C88 190 78 126 108 60C124 112 160 138 216 152ZM376 226C424 190 434 126 404 60C388 112 352 138 296 152Z" fill="url(#chifre)"/><path d="M92 322C92 222 164 142 256 142S420 222 420 322V860H92Z" fill="url(#corpo)"/><path d="M130 268C146 212 190 176 240 170" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" opacity=".7"/><ellipse cx="194" cy="300" rx="27" ry="42" fill="#2a1030"/><circle cx="203" cy="283" r="10" fill="#fff"/><circle cx="186" cy="317" r="4.5" fill="#fff" opacity=".7"/><circle cx="322" cy="300" r="50" fill="#e25b73"/><circle cx="322" cy="300" r="36" fill="none" stroke="#a92a52" stroke-width="4"/><path d="M309 287l26 26m0-26l-26 26" stroke="#fff6e0" stroke-width="10" stroke-linecap="round"/><g fill="#f27d5c" opacity=".6"><ellipse cx="146" cy="352" rx="24" ry="14"/><ellipse cx="376" cy="364" rx="20" ry="11"/></g><path d="M234 344Q256 364 278 344" fill="none" stroke="#2a1030" stroke-width="9" stroke-linecap="round"/><path d="M260 355L269 371L276 348Z" fill="#fff"/></g>`;
const rostoMask = `<g transform="translate(-256 -330)" fill="#fff"><path d="M136 226C88 190 78 126 108 60C124 112 160 138 216 152ZM376 226C424 190 434 126 404 60C388 112 352 138 296 152Z"/><path d="M92 322C92 222 164 142 256 142S420 222 420 322V860H92Z"/></g>`;
/** Morros de feltro da tarde e da noite. */
const ondas = ["M-470 -40C-330 -96 -190 -84 -40 -40S 250 0 470 -60V480H-470Z","M-470 200C-330 150 -190 160 -40 196S 250 232 470 176V480H-470Z"];
const corda="M-470 -236Q-240 -120 0 -168T470 -236"; const panos=[[-368,-196,"#ff8f9c",1],[-276,-166,"#fff3dc"],[276,-178,"#9ad662"],[366,-202,"#b49df5",1]];
const texto=(f,o="")=>`<g font-family="B" fill="${f}" ${o}><text font-size="106" letter-spacing="9"><textPath href="#cima" startOffset="50%" text-anchor="middle">TOKIBI PLANNER</textPath></text><text font-size="66" letter-spacing="7"><textPath href="#baixo" startOffset="50%" text-anchor="middle">365 DIAS SORTIDOS</textPath></text></g>`;
const estrelas=[[-522,92],[522,92]].map(([x,y])=>`<g transform="translate(${x} ${y})"><circle r="30" fill="F"/></g>`).join("");
const fios=ondas.map(o=>`<path d="${o.replace("V480H-470Z","")}" transform="translate(0 20)" fill="none" stroke="#fff6e0" stroke-width="7" stroke-linecap="round" stroke-dasharray="20 18" opacity=".8"/>`).join("");
const raios=Array.from({length:14},(_,i)=>`<path d="M0 -86V-112" transform="rotate(${i*360/14})" stroke="#ffe08a" stroke-width="13" stroke-linecap="round"/>`).join("");
/** Só as cores, sem luz. */
const albedo = `<circle r="640" fill="#e0a848"/><circle r="592" fill="#33205f"/><circle r="468" fill="#e0a848"/><g clip-path="url(#disco)"><path d="M-470 -470H470V470H-470Z" fill="url(#manha)"/><g transform="translate(-150 -330) scale(.8)"><circle r="68" fill="#ffd76e"/>${raios}</g><g fill="#fff" opacity=".85"><ellipse cx="170" cy="-345" rx="62" ry="22"/><circle cx="150" cy="-362" r="30"/><circle cx="188" cy="-368" r="36"/></g><path d="${corda}" fill="none" stroke="#fff6e0" stroke-width="7"/>${panos.map(p=>pano(...p)).join("")}<path d="${ondas[0]}" fill="url(#tarde)"/><path d="${ondas[1]}" fill="url(#noite)"/>${fios}<g transform="translate(0 26) scale(1.12)">${rosto}</g></g>${texto("#ffcf6b")}${estrelas.replaceAll('"F"','"#e25b73"')}${[[-522,92],[522,92]].map(([x,y])=>`<path d="M${x-10} ${y-10}l20 20m0-20l-20 20" stroke="#fff6e0" stroke-width="8" stroke-linecap="round"/>`).join("")}`;
/** Altura de cada parte: quanto mais claro, mais saltado. */
const relevo = `<circle r="640" fill="#000"/><g clip-path="url(#disco)"><path d="${ondas[0]}" fill="#333"/><path d="${ondas[1]}" fill="#555"/><g transform="translate(-150 -330) scale(.8)"><circle r="68" fill="#999"/></g>${panos.map(([x,y,,f])=>pano(x,y,"#777",f)).join("")}<g transform="translate(0 26) scale(1.12)">${rostoMask}</g></g>${texto("#fff")}${estrelas.replaceAll('"F"','"#fff"')}`;
/** A mesma tampa, de olho fechado, para depois de remover. */
const dorme = albedo.replace(/<ellipse cx="194" cy="300" rx="27" ry="42" fill="#2a1030"\/>.*?opacity="\.7"\/>/,`<path d="M166 306Q194 334 222 306" fill="none" stroke="#2a1030" stroke-width="10" stroke-linecap="round"/>`).replace("<path d=\"M260 355L269 371L276 348Z\" fill=\"#fff\"/>","");

// ---------- Saída ----------
/** SVG completo de 1400 × 1400, com a fonte dentro. */
const svg = (miolo) => `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1400" viewBox="-700 -700 1400 1400"><style>@font-face{font-family:B;src:url(data:font/ttf;base64,${FONTE})}</style>${defs}${miolo}</svg>`;
const pagina = `
const desenhos = ${JSON.stringify({ cor: svg(albedo), relevo: svg(relevo), dorme: svg(dorme) })};
try {
  // Cada desenho vira um PNG e volta para o Node.
  for (const [nome, texto] of Object.entries(desenhos)) {
    const imagem = new Image(1400, 1400);
    imagem.src = URL.createObjectURL(new Blob([texto], { type: "image/svg+xml" }));
    await imagem.decode();
    await new Promise((pronto) => setTimeout(pronto, 300));
    const tela = new OffscreenCanvas(1400, 1400);
    tela.getContext("2d").drawImage(imagem, 0, 0);
    await fetch("/imagem?nome=" + nome, { method: "POST", body: await tela.convertToBlob() });
  }
  await fetch("/fim", { method: "POST" });
} catch (erro) { await fetch("/erro", { method: "POST", body: String(erro?.stack ?? erro) }); }`;
await rodarPagina(pagina, (nome, bytes) => writeFileSync(path.join(PROVISORIA, `${nome}.png`), bytes));
const { status } = spawnSync(process.platform === "win32" ? "python" : "python3", [path.join(AQUI, "lata_metal.py"), PROVISORIA, SAIDA], { stdio: "inherit" });
if (status !== 0) throw new Error("O Python não terminou. Instale o que falta com: pip install numpy opencv-python");
console.log(`Lata pronta em ${SAIDA}`);
