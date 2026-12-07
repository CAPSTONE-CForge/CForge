[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$backend = Join-Path $PSScriptRoot 'cforge-backend'
$grading = Join-Path $PSScriptRoot 'grading-service'

foreach ($command in @('java', 'mvn', 'node', 'npm.cmd')) {
    if (-not (Get-Command $command -ErrorAction SilentlyContinue)) {
        throw "Required command not found: $command. Install Java 17, Maven and Node.js 22.12+ and reopen PowerShell."
    }
}

foreach ($port in @(8080, 8081)) {
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
        throw "Port $port is already in use. Stop the existing process before starting CForge."
    }
}

# Local developer launcher: read the existing backend .env file.
$envFile = Join-Path $backend '.env'
if (-not (Test-Path -LiteralPath $envFile -PathType Leaf)) {
    throw 'Missing BACKEND/cforge-backend/.env. Create it from .env.example.'
}

$keys = @('CFORGE_GRADING_SECRET', 'CFORGE_JWT_SECRET', 'SUPABASE_DB_URL',
    'SUPABASE_DB_USERNAME', 'SUPABASE_DB_PASSWORD', 'CFORGE_GRADING_URL',
    'CFORGE_CORS_ORIGIN', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USERNAME',
    'SMTP_PASSWORD', 'SMTP_FROM', 'SMTP_AUTH', 'SMTP_STARTTLS', 'SMTP_SSL',
    'SMTP_CONNECT_TIMEOUT_MS', 'SMTP_READ_TIMEOUT_MS', 'SMTP_WRITE_TIMEOUT_MS',
    'CFORGE_FRONTEND_URL', 'CFORGE_AI_ENABLED', 'GEMINI_API_KEY', 'GEMINI_MODEL',
    'CFORGE_TTS_ENABLED', 'CFORGE_TTS_API_KEY', 'CFORGE_TTS_MODEL', 'CFORGE_SERVER_VISUALIZATION_ENABLED')

# Parse simple KEY=VALUE lines without executing the contents of .env.
$settings = @{}
$lineNumber = 0
foreach ($line in (Get-Content -LiteralPath $envFile -Encoding UTF8)) {
    $lineNumber++
    $trimmed = $line.Trim()
    if (-not $trimmed -or $trimmed.StartsWith('#')) { continue }
    if ($trimmed -notmatch '^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
        throw "Invalid .env syntax on line $lineNumber. Expected KEY=VALUE."
    }
    $key = $Matches[1]
    $value = $Matches[2].Trim()
    if ($key -notin $keys) { continue }
    if ($settings.ContainsKey($key)) { throw "Duplicate .env key: $key" }
    if ($value.Length -ge 2 -and (($value.StartsWith('"') -and $value.EndsWith('"')) -or
        ($value.StartsWith("'") -and $value.EndsWith("'")))) {
        $value = $value.Substring(1, $value.Length - 2)
    }
    $settings[$key] = $value
}

$defaults = @{
    CFORGE_GRADING_URL = 'http://127.0.0.1:8081'
    CFORGE_CORS_ORIGIN = 'http://localhost:5173'
    CFORGE_FRONTEND_URL = 'http://localhost:5173'
    SMTP_HOST = 'smtp.gmail.com'
    SMTP_PORT = '587'
    SMTP_AUTH = 'true'
    CFORGE_AI_ENABLED = 'false'
    GEMINI_MODEL = 'gemini-3.1-flash-lite'
}
foreach ($key in $defaults.Keys) {
    if (-not $settings.ContainsKey($key)) { $settings[$key] = $defaults[$key] }
}
foreach ($key in @('SUPABASE_DB_URL', 'SUPABASE_DB_USERNAME', 'SUPABASE_DB_PASSWORD',
    'SMTP_HOST', 'SMTP_PORT', 'SMTP_USERNAME', 'SMTP_PASSWORD')) {
    if ([string]::IsNullOrWhiteSpace($settings[$key])) {
        throw "Missing required .env value: $key"
    }
}

# Automatically generate secure 64-character secrets.
function New-CForgeSecret {
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()

    try {
        $rng.GetBytes($bytes)
        return ([BitConverter]::ToString($bytes)).Replace('-', '').ToLowerInvariant()
    } finally {
        $rng.Dispose()
    }
}

foreach ($key in @('CFORGE_JWT_SECRET', 'CFORGE_GRADING_SECRET')) {
    if ([string]::IsNullOrWhiteSpace($settings[$key]) -or
        $settings[$key].Length -lt 32 -or
        $settings[$key] -match '^your_') {

        $settings[$key] = New-CForgeSecret
        Write-Host "Automatically generated $key"
    }
}

# Credentials are separate environment variables, not embedded in the JDBC URL.
if ($settings.SUPABASE_DB_URL -notmatch '^jdbc:postgresql://[A-Za-z0-9.-]+:5432/postgres\?sslmode=require$') {
    throw 'SUPABASE_DB_URL must be jdbc:postgresql://YOUR_POOLER_HOST:5432/postgres?sslmode=require (no embedded username/password).'
}
if ($settings.CFORGE_JWT_SECRET.Length -lt 32 -or $settings.CFORGE_GRADING_SECRET.Length -lt 32) {
    throw 'JWT and grading secrets must each contain at least 32 characters.'
}
if ($settings.CFORGE_JWT_SECRET -ceq $settings.CFORGE_GRADING_SECRET) {
    throw 'Use separate JWT and grading secrets.'
}
if ($settings.SMTP_PORT -notin @('465', '587')) { throw 'SMTP_PORT must be 465 or 587.' }
$settings.SMTP_STARTTLS = ($settings.SMTP_PORT -eq '587').ToString().ToLowerInvariant()
$settings.SMTP_SSL = ($settings.SMTP_PORT -eq '465').ToString().ToLowerInvariant()
$settings.SMTP_PASSWORD = $settings.SMTP_PASSWORD.Replace(' ', '')
if (-not $settings.SMTP_FROM) { $settings.SMTP_FROM = $settings.SMTP_USERNAME }
if ($settings.CFORGE_AI_ENABLED -notmatch '^(true|false)$') { throw 'CFORGE_AI_ENABLED must be true or false.' }
$settings.CFORGE_AI_ENABLED = $settings.CFORGE_AI_ENABLED.ToLowerInvariant()
if ($settings.CFORGE_AI_ENABLED -eq 'true' -and [string]::IsNullOrWhiteSpace($settings.GEMINI_API_KEY)) {
    throw 'GEMINI_API_KEY is required when CFORGE_AI_ENABLED=true.'
}
if ($settings.CFORGE_AI_ENABLED -eq 'false') { $settings.Remove('GEMINI_API_KEY') }

$previous = @{}
foreach ($key in $keys) { $previous[$key] = [Environment]::GetEnvironmentVariable($key, 'Process') }

try {
    # Keep the dependency installation and Maven test gates from the original launcher.
    Push-Location $grading
    try {
        & npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw 'Grading service dependency installation failed.' }
    } finally { Pop-Location }

    Push-Location $backend
    try {
        & mvn test
        if ($LASTEXITCODE -ne 0) { throw 'Maven tests failed; services were not started.' }
    } finally { Pop-Location }

    # Do not pass database, JWT, SMTP, or Gemini credentials to the grading child process.
    foreach ($key in $keys) { [Environment]::SetEnvironmentVariable($key, $null, 'Process') }
    $env:CFORGE_GRADING_SECRET = $settings.CFORGE_GRADING_SECRET
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/k', 'node_modules\.bin\tsx.cmd src/server-main.ts' -WorkingDirectory $grading

    # Spring Boot gets the configured values, including the same grading secret.
    foreach ($key in $settings.Keys) {
        [Environment]::SetEnvironmentVariable($key, [string]$settings[$key], 'Process')
    }
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/k', 'mvn spring-boot:run' -WorkingDirectory $backend
    Write-Host 'Started two service windows using BACKEND/cforge-backend/.env.'
    Write-Host 'Wait for both startup messages before running Test-CForge.ps1.'
} finally {
    foreach ($key in $keys) {
        [Environment]::SetEnvironmentVariable($key, $previous[$key], 'Process')
    }
    $settings.Clear()
}
