/**
 * Monta o instalador do Planner. Precisa do Node e do Rust, e roda no Windows.
 *
 * node montar.mjs           compila tudo e deixa o instalador em target/instaladores
 * node montar.mjs --tela    só monta a tela, em `dist`, para testar no navegador
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url)), RAIZ = path.resolve(AQUI, "../.."), DIST = path.join(AQUI, "dist");
const PLANNER = path.join(RAIZ, "apps/planner"), WINDOWS = path.join(RAIZ, "apps/windows"), ARTE = path.join(PLANNER, "public/arte");
/** Artes do Planner que a lata usa. As dela ficam em `tela/arte`. */
const PECAS = ["sol", "estrela", "nuvem", "lua", "envelope", "novelo-coral", ...["violeta", "folha", "agua", "coral", "rio", "ambar", "creme"].map((cor) => `botao-${cor}`)];
const FORMAS = ["cochilo", ...["arteiro", "canoeiro", "noturno", "lendario", "mateiro"].map((pet) => `ovo-${pet}`)];
const EMPRESTADAS = [...PECAS.map((nome) => `pecas/${nome}.webp`), ...FORMAS.map((nome) => `formas/${nome}.webp`), "mesa/feltro.webp", ...["BagelFatOne-Latin.ttf", "Inter-Medium.otf", "Inter-SemiBold.otf", "Inter-Bold.otf", "OFL-BagelFatOne.txt", "OFL-Inter.txt"].map((nome) => `fontes/${nome}`)];

/** Junta código, estilos e artes em `dist`. */
async function montarTela() {
  const { build } = createRequire(process.env.ESBUILD_EM ?? path.join(PLANNER, "package.json"))("esbuild");
  rmSync(DIST, { recursive: true, force: true });
  mkdirSync(DIST, { recursive: true });
  cpSync(path.join(AQUI, "tela/arte"), path.join(DIST, "arte"), { recursive: true });
  for (const arte of EMPRESTADAS) copyFileSync(path.join(ARTE, arte), path.join(DIST, "arte", path.basename(arte)));
  copyFileSync(path.join(AQUI, "tela/index.html"), path.join(DIST, "index.html"));
  await build({ entryPoints: { instalador: path.join(AQUI, "tela/main.ts") }, outdir: DIST, bundle: true, format: "esm", target: ["chrome111"], minify: true, legalComments: "none" });
  await build({ entryPoints: { instalador: path.join(AQUI, "tela/estilos.css") }, outdir: DIST, bundle: true, external: ["arte/*"], minify: true, target: ["chrome111"] });
}

/**
 * Roda um comando e para tudo se ele falhar.
 *
 * @param {string} comando Programa.
 * @param {string[]} argumentos Argumentos, sem aspas extras.
 * @param {string} pasta Pasta em que ele roda.
 */
function rodar(comando, argumentos, pasta) {
  const { status, error } = spawnSync(comando, argumentos, { cwd: pasta, stdio: "inherit" });
  if (error || status !== 0) throw new Error(`Falhou: ${comando} ${argumentos.join(" ")}${error ? ` (${error.message})` : ""}`);
}

await montarTela();
if (!process.argv.includes("--tela")) {
  const { version } = JSON.parse(readFileSync(path.join(WINDOWS, "src-tauri/tauri.conf.json"), "utf8"));
  const ALVO = path.join(WINDOWS, "src-tauri/target"), LANCADO = path.join(ALVO, "release");
  console.log("\n-- O Planner");
  rodar(process.execPath, [createRequire(path.join(WINDOWS, "package.json")).resolve("@tauri-apps/cli/tauri.js"), "build", "--no-bundle"], WINDOWS);
  console.log("\n-- A lata");
  // As mesmas versões de bibliotecas do Planner, que já compilaram neste computador.
  const trava = path.join(AQUI, "Cargo.lock");
  if (!existsSync(trava)) copyFileSync(path.join(WINDOWS, "src-tauri/Cargo.lock"), trava);
  rodar("cargo", ["build", "--release", "--target-dir", ALVO], AQUI);
  const lata = path.join(LANCADO, "tokibi-planner-instalador.exe"), saida = path.join(RAIZ, "target/instaladores"), pronto = path.join(saida, `TokibiPlanner_${version}_x64-setup.exe`);
  mkdirSync(saida, { recursive: true });
  console.log("\n-- O Planner dentro da lata");
  rodar(lata, ["--montar", path.join(LANCADO, "tokibi-planner.exe"), version, pronto], AQUI);
  rodar(lata, ["--conferir", pronto], AQUI);
  console.log(`\nInstalador: ${pronto} (${(statSync(pronto).size / 1e6).toFixed(1)} MB)`);
}
