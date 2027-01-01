<#
.SYNOPSIS
  Gera o instalador do Tokibi Planner para Windows.
.DESCRIPTION
  Precisa do Node.js e do Rust, os mesmos do Tokibi Desktop. Compila o Planner e o instalador em forma de lata (apps\instalador), que sai em target\instaladores.
#>
. "$PSScriptRoot\comum.ps1"
Start-Registro 'gerar-windows'
$codigo = 0
try {
  Write-Linha "Tokibi Planner: gerar instalador do Windows ($(Get-Date -Format 'yyyy-MM-dd HH:mm'))" 'Cyan'
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js não encontrado.' }
  if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) { throw 'Rust não encontrado. Instale em https://rustup.rs e rode de novo.' }
  Update-Interface
  Push-Location "$raiz\apps\windows"
  try {
    Install-Dependencias 'Instalar o Tauri'
    Write-Linha ''
    Write-Linha 'A primeira compilação leva alguns minutos.' 'Cyan'
    Invoke-Etapa 'Compilar o Planner e montar o instalador' 'npm run instalador'
  } finally { Pop-Location }
  $pronto = Get-ChildItem "$raiz\target\instaladores\*-setup.exe" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1 -ExpandProperty FullName
  if (-not $pronto) { throw 'A montagem terminou, mas não achei o instalador.' }
  Write-Linha ''
  Write-Linha "Instalador pronto: $pronto" 'Green'
  Start-Process explorer.exe "/select,`"$pronto`""
} catch { $codigo = 1; Show-Erro $_ } finally { $script:log.Close() }
exit $codigo
