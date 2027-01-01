/** Roda uma página no Edge ou no Chrome já instalado, sem janela, e recebe as imagens que ela desenha. */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";

/** Acha o navegador; `CHROME_PATH` aponta para outro. */
function acharNavegador() {
  const pastas = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
  const candidatos = [process.env.CHROME_PATH, ...pastas.flatMap((pasta) => [path.join(pasta, "Microsoft/Edge/Application/msedge.exe"), path.join(pasta, "Google/Chrome/Application/chrome.exe")]), "/usr/bin/google-chrome"];
  const achado = candidatos.find((arquivo) => arquivo && existsSync(arquivo));
  if (!achado) throw new Error("Não achei o Edge nem o Chrome. Informe o caminho em CHROME_PATH.");
  return achado;
}

/**
 * Abre a página e espera ela terminar.
 * A página envia cada imagem por POST em `/imagem?nome=…` e avisa o fim em `/fim`, ou o motivo da falha em `/erro`.
 * @param {string | Uint8Array} codigo Módulo JavaScript que a página roda.
 * @param {(nome: string, bytes: Buffer) => void} receber Chamada a cada imagem.
 */
export const rodarPagina = (codigo, receber) => new Promise((resolver, rejeitar) => {
  let navegador;
  const servidor = createServer((pedido, resposta) => {
    const url = new URL(pedido.url, "http://pagina"), partes = [];
    pedido.on("data", (parte) => partes.push(parte));
    pedido.on("end", () => {
      const nome = /^[a-z0-9-]+$/.exec(url.searchParams.get("nome") ?? "")?.[0];
      if (url.pathname === "/") return resposta.setHeader("content-type", "text/html").end('<!doctype html><meta charset="utf-8"><script type="module" src="/pagina.js"></script>');
      if (url.pathname === "/pagina.js") return resposta.setHeader("content-type", "text/javascript").end(codigo);
      if (url.pathname === "/imagem" && nome) { receber(nome, Buffer.concat(partes)); return resposta.end(); }
      if (url.pathname !== "/fim" && url.pathname !== "/erro") return resposta.writeHead(404).end();
      resposta.end();
      servidor.close();
      navegador?.kill();
      if (url.pathname === "/erro") rejeitar(new Error(Buffer.concat(partes).toString()));
      else resolver();
    });
  });
  servidor.listen(0, "127.0.0.1", () => {
    const perfil = mkdtempSync(path.join(tmpdir(), "tokibi-planner-"));
    navegador = spawn(acharNavegador(), ["--headless=new", "--no-first-run", "--disable-extensions", `--user-data-dir=${perfil}`, ...(process.env.CHROME_ARGS?.split(" ") ?? []), `http://127.0.0.1:${servidor.address().port}/`], { stdio: "ignore" });
  });
});
