# Tokibi Planner

Planner de 2027 para Windows e Android. O ano é uma trilha costurada: cada dia fechado vira um botão, e o companheiro do Tokibi cresce junto. Comece pelo [README](README.md) e pelo [handoff](handoff.md).

## Skills: confira sempre

**Antes de qualquer tarefa, liste `.agents/skills/*/SKILL.md`, leia a descrição de cada uma e abra as que servirem.** A pasta é a fonte: se aparecer uma skill que não está na tabela, ela vale do mesmo jeito, e a tabela deve ser atualizada.

| Skill | Quando usar |
| --- | --- |
| [code-comments](.agents/skills/tokibi-code-comments/SKILL.md) | Ao criar, alterar ou revisar código |
| [code-glossary](.agents/skills/tokibi-code-glossary/SKILL.md) | Ao explicar código ou criar tipo, contrato ou convenção |
| [desktop-security](.agents/skills/tokibi-desktop-security/SKILL.md) | Ao mexer em permissões, comandos, arquivos, dados ou distribuição |
| [html-component-preview](.agents/skills/tokibi-html-component-preview/SKILL.md) | Ao criar um preview HTML de uma tela |
| [performance-observability](.agents/skills/tokibi-performance-observability/SKILL.md) | Ao mexer em animação, relógio, memória ou segundo plano |
| [pet-roteiros-cenas](.agents/skills/tokibi-pet-roteiros-cenas/SKILL.md) | Ao pedir roteiro, animação ou cena de um pet |
| [versionamento](.agents/skills/tokibi-versionamento/SKILL.md) | Ao fechar uma entrega que muda o app |

As skills vieram do Tokibi Desktop. Aqui, leia assim:

- `AGENTS.md` é este arquivo.
- `apps/windows/package.json` como referência da versão é `apps/planner/package.json`.
- `npm run version:bump` ainda não existe aqui. Mude a versão à mão nos arquivos listados em [docs/arquitetura/compilar.md](docs/arquitetura/compilar.md#versão).
- Caminho citado que não existe neste projeto: siga com o que houver e diga o que faltou.

## Regras do projeto

- **Uma interface só.** Telas e regras ficam em `apps/planner`. `apps/windows` e `apps/android` só abrem a janela, guardam o caderno, avisam e transportam a sincronização.
- **Regra sem tela.** O que está em `src/nucleo` não usa `document`, `window` nem aparelho. Mudou uma regra, muda ou cria um teste em `testes/`.
- **Dados.** Mudar `src/nucleo/tipos.ts` exige continuar lendo os cadernos antigos. Exclusão nunca remove o registro: marca `apagado`.
- **Texto da pessoa** entra no HTML sempre por `e()`.
- **Conexão.** A conversa entre os aparelhos segue [docs/arquitetura/conexao.md](docs/arquitetura/conexao.md). Mudou `protocolo.rs`, mude `Rede.kt` junto, e o contrário.
- **Instalador.** `motor.rs` não chama o Windows, e a tela não toca em arquivos. Um comando novo entra em `build.rs`, `capabilities/janela.json`, `janela.rs` e `ponte.ts`. Os nomes dos arquivos instalados e as chaves do registro não mudam, porque é por eles que a versão nova acha a antiga.
- **Sem culpa.** Nada de sequência perdida, vermelho de atraso ou companheiro que sofre por falta de uso.
- **Identidade.** Feltro, madeira e linha. Cores e fontes em [docs/design/sistema-visual.md](docs/design/sistema-visual.md). Arte nova sai de `ferramentas/`, com o motor do Desktop.
- **Outros projetos.** `../tokibi-desktop` e `../tokibi-cam` são só leitura a partir daqui.
- **Textos do app** em português, curtos e diretos.

## Antes de concluir

1. Em `apps/planner`: `npm run check` e `npm test`. Mudou o Rust: `cargo test` em `apps/windows/src-tauri` ou `apps/instalador`.
2. Abra a tela mudada em 360 × 640, 390 × 844 e 1280 × 820.
3. Mudou uma tela? Atualize [docs/design/telas.md](docs/design/telas.md) e a imagem dela.
4. Registre no [dev_diary](dev_diary.md) e no [CHANGELOG](CHANGELOG.md), só com o que foi feito e conferido. Atualize o [handoff](handoff.md).
