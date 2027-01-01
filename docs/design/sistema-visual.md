# Sistema visual

Mesma mesa do Tokibi Desktop: feltro, madeira e linha. Os valores ficam no começo de `apps/planner/src/estilos.css`.

## Cores

| Nome | Valor | Uso |
| --- | --- | --- |
| `--moldura` | `#221f2e` | Fundo da janela |
| `--creme` | `#fff3dc` | Texto sobre feltro escuro, balões e painéis |
| `--tinta` | `#2a1030` | Texto sobre cor clara |
| `--destaque` | `#ffb940` | Ação principal e aba aberta |

**Céu do varal:** manhã `#8fd3dc`, tarde `#ffb067`, noite `#45378c`, chão `#3f7f55`.

**Linhas:** âmbar `#ffb940`, coral `#ff8f9c`, água `#5cc9bd`, violeta `#b49df5`, folha `#9ad662`, rio `#7bbcf5` e creme. Cada uma tem botão e novelo próprios. O texto sobre elas é sempre `--tinta`.

**Meses:** cada retalho da trilha tem um tom próprio, sempre escuro, com texto creme.

## Letras

- **Bagel Fat One:** títulos, dias e meses.
- **Inter** 500, 600 e 700: todo o resto. Campos de texto com 16 px, para o celular não dar zoom.

## Peças

Ficam em `public/arte/pecas` e saem de `node ferramentas/gerar-pecas.mjs`, com o motor de pelúcia do Desktop: botões, novelos, cesto, prendedor, bolso, sol, lua, estrela, nuvem, envelope e lacre.

Peça nova: acrescente o contorno em `pecas-pagina.ts`, rode o comando e confira ao lado das outras. Não misture com emoji nem com ícone de outro estilo.

## Ícone

![](icone/icone.svg)

O companheiro costurado: rosto e chifres da família Tokibi, um **olho de botão** e as três faixas do varal ao fundo. O ícone do Desktop tem os dois olhos, então os dois ficam diferentes lado a lado.

| Arquivo | Uso |
| --- | --- |
| `icone/icone.svg` | 48 px ou mais |
| `icone/icone-pequeno.svg` | Abaixo de 48 px, sem pontos de costura nem brilho |
| `ic_frente`, `ic_fundo`, `ic_silhueta` e `ic_aviso` | Vetores do Android, editados à mão |

Mudou um SVG, rode `node ferramentas/gerar-icone.mjs`. As ideias que ficaram de fora estão em `icone/ideias`.

## Lata do instalador

| O que | De onde sai |
| --- | --- |
| Tampa, verso, interior e forminha | `node ferramentas/gerar-lata.mjs`, que usa Python com numpy e OpenCV |
| Peças dos meses e ovos | As mesmas do Planner, copiadas na montagem |

Ela segue o que o app já usa: a linha coral mostra o avanço, e a linha arrebentada, uma falha. O metal só existe aqui.

## Formas com significado

| Forma | Quer dizer |
| --- | --- |
| Pano reto | Tarefa sem horário |
| Pano com corte de bandeirinha | Compromisso com horário |
| Botão com X | Dia costurado. A cor é a linha mais usada; o X, a segunda |
| Estrela no botão | Dia memorável |
| Casa tracejada | Dia que passou sem botão |
| Casa âmbar | Feriado |

## Medidas e movimento

- Área de toque de 44 px. Na trilha, as casas são menores e ganham 5 px de folga em volta.
- Vibração com os nomes do Tokibi CAM: `tick`, `tap` e `success`.
- "Remover animações" do sistema para os panos e os painéis e troca o companheiro pelo retrato parado.
