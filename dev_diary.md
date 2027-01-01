# Diário de desenvolvimento

## 2027-01-01

### 0.3.1: ferramentas do Android

- **Motivo:** o Dependabot propôs, em dois pull requests separados, versões que não funcionam juntas. O Kotlin 2.5.0 pede Gradle 8.14, e o plugin 8.13.2 só garante suporte até o Kotlin 2.3.
- **Escolha:** plugin 8.13.2, Kotlin 2.3.21 e Gradle 8.13. O bloco `kotlinOptions` virou `compilerOptions`, e as Build Tools passaram para a 35.
- **Dependabot:** para essas três peças, ele só propõe correções.
- **Não conferido:** o APK ainda não foi compilado com as versões novas.

### v0.3.0 publicada

- Primeira release, com instalador, APK, SBOM e hashes. O Bryan testou o instalador antes de publicar.

### Releases, SBOM e Grype

- **Padrão:** [texto, número e passo a passo](docs/releases.md) no formato do Tokibi Desktop.
- **`preparar-release.bat`:** junta instalador e APK, gera o SBOM em CycloneDX 1.5, roda o Grype e calcula os hashes. Para se um arquivo for mais antigo que o código.
- **Conferido:** o gerador do SBOM com os `Cargo.lock`, o instalador e o APK de verdade, mas com o Cargo simulado. O conteúdo do APK foi aberto para confirmar que só há o Kotlin dentro.
- **No PC do Bryan:** o script rodou inteiro na primeira vez e instalou o Grype 0.124.0. Nenhuma falha conhecida na v0.3.0.

### Repositório no GitHub

- **Branches:** `main` e `bcristovam-dev`, como no Tokibi Desktop. O repositório é público.
- **Dependabot:** npm, Cargo e Gradle, toda segunda-feira, com as mudanças pequenas agrupadas.
- **Conferido antes do primeiro commit:** nenhuma senha, chave ou arte comprada entre os arquivos.

### 0.3.0: a introdução do celular

- **Pedido:** uma introdução marcante antes de o Planner abrir, no celular. O Bryan aprovou um protótipo jogável antes de ela entrar no app.
- **Conceito:** a noite está costurada, e o botão que a pessoa puxa vira o sol. Tudo usa as artes que já existiam.
- **Decisão:** a completa só na primeira vez, porque um planner se abre várias vezes ao dia. Nas outras, um segundo.
- **Conferido:** 8 roteiros no Chrome com o Android simulado: primeira vez até o Hoje, abertura curta, rever pelos Ajustes, QR Code, Windows sem introdução, girar o celular no meio, tela de 320 × 568 e arte que falha. As 14 regras, os 15 roteiros do Planner e os 8 da sincronização continuam passando.
- **Não conferido:** nenhum celular de verdade. A fluidez foi medida só com o processador simulado 6 vezes mais lento.
- **Instalador:** o `gerar-windows.bat` terminou no PC do Bryan sem avisos do Rust, e o pacote foi conferido (23,7 MB). Falta saber como ele se comporta ao instalar.

## 2026-12-31

### 0.3.0: o instalador é uma lata

- **Pedido:** um instalador fora da curva, como o do Tokibi Desktop, com mockups antes do código. Na primeira versão dos mockups, escolher a pasta era confuso; na segunda, aprovada, o destino e o botão aparecem na tampa.
- **Conceito:** lata de biscoito que não tem biscoito. A janela é a própria lata, e os meses enchem as forminhas.
- **Motor:** adaptado do instalador do Desktop e reduzido a dois arquivos instalados. Os nomes e as chaves do registro são os do instalador antigo, para a 0.2.0 ser atualizada por cima.
- **No app:** o Planner agora sai quando o instalador pede e, aberto pelo Windows, fica só ao lado do relógio.
- **Conferido:** os testes do motor (instalar, atualizar, remover, desfazer na falha e recusar pacote estragado); 13 roteiros das telas no Chrome, com um Windows simulado, incluindo cancelar, falhas, pasta protegida e movimento reduzido; a montagem, com programas de mentira no lugar do Rust; as 14 regras e os 12 roteiros do Planner.
- **Conferido pela metade:** o Rust passou no compilador com versões simuladas do Tauri e do Windows.
- **Não conferido:** nada do instalador rodou no Windows ainda: compressão, registro, atalhos, permissão de administrador e recorte da janela.

### 0.2.0: os dois aparelhos conversam

- **Pedido:** celular e computador com os mesmos dados, na mesma rede, sem conta; o Planner na bandeja ao fechar; um ícone próprio, inspirado no do Tokibi.
- **Conexão:** o celular chama, o computador responde, e a página junta com a função `juntar`, que já existia. [Desenho completo](docs/arquitetura/conexao.md)
- **Ícone:** quatro ideias desenhadas. Ficou o olho de botão. As outras estão em `docs/design/icone/ideias`.
- **Conferido:** 14 testes de regras e 8 do protocolo em Rust. `Conexao.kt` e `Rede.kt` de verdade, rodando em Java, contra um servidor TLS que usa o `protocolo.rs`: procura, código errado, pareamento, caderno de 3 MB, chave desfeita e um intruso com o código certo, que foi barrado. Duas telas do app sincronizando no Chrome, com a rede simulada: celular novo, ida, volta, mudanças feitas longe, desconectar e QR Code. O QR Code foi lido por um leitor (OpenCV).
- **Conferido pela metade:** o Rust do Windows e o Kotlin passaram nos compiladores, mas com versões simuladas das bibliotecas do Tauri, do `rustls` e do Android.
- **Depois, no PC do Bryan:** o Rust compilou com as bibliotecas de verdade (versão de desenvolvimento). O `gerar-windows.bat` parou em "tsc não é reconhecido", porque uma instalação do npm tinha sido interrompida e o script só olhava se a pasta existia. Agora ele percebe e refaz.
- **Compilado e instalado:** instalador do Windows (15,6 MB) e APK (14,2 MB) gerados pelos scripts no PC do Bryan, e APK instalado no celular dele pelo cabo.
- **Teste do Bryan:** "está tudo ok". Ele não detalhou os pontos, então os casos menos comuns seguem listados no [handoff](handoff.md).

### 0.1.0: do zero à primeira versão

- **Pedido:** um planner para 2027, no Windows e no Android, com a identidade do Tokibi Desktop, os companheiros e um visual diferente dos apps do mercado. Plano completo, mockups, documentação e implementação no mesmo dia.
- **Conceito:** o ano costurado. Dia é varal, semana são bolsos, ano é trilha de botões. As cores vêm das linhas da pessoa.
- **Arquitetura:** uma interface em TypeScript sem dependências (`apps/planner`), aberta pelo Tauri no Windows e por uma casca Kotlin no Android, igual à do Companion do Desktop. [Motivo](docs/decisoes/ADR-0001-uma-interface-duas-cascas.md)
- **Arte:** 24 peças novas de feltro (`ferramentas/gerar-pecas.mjs`), feitas com o motor de pelúcia do Desktop, e 215 animações dos companheiros reduzidas (`ferramentas/preparar_pets.py`). A textura do feltro ficou com metade da força da original, para o texto pequeno.
- **Conferido:** tipos sem erro; 12 testes de regras; no Chrome, com relógio simulado: abertura, criar, arrastar com mouse e com dedo, desfazer, costurar, nascimento, virada do ano, reabrir, juntar cópias e botão Voltar; sete tamanhos de tela, de 320 × 568 a 1920 × 1080, sem nada passando da largura; a política de segurança do Windows aplicada no navegador, sem bloqueios.
- **Não conferido:** o APK e o instalador ainda não foram compilados. Nada foi visto em um celular nem na janela do Windows.
