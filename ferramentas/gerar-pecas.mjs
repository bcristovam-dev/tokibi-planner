/**
 * Gera as peças de feltro do Planner (botões, novelos, cesto, prendedor, sol, lua, envelope) com o motor de pelúcia do Tokibi Desktop.
 *
 * node ferramentas/gerar-pecas.mjs [pasta do tokibi-desktop]
 *
 * Sem argumento, procura a pasta `tokibi-desktop` ao lado desta. Só lê de lá; grava em `apps/planner/public/arte/pecas`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rodarPagina } from "./navegador.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const DESKTOP = path.resolve(process.argv[2] ?? path.join(AQUI, "../../tokibi-desktop"));
const DESTINO = path.join(AQUI, "../apps/planner/public/arte/pecas");
const { build } = createRequire(process.env.ESBUILD_EM ?? path.join(AQUI, "../apps/planner/package.json"))("esbuild");

const { outputFiles } = await build({
  entryPoints: [path.join(AQUI, "pecas-pagina.ts")], bundle: true, format: "esm", target: "es2022", write: false, loader: { ".webp": "dataurl", ".jpg": "dataurl" },
  alias: { "@motor": path.join(DESKTOP, "apps/windows/frontend/src"), "@feltro": path.join(DESKTOP, "tools/companheiro/feltro.ts") },
});
mkdirSync(DESTINO, { recursive: true });
let gravadas = 0;
await rodarPagina(outputFiles[0].contents, (nome, bytes) => {
  writeFileSync(path.join(DESTINO, `${nome}.webp`), bytes);
  gravadas += 1;
});
console.log(`${gravadas} peças gravadas em ${DESTINO}`);
process.exit(0);
