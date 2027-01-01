<#
.SYNOPSIS
  Deixa pronta a pasta de uma release: instalador, APK, SBOM em CycloneDX, análise do Grype e hashes.
.DESCRIPTION
  Não compila nem publica nada. Rode antes o gerar-windows.bat e o gerar-apk.bat. Tudo sai em target\release-prep\v<versão>.
#>
. "$PSScriptRoot\comum.ps1"

<# .SYNOPSIS Data da mudança mais nova em pastas do projeto, só entre os arquivos que vão para o Git. .PARAMETER Pastas Pastas a olhar. #>
function Get-UltimaMudanca([string[]]$Pastas) {
  $arquivos = @(& git -c core.quotepath=off ls-files --cached --others --exclude-standard -- $Pastas)
  return ($arquivos | Where-Object { Test-Path -LiteralPath $_ } | ForEach-Object { (Get-Item -LiteralPath $_).LastWriteTime } | Sort-Object | Select-Object -Last 1)
}

<# .SYNOPSIS Para se um arquivo pronto não existe ou é mais antigo que o código dele. .PARAMETER Arquivo Arquivo pronto. .PARAMETER Pastas Código que entra nele. .PARAMETER Gerador Script que o refaz. #>
function Assert-Atual([string]$Arquivo, [string[]]$Pastas, [string]$Gerador) {
  $nome = Split-Path $Arquivo -Leaf
  if (-not (Test-Path $Arquivo)) { throw "Falta o arquivo $nome. Rode $Gerador e tente de novo." }
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) { return }
  $mudou = Get-UltimaMudanca $Pastas
  if ($mudou -and $mudou -gt (Get-Item $Arquivo).LastWriteTime) { throw "$nome é mais antigo que o código (mudou em $($mudou.ToString('dd/MM HH:mm'))). Rode $Gerador e tente de novo." }
}

<# .SYNOPSIS Relê os caminhos do Windows. Um programa recém-instalado só aparece sozinho em janelas abertas depois. #>
function Update-Caminhos {
  $env:Path = @($env:Path, [Environment]::GetEnvironmentVariable('Path', 'Machine'), [Environment]::GetEnvironmentVariable('Path', 'User'), "$env:LOCALAPPDATA\Microsoft\WinGet\Links") -join ';'
}

<# .SYNOPSIS Procura o Grype e, se faltar, pergunta se pode instalar pelo winget. Devolve se ele está pronto. #>
function Find-Grype {
  Update-Caminhos
  if (Get-Command grype -ErrorAction SilentlyContinue) { return $true }
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { return $false }
  if ((Read-Host 'O Grype procura falhas conhecidas e não está instalado. Instalar agora pelo winget? (S/N)') -notmatch '^[sS]') { return $false }
  Invoke-Etapa 'Instalar o Grype' 'winget install --id Anchore.Grype --exact --accept-source-agreements --accept-package-agreements' | Out-Null
  Update-Caminhos
  return [bool](Get-Command grype -ErrorAction SilentlyContinue)
}

Start-Registro 'preparar-release'
$codigo = 0
Push-Location $raiz
try {
  # Os programas chamados aqui escrevem em UTF-8.
  try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch { }
  $versao = (Get-Content "$raiz\apps\planner\package.json" -Raw -Encoding UTF8 | ConvertFrom-Json).version
  Write-Linha "Tokibi Planner: preparar a release v$versao ($(Get-Date -Format 'yyyy-MM-dd HH:mm'))" 'Cyan'
  foreach ($programa in 'node', 'cargo') { if (-not (Get-Command $programa -ErrorAction SilentlyContinue)) { throw "Não achei o $programa. Ele é o mesmo usado pelo gerar-windows.bat." } }

  $instalador = "TokibiPlanner_${versao}_x64-setup.exe"
  $apk = "TokibiPlanner-$versao.apk"
  $sbom = "tokibi-planner-$versao.cdx.json"
  $prontos = "$raiz\target\instaladores"
  Assert-Atual "$prontos\$instalador" @('apps/planner', 'apps/windows', 'apps/instalador') 'gerar-windows.bat'
  Assert-Atual "$prontos\$apk" @('apps/planner', 'apps/android') 'gerar-apk.bat'
  if ((Get-Command git -ErrorAction SilentlyContinue) -and @(& git status --porcelain -- apps).Count -gt 0) { Write-Linha 'Atenção: há mudanças em apps que ainda não estão em um commit. A tag precisa apontar para o mesmo código.' 'Yellow' }

  $pasta = "$raiz\target\release-prep\v$versao"
  $conferencia = "$pasta\conferencia"
  New-Item -ItemType Directory -Force $conferencia | Out-Null
  Copy-Item "$prontos\$instalador" $pasta -Force
  Copy-Item "$prontos\$apk" $pasta -Force

  Invoke-Etapa 'Gerar o SBOM em CycloneDX' "node ferramentas\gerar-sbom.mjs `"$pasta`""

  Push-Location $pasta
  try {
    if (Get-Command cyclonedx -ErrorAction SilentlyContinue) { Invoke-Etapa 'Conferir o formato com a CLI do CycloneDX' "cyclonedx validate --input-file $sbom --input-format json --input-version v1_5 --fail-on-errors" }
    if (Find-Grype) {
      $relatorio = "conferencia\tokibi-planner-$versao.grype.json"
      Invoke-Etapa 'Atualizar a base de falhas do Grype' 'grype db update'
      Invoke-Etapa 'Procurar falhas conhecidas' "grype sbom:$sbom -q -o table -o json=$relatorio"
      $achados = @((Get-Content $relatorio -Raw -Encoding UTF8 | ConvertFrom-Json).matches | Where-Object { $_ })
      $graves = @($achados | Where-Object { $_.vulnerability.severity -in 'Critical', 'High' })
      Write-Linha ''
      if ($achados.Count -eq 0) { Write-Linha 'Grype: nenhuma falha conhecida.' 'Green' }
      else { Write-Linha "Grype: $($achados.Count) aviso(s), $($graves.Count) grave(s). Confira a lista acima antes de publicar. Como avaliar: docs\seguranca\sbom.md" 'Yellow' }
    } else { Write-Linha ''; Write-Linha 'Grype: não rodou, porque não está instalado. O resto está pronto.' 'Yellow' }

    # Uma linha por arquivo, no formato que o sha256sum confere.
    $linhas = foreach ($arquivo in $instalador, $apk, $sbom) { "$((Get-FileHash $arquivo -Algorithm SHA256).Hash.ToLower())  $arquivo" }
    [IO.File]::WriteAllText("$pasta\SHA256SUMS.txt", (($linhas -join "`n") + "`n"), (New-Object System.Text.ASCIIEncoding))
  } finally { Pop-Location }

  Write-Linha ''
  Write-Linha "Pasta pronta: $pasta" 'Green'
  Write-Linha "Anexe na release: $instalador, $apk, $sbom e SHA256SUMS.txt"
  if (-not (Test-Path "$pasta\RELEASE_NOTES.md")) { Write-Linha 'Falta o texto em RELEASE_NOTES.md. O modelo está em docs\releases.md.' 'Yellow' }
  Start-Process explorer.exe "`"$pasta`""
} catch { $codigo = 1; Show-Erro $_ } finally { Pop-Location; $script:log.Close() }
exit $codigo
