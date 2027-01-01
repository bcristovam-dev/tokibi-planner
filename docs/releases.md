# Releases

Uma release tem uma tag, um texto e quatro arquivos, todos do mesmo commit da `main`. O formato é o do Tokibi Desktop.

| O que | Padrão | Exemplo |
| --- | --- | --- |
| Tag | `v<versão>` | `v0.3.0` |
| Título | `Tokibi Planner v<versão> — Windows x64 e Android` | `Tokibi Planner v0.3.0 — Windows x64 e Android` |
| Arquivos | Instalador, APK, SBOM e `SHA256SUMS.txt` | `TokibiPlanner_0.3.0_x64-setup.exe` |

## Qual número usar

| Mudou | Exemplo |
| --- | --- |
| Correção, desempenho, segurança ou ajuste pequeno | `0.3.0` → `0.3.1` |
| Função nova ou mudança que a pessoa percebe | `0.3.1` → `0.4.0` |
| Produto pronto para todo mundo | `0.x` → `1.0.0` |

Uma versão publicada não muda. Se um arquivo precisar ser trocado, sai um número novo.

## Passo a passo

1. Suba a versão nos [arquivos listados em Compilar](arquitetura/compilar.md#versão) e feche a seção dela no `CHANGELOG.md`.
2. Leve tudo para a `main` por pull request.
3. Na `main` atualizada, rode `gerar-windows.bat` e `gerar-apk.bat`. Instale os dois e use um pouco antes de publicar.
4. Dê dois cliques em `preparar-release.bat`. Ele junta os arquivos, gera o [SBOM, roda o Grype](seguranca/sbom.md) e calcula os hashes em `target/release-prep/v<versão>`. Resolva os avisos graves antes de seguir.
5. Escreva o texto em `RELEASE_NOTES.md`, na mesma pasta, com o modelo abaixo.
6. Na [página de nova release](https://github.com/bcristovam-dev/tokibi-planner/releases/new), crie a tag a partir da `main`, cole o título e o texto e anexe os quatro arquivos. Marque **Pre-release** enquanto a versão for de teste.
7. Depois de publicar, troque "Em desenvolvimento" pela data no `CHANGELOG.md`. Uma versão que ficou sem release vira "Não publicada".

## Modelo do texto

```markdown
## <A novidade principal, em uma frase>

<Uma ou duas frases: o que a pessoa consegue fazer agora que não conseguia antes.>

### <Lugar do app: Hoje, Semana, Ano, Companheiro, Celular e computador juntos, Android, Windows>
- **<Nome do que mudou>:** <o que faz, do ponto de vista de quem usa>.

### Correções
- <O que acontecia de errado>.

## Antes de atualizar
- **<Windows, Android ou Seus dados>:** <o que a pessoa precisa fazer ou saber>.

## Arquivos
- `TokibiPlanner_<versão>_x64-setup.exe`: instalador para Windows x64. Ele não tem assinatura digital, e o Windows pode mostrar um aviso ao abrir.
- `TokibiPlanner-<versão>.apk`: app para Android, assinado com uma chave de teste.
- `tokibi-planner-<versão>.cdx.json`: SBOM no formato CycloneDX.
- `SHA256SUMS.txt`: hashes dos três arquivos.

A lista completa está no [CHANGELOG](https://github.com/bcristovam-dev/tokibi-planner/blob/v<versão>/CHANGELOG.md).
```

## Como escrever

- Comece pelo que mais importa para quem usa. Detalhe de código fica no diário.
- Um item, uma mudança. Use os nomes que aparecem na tela, em negrito.
- Apague as seções que ficarem vazias.
- Em **Correções**, conte o problema que a pessoa via, não a causa.
- **Antes de atualizar** traz só o que exige uma ação ou pode surpreender: reinstalar, atualizar os dois aparelhos, permissão nova.
- Não prometa o que ainda não saiu nem o que não foi testado.

## Chave do Android

O APK usa a chave de teste deste PC. O Android só atualiza um app assinado com a mesma chave, então um APK feito em outro PC não instala por cima. Antes de divulgar para mais gente, crie uma chave própria e guarde uma cópia dela fora do repositório: trocar depois obriga todo mundo a desinstalar.
