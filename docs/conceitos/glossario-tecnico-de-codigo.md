# Glossário técnico do código

Cobre os termos da versão 0.3.0. As funções estão explicadas ao lado do código.

## Palavras do Planner

| Termo | O que é | Onde |
| --- | --- | --- |
| Caderno | O arquivo com tudo | `nucleo/tipos.ts` |
| Tarefa, pano | O item do varal; pano é o desenho dele | `Tarefa`, `telas/hoje.ts` |
| Linha | Área da vida, com cor e passos. Não confundir com `LinhaDoPet`, a linha de evolução | `Linha` |
| Molde | Tarefa com `repete`, que cria as outras e não aparece no varal | `preencherRepeticoes` |
| Sobra | Tarefa aberta de um dia que passou | `sobras` |
| Costurar | Fechar um dia e criar o registro dele | `costurar`, em `main.ts` |
| Trilha | Os 365 botões e a largada, em 31 de dezembro | `telas/ano.ts` |
| Folha | Painel que sobe por cima da tela | `telas/folhas.ts` |
| Rascunho | Tarefa enquanto é escrita. Campo ausente segue o texto; campo escolhido no botão ganha | `resolver` |
| Convite | Código que vale 2 minutos e uma conexão | `conexao.rs`, `interface/conexao.ts` |
| Prova | Conta que mostra que um lado conhece o código, sem dizer qual é | `provar` |
| Resumo | Texto curto que identifica a versão do caderno | `resumir` |
| Lata | O instalador. Tampa, verso e forminhas são partes da janela dele | `apps/instalador` |
| Remendo | Atualização para uma versão nova | `telas.ts`, no instalador |
| Pacote | O Planner comprimido no fim do instalador | `pacote.rs` |
| Ajudante | Cópia do instalador com permissão de administrador | `ajudante.rs` |

## Termos de programação

| Termo | Em palavras simples |
| --- | --- |
| ISO | Data escrita como `2027-01-31`. Assim, a ordem alfabética é a ordem do calendário |
| `Record<string, Tarefa>` | Uma caixa de fichas: dá o código, recebe a tarefa |
| `Promise` | Um "já te respondo". Ler do disco devolve uma |
| WebView | O navegador que mora dentro do app e mostra a interface |
| Ponte | Funções do aparelho que a página pode chamar, como `gravar` |
| CSP | Lista do que a página pode carregar. A do Windows só aceita o próprio app |
| Bandeja | A área ao lado do relógio do Windows |
| TLS | A criptografia do cadeado do navegador, usada aqui entre os dois aparelhos |
| Certificado | O documento que o computador mostra para se identificar. A impressão digital dele (SHA-256) é o que o celular guarda |
| `Condvar` | Uma campainha entre linhas de execução: uma dorme até a outra tocar |
| `AtomicFile` | Arquivo do Android que só troca de versão quando a nova está inteira |
| `PendingIntent` | Um recado que o Android entrega na hora marcada, mesmo com o app fechado |
| `Result<T, String>` | No Rust, ou o valor pedido, ou um texto dizendo o que deu errado |
| `Mutex` | Uma chave única: quem está gravando segura, e o próximo espera |
| Registro | O caderno de anotações do Windows. É por ele que o Planner aparece na lista de aplicativos |
| Evento com nome | Uma campainha entre programas do Windows: o instalador toca, e o Planner sai |
| LZMS | Compressão que já vem no Windows. Dispensa biblioteca |
