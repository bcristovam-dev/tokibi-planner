<div align="center">

<img src="docs/design/icone/icone.svg" width="96" alt="">

# Tokibi Planner

**2027, costurado um dia de cada vez.**

![O varal do dia, a semana em bolsos e a trilha do ano](docs/design/imagens/win-1-hoje.webp)

</div>

Um planner para Windows e Android com a identidade do Tokibi. As tarefas ficam penduradas em um varal, a semana são bolsos na parede e o ano é uma trilha de botões. Cada dia que você fecha costura um botão, e o companheiro cresce com eles.

Funciona sem conta. Os dados ficam nos seus aparelhos, e o celular e o computador se sincronizam direto pelo Wi-Fi de casa. [Como funciona](docs/arquitetura/conexao.md)

## Usar

| Para | Faça |
| --- | --- |
| Gerar o app do celular | Dois cliques em `gerar-apk.bat` |
| Gerar o instalador do Windows | Dois cliques em `gerar-windows.bat` |
| Abrir no navegador, para desenvolver | `npm install` e `npm run dev` em `apps/planner` |

Os arquivos prontos saem em `target/instaladores`. Precisa dos mesmos programas dos outros Tokibi: Node.js, Rust, JDK 17 e Android SDK. [Detalhes](docs/arquitetura/compilar.md)

## Pastas

| Pasta | O que tem |
| --- | --- |
| `apps/planner` | A interface e as regras, usadas nos dois aparelhos |
| `apps/windows` | Janela do Windows, em Tauri |
| `apps/instalador` | Instalador do Windows, em forma de lata de biscoito |
| `apps/android` | App Android, em Kotlin, sem bibliotecas |
| `ferramentas` | Scripts que geram os instaladores e as artes |
| `docs` | [Plano, design, arquitetura e decisões](docs/README.md) |

## Branches

O trabalho acontece em `bcristovam-dev` e entra em `main` por pull request. O [Dependabot](.github/dependabot.yml) procura atualizações de npm, Rust e Android toda segunda-feira e abre os pull requests em `main`.

## Créditos

Companheiros, cenários e objetos de feltro são do Tokibi Desktop. Pelagem com base no [Open Bot Avatar](https://github.com/DominikScholz/open-bot-avatar), de Dominik Scholz (MIT). Fontes Bagel Fat One e Inter, sob a SIL Open Font License; os textos das licenças estão em `apps/planner/public/arte/fontes`.
