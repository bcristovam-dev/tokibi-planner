# Segurança e privacidade

O Planner guarda a rotina e textos pessoais. A regra é simples: **nada sai dos aparelhos da pessoa.**

| Ameaça | Proteção |
| --- | --- |
| Vazar dados pela internet | Não há servidor. As páginas só abrem arquivos do próprio app. O Android tem permissão de internet, mas o único código que a usa é `Rede.kt`, que só fala com a rede local |
| Estranho no mesmo Wi-Fi tentar conectar | Código de 8 letras sorteado, que vale 2 minutos, uma vez, e cai após 5 erros. Sem convite aberto, o computador nem responde à procura |
| Alguém no meio da conversa | TLS com certificado fixado no pareamento. A prova do código cobre o certificado. Testado com um servidor falso que sabia o código |
| Celular perdido | **Ajustes › Desconectar** no computador invalida a chave dele. O que já estava no celular continua lá |
| Chave exposta em arquivo | No Windows, a chave do certificado fica no Cofre de Credenciais, e de cada celular fica só o resumo SHA-256. No Android, a chave fica na área privada do app, fora da cópia de segurança |
| Um site abrir o convite | O endereço do QR Code só abre uma pergunta. Nada conecta sem o "Conectar" da pessoa |
| Caderno recebido com defeito | Passa pela mesma conferência das cópias, campo a campo |
| Texto de tarefa virar código | Todo texto passa por `e()` antes de entrar na tela. Conferido com uma tarefa em HTML |
| Cópia adulterada | `lerCaderno` confere cada campo e descarta o que não serve |
| Página pedir demais ao sistema | Windows: comandos com nome, avisos da conexão e quatro ações de janela. Android: dez funções, e só a página do app abre |
| Gravar em lugar indevido | O nome da cópia aceita só letras, números, ponto e hífen, sempre em `Documentos\Tokibi Planner` |
| Instalador com poder demais | Instala só na conta da pessoa. Pede administrador apenas para pasta protegida, e quem recebe a permissão é um ajudante que só copia e apaga os dois arquivos do Planner |
| Outro programa se passar pelo ajudante | O canal tem nome sorteado, recusa a rede e confere o número do processo que o Windows abriu |
| Instalador baixado pela metade ou alterado | O tamanho e o SHA-256 do Planner são conferidos antes de tocar na pasta. Isso pega defeito, não falsificação: quem muda o arquivo inteiro refaz a conta |
| Remover apagar o que não devia | Só saem os dois arquivos do Planner. A pasta só some se ficar vazia. O caderno fica, a menos que a pessoa desligue **Guardar meu caderno** |
| Perder o arquivo em uma queda | Grava ao lado e troca no fim |

## O que fica em aberto

- Quem tem um celular pareado lê e muda o caderno inteiro. Não há conexão só de leitura.
- O servidor do Windows só existe depois do primeiro convite e aceita apenas endereços da rede local. Ele fica aberto até o Planner sair.
- O caderno e as cópias **não são criptografados**. Quem usa a mesma conta do Windows consegue abri-los.
- No Android, o caderno entra na cópia de segurança da conta Google, se a pessoa a tiver ligada.
- O título da tarefa aparece na notificação, inclusive na tela bloqueada, conforme os ajustes do celular.
- O instalador do Windows não é assinado, então o SmartScreen pode avisar.
- Sem o WebView2, o instalador baixa o da Microsoft, com licença da pessoa, e confere a assinatura antes de abrir. O Windows 11 já vem com ele.
- **Apagar tudo** na remoção não toca nas cópias em `Documentos\Tokibi Planner` nem no caderno do celular.
