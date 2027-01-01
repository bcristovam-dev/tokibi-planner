/**
 * Junta o código, os estilos e as artes em `dist`, a pasta que o Windows e o Android levam dentro deles.
 *
 * npm run build            gera uma vez
 * npm run dev              gera, abre um servidor em http://127.0.0.1:1440 e refaz a cada mudança
 */
import { cpSync, mkdirSync, watch } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url)), DIST = path.join(AQUI, "dist");
// `ESBUILD_EM` aponta para outro lugar com o esbuild instalado.
const { build, context } = createRequire(process.env.ESBUILD_EM ?? import.meta.url)("esbuild");
const servir = process.argv.includes("--servir");
const opcoes = { entryPoints: { planner: path.join(AQUI, "src/main.ts") }, outdir: DIST, bundle: true, format: "esm", target: ["chrome111"], minify: !servir, legalComments: "none" };
const estilos = { entryPoints: { planner: path.join(AQUI, "src/estilos.css") }, outdir: DIST, bundle: true, external: ["arte/*"], minify: !servir, target: ["chrome111"] };

/** Copia a página e as artes. */
function copiar() {
  mkdirSync(DIST, { recursive: true });
  cpSync(path.join(AQUI, "src/index.html"), path.join(DIST, "index.html"));
  cpSync(path.join(AQUI, "public"), DIST, { recursive: true });
}
copiar();
if (servir) {
  const codigo = await context(opcoes), folhas = await context(estilos);
  await Promise.all([codigo.watch(), folhas.watch()]);
  watch(path.join(AQUI, "src/index.html"), copiar);
  const { port } = await codigo.serve({ servedir: DIST, host: "127.0.0.1", port: 1440 });
  console.log(`Planner em http://127.0.0.1:${port}`);
} else {
  await Promise.all([build(opcoes), build(estilos)]);
  console.log(`Pronto em ${DIST}`);
}
