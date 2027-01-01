# Dados e junção

Tudo fica em um arquivo, o **caderno**. Os formatos estão em `apps/planner/src/nucleo/tipos.ts`.

| Grupo | Chave | Guarda |
| --- | --- | --- |
| `perfil` | um só | Nome, companheiro, cenário e preferências |
| `tarefas` | código, ou `molde@data` nas repetidas | Título, dia, parte do dia, horário, linha |
| `linhas` | código | Nome, cor e passos |
| `dias` | data | Humor, frase, linhas usadas e companheiro |
| `cartas` | ano | Texto e quando abre |

## Juntar dois aparelhos

Todo registro tem `mudouEm`. Ao juntar, vale o mais novo de cada registro; no empate, a exclusão ganha. O resultado é o mesmo nos dois lados, em qualquer ordem.

- **Excluir** marca `apagado` e mantém o registro. Sem isso, a tarefa voltaria do outro aparelho.
- **Repetidas** têm o código feito do molde e da data. Os dois aparelhos criam o mesmo registro, sem duplicar.
- **Limite conhecido:** se a mesma linha ganhar passos nos dois aparelhos antes de juntar, valem só os passos da versão mais nova.
- **Relógio errado** em um aparelho faz as mudanças dele ganharem ou perderem indevidamente. Pela [conexão](conexao.md), o app avisa quando a diferença passa de 2 minutos.
- **Resumo:** `resumir` transforma os códigos e instantes de todos os registros em um texto curto. Se os dois lados têm o mesmo, nada precisa ser enviado.

## O nível não é guardado

Ele é a conta de dias costurados com aquele companheiro. Por isso os aparelhos nunca discordam depois de juntar.

## Se o arquivo estragar

- **Windows:** abre a versão anterior.
- **Nos dois:** um arquivo que não abre é oferecido como cópia antes de o app começar outro.
- Registros malformados são descartados um a um, e o resto abre normalmente.
