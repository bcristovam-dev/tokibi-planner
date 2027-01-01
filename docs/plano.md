# Plano do Tokibi Planner

## A ideia

**2027 vai ser costurado um dia de cada vez.** O planner não é uma lista: é uma peça de feltro que você faz durante o ano.

| Tempo | Objeto | O que se faz |
| --- | --- | --- |
| Dia | Varal com três faixas de céu | Pendurar, mudar de hora, recolher no cesto |
| Semana | Bolsos na parede | Distribuir |
| Ano | Trilha de 365 botões | Ver para onde foram os dias |
| Vida | Novelos de linha | Dar cor ao que importa |

Tudo se liga por um fio: a tarefa tem a cor de uma linha, e o botão do dia nasce com as cores das linhas que você usou. Em dezembro, a trilha mostra o ano sem nenhum gráfico.

## O que faz dele diferente

1. **Um ritual para fechar o dia.** Costurar o botão leva menos de um minuto e resolve o que sobrou.
2. **Sem culpa.** Dia pulado é um espaço na trilha, e dá para costurar depois. Não existe sequência para perder.
3. **O companheiro cresce com o ano.** Cada linha de evolução pede 40 dias. As cinco pedem 200, então a coleção de 25 cabe em 2027 com 165 dias de folga.
4. **Começa na virada.** O botão zero é 31 de dezembro. Há uma carta lacrada que só abre no fim do ano seguinte.
5. **É brasileiro.** Varal, feriados nacionais, São João, Saci, Boto, Matinta, Boitatá e Curupira.
6. **É seu.** Sem conta, sem anúncio e sem servidor. O celular e o computador conversam direto, pelo Wi-Fi de casa.

## Para quem

Quem já largou outros planners por eles parecerem trabalho. Primeiro usuário: o Bryan.

## Etapas

### 1. Primeira versão (0.1) — pronta para testar

Hoje, Semana, Ano, Linhas, Companheiro, costura do dia, abertura, repetições, entrada por texto, cópias entre aparelhos e lembretes no Android.

**Está boa quando:** instala nos dois aparelhos, sobrevive a sete dias de uso real sem perder nada e abre em até dois segundos no moto g(20).

### 2. Os dois aparelhos juntos (0.2) — instalada, em uso

- [Sincronizar pelo Wi-Fi](arquitetura/conexao.md), com QR Code ou código, sem conta.
- Planner ao lado do relógio do Windows quando a janela fecha, com aviso na hora das tarefas.
- Ícone próprio.

**Está boa quando:** uma mudança feita em um aparelho aparece no outro em até 15 segundos, e uma semana de uso alternado não perde nem duplica nada.

### 3. Instalador em forma de lata (0.3) — compilado, falta testar

- Uma lata de biscoito com o planner dentro, que instala, atualiza e remove.
- Escolha de pasta clara, já na primeira tela.
- Opção de abrir junto com o Windows.
- No celular, a [introdução](design/telas.md#introdução-do-celular).

**Está boa quando:** atualiza a 0.2.0 sem tocar no caderno, instala em outro disco e remove sem deixar sobra.

### 4. Dentro do Tokibi (0.4)

- O Caderno e os widgets de tarefa do Desktop mostram o varal.
- O mesmo companheiro nos dois apps. **Decidir antes:** no Desktop ele cresce por tempo e cuidado; aqui, por dia costurado.
- Widget do Android com o varal do dia.
- Foto do dia vinda do Tokibi CAM no botão.

### 5. Para mais gente (1.0)

- Chave própria de assinatura e página para baixar.
- Pôster do ano: a trilha pronta para imprimir.
- Virada para 2028, com a trilha antiga guardada.
- iPhone pela web, [sem licença anual](arquitetura/iphone.md).

## Riscos

| Risco | O que fazer |
| --- | --- |
| Animações pesarem em celular simples | Medir no moto g(20). As imagens têm até 12 quadros e nada roda com o app fora da tela |
| Perder o caderno | Gravação em duas etapas, versão anterior no Windows, cópia manual e a cópia de segurança do Android |
| O visual cansar | As telas de uso diário têm pouco movimento. Acompanhar na primeira semana |
| Direitos da arte | As peças são próprias ou do Desktop. A pelagem usa código MIT, já creditado |

## Decisões em aberto

- O companheiro será o mesmo do Desktop ou um só do Planner?
- O app será gratuito, pago uma vez ou parte de um pacote Tokibi?
- O nome no celular fica **Planner** ou **Tokibi Planner**?
