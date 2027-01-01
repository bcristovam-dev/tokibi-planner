# Visão geral

```mermaid
flowchart LR
  N["src/nucleo<br/>regras, sem tela"] --> T["src/telas<br/>HTML de cada tela"]
  T --> M["src/main.ts<br/>estado e ações"]
  I["src/interface<br/>desenho, arrasto, aparelho"] --> M
  M --> D["dist"]
  D --> W["apps/windows<br/>Tauri"]
  D --> A["apps/android<br/>Kotlin"]
  W --> L["apps/instalador<br/>a lata"]
```

## Interface (`apps/planner`)

TypeScript sem dependências em uso. O `esbuild` junta tudo em um `planner.js` e um `planner.css`.

| Pasta | Responsabilidade |
| --- | --- |
| `src/nucleo` | Datas, feriados, leitura de frases, repetição, junção, QR Code e evolução. Testado em `testes/` |
| `src/telas` | Uma função por tela, que recebe o estado e devolve HTML |
| `src/intro` | Introdução do celular. `riscos.ts` calcula caminhos, `cena.ts` desenha e `intro.ts` comanda. Usa um `<canvas>` por cima do app; se algo falhar, o app abre sem ela |
| `src/interface/morfo.ts` | Aplica o HTML novo mexendo só no que mudou |
| `src/interface/arrasto.ts` | Arrastar com mouse ou dedo |
| `src/interface/conexao.ts` | Sincroniza com o outro aparelho |
| `src/interface/plataforma.ts` | O único lugar que sabe se é Windows, Android ou navegador |
| `src/main.ts` | Guarda o estado, trata os botões e grava |

**Caminho de um toque:** botão com `data-a="acao:valor"` → função em `ACOES` → muda o caderno → `mudou()` cria repetições, desenha, grava e refaz os lembretes.

## Cascas

| | Windows | Android |
| --- | --- | --- |
| Código | `src-tauri/src`: `main`, `bandeja`, `lembretes`, `conexao`, `protocolo`, `cofre` e `instalador` | `MainActivity.kt`, `Lembretes.kt`, `Conexao.kt` e `Rede.kt` |
| Caderno | `caderno.json` na pasta de dados do app | `caderno.json` na pasta privada do app |
| Cópia | `Documentos\Tokibi Planner` | Onde a pessoa escolher |
| Avisos | Com o Planner aberto ou ao lado do relógio | Alarmes do Android, com folga de até cinco minutos |
| [Conexão](conexao.md) | Responde na rede local | Procura e chama o computador |

## Instalador do Windows (`apps/instalador`)

Um programa em Tauri que instala, atualiza e remove. Ele leva o Planner comprimido no fim do próprio arquivo; sem essa parte, o mesmo programa é o desinstalador. Só dois arquivos ficam na pasta: `tokibi-planner.exe` e `uninstall.exe`.

| Arquivo | Responsabilidade |
| --- | --- |
| `tela/` | As telas. `telas.ts` desenha, `main.ts` comanda e `ponte.ts` fala com o programa |
| `src/motor.rs` | Copiar, trocar, desfazer e remover. Não conhece o Windows e tem testes |
| `src/pacote.rs`, `src/aperto.rs` | O Planner comprimido e conferido por SHA-256 |
| `src/sistema.rs` | Registro, atalhos, discos e processos |
| `src/ajudante.rs` | Cópia com permissão de administrador, só para pasta protegida |
| `src/janela.rs` | Comandos que as telas podem chamar |
| `montar.mjs` | Compila tudo e põe o Planner dentro da lata |

Se algo falha durante a troca, os arquivos antigos voltam para o lugar. Com o Planner aberto, o instalador pede para ele sair pelo evento `TokibiPlanner.Sair`, e só o encerra se ele não atender em 5 segundos.

## O que vem dos outros projetos

- **Tokibi Desktop:** companheiros, cenários, feltro, madeira, fontes, motor de pelúcia, versões do Tauri, a base do instalador e a ideia da casca Android em Kotlin puro.
- **Tokibi CAM:** scripts de dois cliques que acham o JDK e o SDK, nomes das vibrações e respeito aos ajustes do celular.
