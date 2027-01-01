/**
 * Gera o SBOM da release, no formato CycloneDX 1.5: a lista do que vai dentro do instalador do Windows e do APK.
 * O método é o do Tokibi Desktop. Nada é baixado, e um erro para tudo antes de trocar o arquivo antigo.
 *
 * node ferramentas/gerar-sbom.mjs <pasta com o instalador e o APK>
 */
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** Alvo da compilação do Windows. Tira da lista as bibliotecas que só existem no Linux e no Mac. */
const ALVO = "x86_64-pc-windows-msvc";
const CRATES_IO = "registry+https://github.com/rust-lang/crates.io-index";

const ler = (arquivo) => readFileSync(path.join(RAIZ, arquivo), "utf8");
/** Observação sobre um componente, com nome próprio do Tokibi. */
const nota = (nome, valor) => ({ name: `tokibi:sbom:${nome}`, value: valor });
/** SHA-256 de um arquivo. @param {string} arquivo Caminho completo. */
const resumo = (arquivo) => ({ alg: "SHA-256", content: createHash("sha256").update(readFileSync(arquivo)).digest("hex") });
/** Licença no formato SPDX. Crates antigas separam as opções com barra. @param {string | null | undefined} texto Campo do manifesto. */
const licenca = (texto) => texto ? [{ expression: texto.replaceAll("/", " OR ").replace(/\s+/g, " ") }] : undefined;

// ---------- Rust ----------
/**
 * Lê as crates de um programa, incluindo as usadas para compilar. As de teste ficam de fora.
 *
 * @param {string} pasta Pasta do `Cargo.toml`, a partir da raiz.
 * @param {string} nome Nome do programa na lista.
 * @param {string[]} extras Opções que a compilação de verdade liga.
 */
function rust(pasta, nome, extras = []) {
  const { stdout, stderr, status, error } = spawnSync("cargo", ["metadata", "--format-version", "1", "--locked", "--offline", "--filter-platform", ALVO, ...extras], { cwd: path.join(RAIZ, pasta), encoding: "utf8", maxBuffer: 64 << 20 });
  if (error || status !== 0) throw new Error(`O Cargo não leu ${pasta}. Compile com gerar-windows.bat e tente de novo.\n${error?.message ?? stderr.trim()}`);
  const dados = JSON.parse(stdout), pacotes = new Map(dados.packages.map((pacote) => [pacote.id, pacote])), nos = new Map(dados.resolve.nodes.map((no) => [no.id, no])), raiz = dados.resolve.root;
  // O mesmo pacote nos dois programas tem a mesma referência, e assim aparece uma vez só.
  const referencia = (id) => id === raiz ? `app:${nome}` : `cargo:${pacotes.get(id).name}@${pacotes.get(id).version}`;
  const componentes = [], ligacoes = [], fila = new Set([raiz]);
  // Cada crate visitada põe as dela na fila, até não sobrar nenhuma nova.
  for (const id of fila) {
    const { name, version, source, license } = pacotes.get(id), filhas = nos.get(id).deps.filter(({ dep_kinds }) => dep_kinds.some(({ kind }) => kind !== "dev")).map(({ pkg }) => pkg);
    filhas.forEach((filha) => fila.add(filha));
    componentes.push({ type: id === raiz ? "application" : "library", "bom-ref": referencia(id), name: id === raiz ? nome : name, version, licenses: licenca(license), purl: source === CRATES_IO ? `pkg:cargo/${name}@${encodeURIComponent(version)}` : undefined, properties: [nota("fonte", `${pasta}/Cargo.lock`)] });
    ligacoes.push({ ref: referencia(id), dependsOn: [...new Set(filhas.map(referencia))] });
  }
  return { componentes, ligacoes };
}

// ---------- npm ----------
/**
 * Ferramentas de compilação de um `package-lock.json`. Elas não vão dentro dos apps, e a lista diz isso em `scope`.
 *
 * @param {string} pasta Pasta do arquivo, a partir da raiz.
 */
function ferramentas(pasta) {
  return Object.entries(JSON.parse(ler(`${pasta}/package-lock.json`)).packages)
    // As versões para outros sistemas são opcionais. Ficam a deste computador e as que não dependem de sistema.
    .filter(([caminho, { os, cpu }]) => caminho && (!os || os.includes("win32")) && (!cpu || cpu.includes("x64")))
    .map(([caminho, { version, license }]) => {
      const nome = caminho.slice(caminho.lastIndexOf("node_modules/") + 13);
      return { type: "library", "bom-ref": `npm:${nome}@${version}`, name: nome, version, scope: "excluded", licenses: licenca(license), purl: `pkg:npm/${nome.replace("@", "%40")}@${version}`, properties: [nota("fonte", `${pasta}/package-lock.json`), nota("uso", "só na compilação")] };
    });
}

// ---------- Montagem ----------
/** Confere se cada referência existe e aparece uma vez só. */
function conferir(componentes, ligacoes) {
  const nomes = new Set(componentes.map((um) => um["bom-ref"]));
  if (nomes.size !== componentes.length) throw new Error("Há componentes repetidos no SBOM.");
  for (const { ref, dependsOn } of ligacoes) for (const nome of [ref, ...dependsOn]) if (!nomes.has(nome)) throw new Error(`O SBOM cita um componente que não existe: ${nome}`);
  if (new Set(ligacoes.map(({ ref }) => ref)).size !== ligacoes.length) throw new Error("Há ligações repetidas no SBOM.");
}

const pasta = process.argv[2];
if (!pasta) throw new Error("Diga a pasta com o instalador e o APK.");
const versao = JSON.parse(ler("apps/planner/package.json")).version, kotlin = /org\.jetbrains\.kotlin\.android"\) version "([^"]+)"/.exec(ler("apps/android/build.gradle.kts"))?.[1], android = /versionName = "([^"]+)"/.exec(ler("apps/android/app/build.gradle.kts"))?.[1];
if (!kotlin) throw new Error("Não achei a versão do Kotlin em apps/android/build.gradle.kts.");
if (android !== versao || JSON.parse(ler("apps/windows/src-tauri/tauri.conf.json")).version !== versao) throw new Error(`As versões não combinam. Todas devem ser ${versao}: veja docs/arquitetura/compilar.md.`);

const instalador = `TokibiPlanner_${versao}_x64-setup.exe`, apk = `TokibiPlanner-${versao}.apk`, FONTES = "apps/planner/public/arte/fontes";
const programas = [rust("apps/windows/src-tauri", "Tokibi Planner para Windows", ["--features", "tauri/custom-protocol"]), rust("apps/instalador", "Instalador do Tokibi Planner")];
const fonte = (ref, nome, arquivos) => ({ type: "data", "bom-ref": `fonte:${ref}`, name: nome, licenses: [{ expression: "OFL-1.1" }], properties: arquivos.map((arquivo) => nota("sha256", `${arquivo} ${resumo(path.join(RAIZ, FONTES, arquivo)).content}`)) });
const raiz = { type: "application", "bom-ref": "tokibi:planner", name: "Tokibi Planner", version: versao, supplier: { name: "Tokibi" }, properties: [nota("alvos", `${ALVO}, Android`), nota("cobertura", "arquivos de versão do projeto e os dois arquivos da release")] };
const avulsos = [
  { type: "file", "bom-ref": "arquivo:windows", name: instalador, version: versao, hashes: [resumo(path.join(pasta, instalador))] },
  { type: "file", "bom-ref": "arquivo:android", name: apk, version: versao, hashes: [resumo(path.join(pasta, apk))] },
  { type: "application", "bom-ref": "app:interface", name: "Interface do Tokibi Planner", version: versao, properties: [nota("fonte", "apps/planner"), nota("bibliotecas", "nenhuma dentro do app")] },
  { type: "application", "bom-ref": "app:android", name: "Tokibi Planner para Android", version: versao, properties: [nota("fonte", "apps/android")] },
  { type: "library", "bom-ref": "maven:kotlin-stdlib", group: "org.jetbrains.kotlin", name: "kotlin-stdlib", version: kotlin, licenses: licenca("Apache-2.0"), purl: `pkg:maven/org.jetbrains.kotlin/kotlin-stdlib@${kotlin}`, properties: [nota("fonte", "apps/android/build.gradle.kts")] },
  // Vem junto com a biblioteca do Kotlin. Nenhum arquivo do projeto diz a versão dela.
  { type: "library", "bom-ref": "maven:annotations", group: "org.jetbrains", name: "annotations", licenses: licenca("Apache-2.0"), properties: [nota("versao", "não informada pelo projeto")] },
  fonte("bagel", "Bagel Fat One", ["BagelFatOne-Latin.ttf"]),
  fonte("inter", "Inter", ["Inter-Medium.otf", "Inter-SemiBold.otf", "Inter-Bold.otf"]),
  { type: "framework", "bom-ref": "externo:webview2", name: "Microsoft Edge WebView2 Runtime", properties: [nota("distribuicao", "fora do instalador, que o baixa da Microsoft só quando falta")] },
];
const fontes = ["fonte:bagel", "fonte:inter"];
// Junta os dois programas e as ferramentas, sem repetir o que eles dividem.
const componentes = [...new Map([...avulsos, ...programas.flatMap((um) => um.componentes), ...ferramentas("apps/planner"), ...ferramentas("apps/windows")].map((um) => [um["bom-ref"], um])).values()];
const juntas = new Map();
for (const { ref, dependsOn } of programas.flatMap((um) => um.ligacoes)) juntas.set(ref, [...new Set([...(juntas.get(ref) ?? []), ...dependsOn])]);
const ligacoes = [
  { ref: "tokibi:planner", dependsOn: ["arquivo:windows", "arquivo:android"] },
  { ref: "arquivo:windows", dependsOn: ["app:Tokibi Planner para Windows", "app:Instalador do Tokibi Planner", "app:interface", "externo:webview2", ...fontes] },
  { ref: "arquivo:android", dependsOn: ["app:android", "app:interface", ...fontes] },
  { ref: "app:android", dependsOn: ["maven:kotlin-stdlib"] },
  { ref: "maven:kotlin-stdlib", dependsOn: ["maven:annotations"] },
  ...[...juntas].map(([ref, dependsOn]) => ({ ref, dependsOn })),
];
conferir([raiz, ...componentes], ligacoes);

const sbom = {
  $schema: "http://cyclonedx.org/schema/bom-1.5.schema.json", bomFormat: "CycloneDX", specVersion: "1.5", serialNumber: `urn:uuid:${randomUUID()}`, version: 1,
  metadata: { timestamp: new Date().toISOString(), component: raiz, tools: { components: [{ type: "application", name: "gerar-sbom.mjs do Tokibi Planner" }] } },
  components: componentes, dependencies: ligacoes,
  // A lista vem dos arquivos do projeto, não de uma leitura byte a byte dos programas prontos.
  compositions: [{ aggregate: "incomplete", assemblies: ["tokibi:planner"] }],
};
const saida = path.join(pasta, `tokibi-planner-${versao}.cdx.json`), provisorio = `${saida}.tmp`;
writeFileSync(provisorio, `${JSON.stringify(sbom, null, 2)}\n`);
renameSync(provisorio, saida);
const conta = (inicio) => componentes.filter((um) => um["bom-ref"].startsWith(inicio)).length;
console.log(`SBOM pronto: ${path.basename(saida)}, com ${componentes.length} componentes (${conta("cargo:")} de Rust, ${conta("maven:")} do Android, ${conta("npm:")} de compilação).`);
