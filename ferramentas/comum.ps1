<#
.SYNOPSIS
  Funções que os geradores do Planner dividem: registro em arquivo, etapas e procura de programas. Vieram do gerar-apk do Tokibi CAM.
#>
$ErrorActionPreference = 'Continue'
$raiz = Split-Path $PSScriptRoot -Parent

<# .SYNOPSIS Abre o arquivo de registro. .PARAMETER Nome Nome do arquivo, sem extensão. #>
function Start-Registro([string]$Nome) {
  $pasta = Join-Path $raiz 'target\logs'
  New-Item -ItemType Directory -Force $pasta | Out-Null
  $script:arquivoLog = Join-Path $pasta "$Nome.log"
  $script:log = New-Object System.IO.StreamWriter($script:arquivoLog, $false, (New-Object System.Text.UTF8Encoding($false)))
  $script:log.AutoFlush = $true
}

<# .SYNOPSIS Escreve na tela e no registro. .PARAMETER Texto Linha. .PARAMETER Cor Cor na tela. #>
function Write-Linha([string]$Texto, [string]$Cor = 'Gray') {
  Write-Host $Texto -ForegroundColor $Cor
  $script:log.WriteLine($Texto)
}

<# .SYNOPSIS Roda um comando e para tudo se ele falhar. .PARAMETER Titulo Nome da etapa. .PARAMETER Comando Linha de comando. #>
function Invoke-Etapa([string]$Titulo, [string]$Comando) {
  Write-Linha ''
  Write-Linha "== $Titulo" 'Yellow'
  Write-Linha "> $Comando"
  & cmd.exe /d /c "$Comando 2>&1" | ForEach-Object { Write-Linha "$_" }
  if ($LASTEXITCODE -ne 0) { throw "Falhou em: $Titulo (código $LASTEXITCODE)" }
}

<#
.SYNOPSIS
  Instala as dependências da pasta atual, se faltarem. O npm só grava `.package-lock.json` quando termina, então uma pasta sem ele ficou pela metade e é refeita.
.PARAMETER Titulo
  Nome da etapa.
#>
function Install-Dependencias([string]$Titulo) {
  if (Test-Path 'node_modules\.package-lock.json') { return }
  if (Test-Path 'node_modules') {
    Write-Linha ''
    Write-Linha 'A última instalação parou no meio. Vou refazer.' 'Cyan'
    try { Remove-Item 'node_modules' -Recurse -Force -ErrorAction Stop }
    catch { throw "Não consegui apagar a pasta $(Join-Path (Get-Location) 'node_modules'). Feche outros terminais e editores que usem o projeto e rode de novo." }
  }
  Invoke-Etapa $Titulo 'npm install --no-audit --no-fund'
}

<# .SYNOPSIS Refaz a interface quando o Node e as dependências estão no lugar; sem eles, usa a que já veio pronta em dist. #>
function Update-Interface {
  $interface = Join-Path $raiz 'apps\planner'
  if (Get-Command node -ErrorAction SilentlyContinue) {
    Push-Location $interface
    try {
      Install-Dependencias 'Instalar as ferramentas da interface'
      Invoke-Etapa 'Montar a interface' 'npm run build'
    } finally { Pop-Location }
  } elseif (-not (Test-Path "$interface\dist\index.html")) { throw 'Node.js não encontrado, e a interface ainda não foi montada.' }
}

<# .SYNOPSIS Procura um JDK 17 (de preferência) ou 21. #>
function Find-Jdk {
  $candidatos = @($env:JAVA_HOME, "$env:ProgramFiles\Android\Android Studio\jbr")
  $pastas = @("$env:ProgramFiles\Java", "$env:ProgramFiles\Eclipse Adoptium", "$env:ProgramFiles\Microsoft", "$env:ProgramFiles\Zulu", "$env:ProgramFiles\Amazon Corretto", "$env:USERPROFILE\.jdks", "$env:USERPROFILE\.gradle\jdks")
  foreach ($pasta in $pastas) { $candidatos += @(Get-ChildItem $pasta -Directory -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName }) }
  # Confere cada pasta duas vezes: primeiro atrás do 17, depois do 21.
  foreach ($versao in '17', '21') {
    foreach ($jdk in $candidatos) {
      if (-not $jdk -or -not (Test-Path "$jdk\bin\javac.exe") -or -not (Test-Path "$jdk\release")) { continue }
      if (Select-String -Path "$jdk\release" -Pattern "^JAVA_VERSION=`"$versao[\.`"]" -Quiet) { return $jdk.TrimEnd('\') }
    }
  }
  return $null
}

<# .SYNOPSIS Procura a pasta do Android SDK. #>
function Find-Sdk {
  foreach ($sdk in @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT, "$env:LOCALAPPDATA\Android\Sdk")) {
    if ($sdk -and ((Test-Path "$sdk\platform-tools") -or (Test-Path "$sdk\platforms"))) { return $sdk }
  }
  return $null
}

<# .SYNOPSIS Mostra o erro e onde está o registro completo. .PARAMETER Erro Erro capturado. #>
function Show-Erro($Erro) {
  Write-Linha ''
  Write-Linha "ERRO: $($Erro.Exception.Message)" 'Red'
  Write-Host "Registro completo: $script:arquivoLog" -ForegroundColor Yellow
}
