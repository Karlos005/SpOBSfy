<#
  Arranca o servidor do widget em segundo plano (sem janela), se ainda não estiver a correr.
  É chamado pelo script do OBS (obs-autostart.lua), mas também podes correr à mão.
#>
param([int]$Port = 3000)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Test-ServerUp {
  try {
    $client = New-Object System.Net.Sockets.TcpClient
    $client.Connect("127.0.0.1", $Port)
    $client.Close()
    return $true
  } catch {
    return $false
  }
}

function Test-BuildStale {
  $buildId = Join-Path $root ".next\BUILD_ID"
  if (-not (Test-Path $buildId)) { return $true }
  $builtAt = (Get-Item $buildId).LastWriteTime
  $sources = @(Get-ChildItem -Path (Join-Path $root "src") -Recurse -File) +
    @(Get-Item (Join-Path $root "package.json"), (Join-Path $root "next.config.ts"))
  return [bool]($sources | Where-Object { $_.LastWriteTime -gt $builtAt } | Select-Object -First 1)
}

# Já está a correr (por exemplo, o npm run dev): não faz nada e não o vai parar depois.
if (Test-ServerUp) { exit 0 }

$logDir = Join-Path $root ".next"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$buildLog = Join-Path $logDir "build.log"

if (Test-BuildStale) {
  & npm.cmd run build *> $buildLog
  if ($LASTEXITCODE -ne 0) { exit 1 }
}

$nextCli = Join-Path $root "node_modules\next\dist\bin\next"
$server = Start-Process -FilePath "node.exe" `
  -ArgumentList @("`"$nextCli`"", "start", "-H", "127.0.0.1", "-p", "$Port") `
  -WorkingDirectory $root -WindowStyle Hidden -PassThru `
  -RedirectStandardOutput (Join-Path $logDir "server.log") `
  -RedirectStandardError (Join-Path $logDir "server.err.log")

# Guarda o PID para o stop-server.ps1 saber o que parar.
Set-Content -Path (Join-Path $logDir "server.pid") -Value $server.Id
