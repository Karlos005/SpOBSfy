<#
  Pára o servidor que o start-server.ps1 arrancou (se foi ele que o arrancou).
#>
$ErrorActionPreference = "SilentlyContinue"
$root = Split-Path -Parent $PSScriptRoot
$pidFile = Join-Path $root ".next\server.pid"

if (Test-Path $pidFile) {
  $serverPid = [int](Get-Content $pidFile -TotalCount 1)
  $process = Get-Process -Id $serverPid
  # Só pára se o PID ainda for um node (evita matar outro programa que reutilizou o PID).
  if ($process -and $process.ProcessName -eq "node") {
    & taskkill.exe /PID $serverPid /T /F | Out-Null
  }
  Remove-Item $pidFile -Force
}
