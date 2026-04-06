$ErrorActionPreference = 'Stop'

Write-Host 'Running AeroGrid production preflight checks...' -ForegroundColor Cyan

$requiredEnv = @(
  'API_KEY',
  'AUTH_JWT_SECRET',
  'POSTGRES_PASSWORD'
)

$envFileVars = @{}
if (Test-Path '.env') {
  Get-Content '.env' | ForEach-Object {
    $line = $_.Trim()
    if ($line.Length -eq 0 -or $line.StartsWith('#')) {
      return
    }

    $parts = $line -split '=', 2
    if ($parts.Count -eq 2) {
      $envFileVars[$parts[0].Trim()] = $parts[1].Trim()
    }
  }
}

$missing = @()
foreach ($name in $requiredEnv) {
  $value = [Environment]::GetEnvironmentVariable($name)
  if ([string]::IsNullOrWhiteSpace($value) -and $envFileVars.ContainsKey($name)) {
    $value = $envFileVars[$name]
  }

  if ([string]::IsNullOrWhiteSpace($value)) {
    $missing += $name
  }
}

if ($missing.Count -gt 0) {
  Write-Host "Missing required environment variables: $($missing -join ', ')" -ForegroundColor Red
  exit 1
}

Write-Host 'Checking container health...' -ForegroundColor Cyan
$services = @('backend', 'postgres', 'mosquitto', 'redis', 'nginx', 'prometheus')

foreach ($svc in $services) {
  $status = docker compose -f docker-compose.prod.yml ps --format json $svc | ConvertFrom-Json
  if (-not $status -or $status.State -ne 'running') {
    Write-Host "Service '$svc' is not running" -ForegroundColor Red
    exit 1
  }
}

Write-Host 'Probing readiness endpoint...' -ForegroundColor Cyan
$ready = Invoke-WebRequest -UseBasicParsing -Uri 'http://localhost/ready' -TimeoutSec 10
if ($ready.StatusCode -ne 200) {
  Write-Host "Readiness check failed with status $($ready.StatusCode)" -ForegroundColor Red
  exit 1
}

Write-Host 'Probing metrics endpoint...' -ForegroundColor Cyan
$metrics = Invoke-WebRequest -UseBasicParsing -Uri 'http://localhost/metrics' -TimeoutSec 10
if ($metrics.StatusCode -ne 200 -or -not $metrics.Content.Contains('aerogrid_http_requests_total')) {
  Write-Host 'Metrics check failed or expected metric not found' -ForegroundColor Red
  exit 1
}

Write-Host 'Production preflight checks passed.' -ForegroundColor Green
