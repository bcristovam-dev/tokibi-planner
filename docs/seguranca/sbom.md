# SBOM e Grype

O SBOM é a lista do que vai dentro de uma release, com nome e versão. Com ela, dá para saber se uma falha descoberta depois afeta uma versão já publicada.

| Peça | O que faz |
| --- | --- |
| [CycloneDX](https://cyclonedx.org/docs/1.5/json/) | O formato da lista. Usamos o 1.5, em JSON, como no Tokibi Desktop |
| [Grype](https://oss.anchore.com/docs/installation/grype/) | Compara a lista com as falhas já conhecidas |

## Gerar

Depois de `gerar-windows.bat` e `gerar-apk.bat`, dê dois cliques em `preparar-release.bat`. Se o Grype faltar, ele oferece instalar pelo winget.

| Arquivo em `target/release-prep/v<versão>` | Vai na release |
| --- | --- |
| `tokibi-planner-<versão>.cdx.json` | Sim |
| `SHA256SUMS.txt` | Sim |
| `conferencia/tokibi-planner-<versão>.grype.json` | Não. É o relatório completo, para consulta |

O script para se um instalador for mais antigo que o código. Se a [CLI do CycloneDX](https://github.com/CycloneDX/cyclonedx-cli) estiver instalada, ela também confere o formato.

## O que a lista cobre

| Parte | De onde vem |
| --- | --- |
| Planner e instalador do Windows | `Cargo.lock` dos dois, filtrado para Windows de 64 bits. Inclui o que só é usado para compilar |
| Android | A biblioteca padrão do Kotlin, na versão de `apps/android/build.gradle.kts`, e as anotações que vêm com ela |
| Interface | Nenhuma biblioteca vai dentro dela. `esbuild`, `typescript` e a CLI do Tauri aparecem como `excluded`, porque só compilam |
| Fontes | Bagel Fat One e Inter, com o SHA-256 de cada arquivo |
| WebView2 | Citado sem versão. Ele fica fora do instalador e se atualiza sozinho |
| Instalador e APK | Nome e SHA-256 |

A lista sai dos arquivos do projeto, e não de uma leitura byte a byte dos programas prontos. Por isso ela se declara `incomplete`. Bibliotecas do próprio Windows e do Android ficam de fora.

## Como avaliar um aviso do Grype

1. **Está no que a pessoa instala?** Um aviso em algo `excluded` ou usado só na compilação não chega aos aparelhos.
2. **O Planner usa a parte com defeito?** Leia o aviso do mantenedor, pelo código que o Grype mostra.
3. **Já existe versão corrigida?** Atualize, compile de novo e rode o script outra vez. O Dependabot costuma abrir esse pull request sozinho.
4. **Não há correção e afeta o Planner?** Não publique sem decidir o que fazer, e conte em **Antes de atualizar**.

Uma análise limpa quer dizer que nada conhecido bateu com a lista naquele dia. Rode de novo antes de cada release.
