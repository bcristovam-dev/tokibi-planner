<#
.SYNOPSIS
  Gera o APK do Tokibi Planner neste PC e, com um celular no cabo USB, oferece instalar.
.DESCRIPTION
  Precisa do JDK 17 e do Android SDK, os mesmos do Tokibi CAM. O APK sai em target\instaladores.
#>
. "$PSScriptRoot\comum.ps1"
Start-Registro 'gerar-apk'
$codigo = 0
try {
  Write-Linha "Tokibi Planner: gerar APK ($(Get-Date -Format 'yyyy-MM-dd HH:mm'))" 'Cyan'
  $jdk = Find-Jdk
  $sdk = Find-Sdk
  Write-Linha "JDK: $jdk"
  Write-Linha "SDK: $sdk"
  if (-not $jdk) { throw 'Não achei um JDK 17 (nem 21). Instale o Temurin 17 em https://adoptium.net e rode de novo.' }
  if (-not $sdk) { throw 'Não achei o Android SDK. Instale o Android Studio, abra uma vez e rode de novo.' }
  $env:JAVA_HOME = $jdk
  $env:ANDROID_HOME = $sdk
  $env:ANDROID_SDK_ROOT = $sdk
  $env:Path = "$jdk\bin;$sdk\platform-tools;$env:Path"

  Update-Interface
  Push-Location "$raiz\apps\android"
  try {
    Write-Linha ''
    Write-Linha 'Na primeira vez o Gradle baixa arquivos e pode parecer parado. Deixe rodando.' 'Cyan'
    Invoke-Etapa 'Compilar o APK' '.\gradlew.bat --no-daemon assembleRelease'
  } finally { Pop-Location }

  $gerado = "$raiz\apps\android\app\build\outputs\apk\release\app-release.apk"
  if (-not (Test-Path $gerado)) { throw "O Gradle terminou, mas o APK não está em $gerado" }
  $versao = (Get-Content "$raiz\apps\planner\package.json" -Raw -Encoding UTF8 | ConvertFrom-Json).version
  $destino = "$raiz\target\instaladores"
  New-Item -ItemType Directory -Force $destino | Out-Null
  $apk = "$destino\TokibiPlanner-$versao.apk"
  Copy-Item $gerado $apk -Force
  Write-Linha ''
  Write-Linha "APK pronto: $apk" 'Green'

  $adb = "$sdk\platform-tools\adb.exe"
  $celulares = @()
  if (Test-Path $adb) { $celulares = @(& $adb devices | Where-Object { $_ -match '\sdevice$' }) }
  if ($celulares.Count -eq 1 -and (Read-Host 'Celular encontrado no USB. Instalar agora? (S/N)') -match '^[sS]') {
    Invoke-Etapa 'Instalar no celular' "`"$adb`" install -r `"$apk`""
    Write-Linha 'Instalado. Procure por Planner nos aplicativos.' 'Green'
  } elseif ($celulares.Count -ne 1) {
    Write-Linha 'Ligue um celular no cabo, com a depuração USB ativa, e rode de novo para instalar.'
    Start-Process explorer.exe "/select,`"$apk`""
  }
} catch { $codigo = 1; Show-Erro $_ } finally { $script:log.Close() }
exit $codigo
