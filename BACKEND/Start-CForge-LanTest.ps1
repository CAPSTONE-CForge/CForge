[CmdletBinding()]
param(
    # This PC's IPv4 address on the private Wi-Fi (ipconfig > Wireless LAN adapter Wi-Fi > IPv4 Address), e.g. 192.168.1.23
    [Parameter(Mandatory = $true)][string]$LanIp
)
# MANUAL CROSS-DEVICE TEST ONLY (Phase 6, PHASE6_BUG_FIXES.md B6-20; steps in BACKEND/CROSS-DEVICE-LAN-TEST.md).
# Starts the grading service, the backend and the checked frontend bundle so that a phone on the SAME private Wi-Fi can
# open the emailed verification link. Safeguards:
#   - the database comes from BACKEND/cforge-backend/.env.test (the separate TEST database), never from .env, and the
#     launcher refuses to start unless that database carries the test marker (DatabaseIntegrityTest must pass) and is not
#     the database configured in .env;
#   - the address must be a private IPv4 address of this PC on a network whose Windows profile is Private;
#   - plain http links are allowed only for that private address (CFORGE_ALLOW_PRIVATE_HTTP_LINKS); the grading service
#     stays on loopback; the Gemini tutor is off; nothing is exposed to the internet and no setting is saved.
# Stop everything afterwards: Ctrl+C here, and close the two service windows.

$ErrorActionPreference = 'Stop'
$backend = Join-Path $PSScriptRoot 'cforge-backend'
$grading = Join-Path $PSScriptRoot 'grading-service'
$frontend = Join-Path (Split-Path $PSScriptRoot -Parent) 'FRONTEND'

foreach ($command in @('java', 'mvn', 'node', 'npm.cmd')) {
    if (-not (Get-Command $command -ErrorAction SilentlyContinue)) { throw "Required command not found: $command." }
}

# 1. The address: a private IPv4 address of this PC, on a network Windows treats as Private.
if ($LanIp -notmatch '^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$' -or
    ($Matches[1..4] | Where-Object { [int]$_ -gt 255 })) { throw "$LanIp is not an IPv4 address." }
$o = $Matches[1..4] | ForEach-Object { [int]$_ }
if (-not ($o[0] -eq 10 -or ($o[0] -eq 172 -and $o[1] -ge 16 -and $o[1] -le 31) -or ($o[0] -eq 192 -and $o[1] -eq 168))) {
    throw "$LanIp is not a private address (10.x, 172.16-31.x, 192.168.x). Use the Wi-Fi IPv4 address shown by ipconfig."
}
$address = Get-NetIPAddress -AddressFamily IPv4 -IPAddress $LanIp -ErrorAction SilentlyContinue
if (-not $address) { throw "$LanIp is not an address of this PC. Run ipconfig and use the Wi-Fi IPv4 address." }
$networkProfile = Get-NetConnectionProfile -InterfaceIndex $address.InterfaceIndex -ErrorAction SilentlyContinue
if (-not $networkProfile -or $networkProfile.NetworkCategory -ne 'Private') {
    throw 'The Wi-Fi network is not set to Private. Use a home/personal Wi-Fi and set Settings > Network & internet > Wi-Fi > (network) > Network profile type > Private. Do not run this on public or school Wi-Fi.'
}
foreach ($port in @(8080, 8081, 5173)) {
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
        throw "Port $port is already in use. Stop the running CForge services first."
    }
}

# 2. Settings from .env.test (parsed, never executed), same rules as Start-CForge-Env.ps1.
function Read-EnvFile([string]$Path, [string[]]$Keys) {
    $settings = @{}
    $lineNumber = 0
    foreach ($line in (Get-Content -LiteralPath $Path -Encoding UTF8)) {
        $lineNumber++
        $trimmed = $line.Trim()
        if (-not $trimmed -or $trimmed.StartsWith('#')) { continue }
        if ($trimmed -notmatch '^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') { throw "Invalid syntax in $(Split-Path $Path -Leaf) line $lineNumber." }
        $key = $Matches[1]
        $value = $Matches[2].Trim()
        if ($key -notin $Keys) { continue }
        if ($settings.ContainsKey($key)) { throw "Duplicate key $key in $(Split-Path $Path -Leaf)." }
        if ($value.Length -ge 2 -and (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'")))) {
            $value = $value.Substring(1, $value.Length - 2)
        }
        $settings[$key] = $value
    }
    return $settings
}
function Get-DbTarget([string]$Url) {
    if ($Url -notmatch '^jdbc:postgresql://([^/:?]+)(?::(\d+))?/([^?]+)') { throw 'A database URL is not a jdbc:postgresql:// URL.' }
    $port = if ($Matches[2]) { $Matches[2] } else { '5432' }
    return ('{0}:{1}/{2}' -f $Matches[1].ToLowerInvariant(), $port, $Matches[3])
}

$testFile = Join-Path $backend '.env.test'
if (-not (Test-Path -LiteralPath $testFile -PathType Leaf)) {
    throw 'Missing BACKEND/cforge-backend/.env.test. Create it from .env.test.example for the separate TEST database (FRONTEND/docs/research/TEST_DATABASE.md section 6).'
}
$keys = @('SUPABASE_DB_URL', 'SUPABASE_DB_USERNAME', 'SUPABASE_DB_PASSWORD', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USERNAME',
    'SMTP_PASSWORD', 'SMTP_FROM', 'SMTP_CONNECT_TIMEOUT_MS', 'SMTP_READ_TIMEOUT_MS', 'SMTP_WRITE_TIMEOUT_MS', 'CFORGE_TEST_DB_URL')
$settings = Read-EnvFile $testFile $keys
foreach ($key in @('SUPABASE_DB_URL', 'SUPABASE_DB_USERNAME', 'SUPABASE_DB_PASSWORD', 'SMTP_HOST', 'SMTP_USERNAME', 'SMTP_PASSWORD', 'CFORGE_TEST_DB_URL')) {
    if ([string]::IsNullOrWhiteSpace($settings[$key])) { throw "Missing required .env.test value: $key" }
}
if ($settings.SUPABASE_DB_URL -match '(?i)(user|password)=') { throw 'Keep the username and password out of SUPABASE_DB_URL in .env.test.' }

# 3. Never the database configured in .env, and the marker check must cover the database the backend will use.
$target = Get-DbTarget $settings.SUPABASE_DB_URL
if ((Get-DbTarget $settings.CFORGE_TEST_DB_URL) -ne $target) {
    throw 'CFORGE_TEST_DB_URL and SUPABASE_DB_URL in .env.test must name the same database.'
}
# A Supabase pooler host is shared by every project in a region; the user name (postgres.<project-ref>) names the project.
$testUser = [regex]::Match($settings.CFORGE_TEST_DB_URL, '[?&]user=([^&]+)').Groups[1].Value
if ([Uri]::UnescapeDataString($testUser).ToLowerInvariant() -ne $settings.SUPABASE_DB_USERNAME.ToLowerInvariant()) {
    throw 'CFORGE_TEST_DB_URL must carry user=<the same SUPABASE_DB_USERNAME> so the marker check covers the database the backend uses.'
}
$mainFile = Join-Path $backend '.env'
if (Test-Path -LiteralPath $mainFile -PathType Leaf) {
    $main = Read-EnvFile $mainFile @('SUPABASE_DB_URL', 'SUPABASE_DB_USERNAME')
    if ($main.SUPABASE_DB_URL -and (Get-DbTarget $main.SUPABASE_DB_URL) -eq $target -and
        "$($main.SUPABASE_DB_USERNAME)".ToLowerInvariant() -eq $settings.SUPABASE_DB_USERNAME.ToLowerInvariant()) {
        throw '.env.test points at the same database as .env. The cross-device test must use the separate TEST database.'
    }
    $main.Clear()
}

$keepEnv = @('CFORGE_TEST_DB_URL', 'CFORGE_GRADING_SECRET', 'CFORGE_JWT_SECRET', 'SUPABASE_DB_URL', 'SUPABASE_DB_USERNAME',
    'SUPABASE_DB_PASSWORD', 'CFORGE_GRADING_URL', 'CFORGE_CORS_ORIGIN', 'CFORGE_FRONTEND_URL', 'CFORGE_ALLOW_PRIVATE_HTTP_LINKS',
    'SERVER_ADDRESS', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USERNAME', 'SMTP_PASSWORD', 'SMTP_FROM', 'SMTP_AUTH', 'SMTP_STARTTLS',
    'SMTP_SSL', 'SMTP_CONNECT_TIMEOUT_MS', 'SMTP_READ_TIMEOUT_MS', 'SMTP_WRITE_TIMEOUT_MS', 'CFORGE_ADMIN_EMAILS', 'CFORGE_AI_ENABLED', 'GEMINI_API_KEY',
    'VITE_API_MODE', 'VITE_API_BASE_URL')
$previous = @{}
foreach ($key in $keepEnv) { $previous[$key] = [Environment]::GetEnvironmentVariable($key, 'Process') }

function New-CForgeSecret {
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes); return ([BitConverter]::ToString($bytes)).Replace('-', '').ToLowerInvariant() } finally { $rng.Dispose() }
}

try {
    foreach ($key in $keepEnv) { [Environment]::SetEnvironmentVariable($key, $null, 'Process') }

    # 4. Test-marker gate: the read-only integrity checks refuse a database without app.test_environment.
    Write-Host 'Checking that .env.test names a CForge TEST database (DatabaseIntegrityTest, read-only)...'
    $env:CFORGE_TEST_DB_URL = $settings.CFORGE_TEST_DB_URL
    Push-Location $backend
    try {
        & mvn -q test '-Dtest=DatabaseIntegrityTest' '-Dsurefire.failIfNoSpecifiedTests=false'
        $ok = $LASTEXITCODE -eq 0
        $report = Join-Path $backend 'target/surefire-reports/com.cforge.backend.data.DatabaseIntegrityTest.txt'
        $summary = if (Test-Path -LiteralPath $report) { Get-Content -LiteralPath $report -Raw } else { '' }
    } finally { Pop-Location; $env:CFORGE_TEST_DB_URL = $null }
    if (-not $ok -or $summary -notmatch 'Tests run: [1-9]\d*, Failures: 0, Errors: 0, Skipped: 0') {
        throw 'The .env.test database is not a marked CForge test database, or its integrity checks failed. Nothing was started.'
    }

    # 5. Grading service: loopback only, receives nothing but its shared secret.
    $gradingSecret = New-CForgeSecret
    $env:CFORGE_GRADING_SECRET = $gradingSecret
    Push-Location $grading
    try { & npm.cmd ci; if ($LASTEXITCODE -ne 0) { throw 'Grading service dependency installation failed.' } } finally { Pop-Location }
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/k', 'title CForge LAN test - grading && node_modules\.bin\tsx.cmd src/server-main.ts' -WorkingDirectory $grading

    # 6. Backend: listens on the Wi-Fi address only; links and CORS use http://<LanIp>:5173.
    $smtpPort = if ($settings.SMTP_PORT) { $settings.SMTP_PORT } else { '465' }
    if ($smtpPort -notin @('465', '587')) { throw 'SMTP_PORT in .env.test must be 465 or 587.' }
    foreach ($key in $settings.Keys) { if ($key -ne 'CFORGE_TEST_DB_URL') { [Environment]::SetEnvironmentVariable($key, [string]$settings[$key], 'Process') } }
    $env:SMTP_PORT = $smtpPort
    $env:SMTP_PASSWORD = $settings.SMTP_PASSWORD.Replace(' ', '')
    if (-not $settings.SMTP_FROM) { $env:SMTP_FROM = $settings.SMTP_USERNAME }
    $env:SMTP_AUTH = 'true'
    $env:SMTP_STARTTLS = ($smtpPort -eq '587').ToString().ToLowerInvariant()
    $env:SMTP_SSL = ($smtpPort -eq '465').ToString().ToLowerInvariant()
    $env:CFORGE_JWT_SECRET = New-CForgeSecret
    $env:CFORGE_GRADING_URL = 'http://127.0.0.1:8081'
    $env:CFORGE_FRONTEND_URL = "http://${LanIp}:5173"
    $env:CFORGE_CORS_ORIGIN = "http://${LanIp}:5173"
    $env:CFORGE_ALLOW_PRIVATE_HTTP_LINKS = 'true'
    $env:SERVER_ADDRESS = $LanIp
    $env:CFORGE_AI_ENABLED = 'false'
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/k', 'title CForge LAN test - backend && mvn spring-boot:run' -WorkingDirectory $backend
    foreach ($key in $keepEnv) { [Environment]::SetEnvironmentVariable($key, $null, 'Process') }

    Write-Host "Waiting for the backend at http://${LanIp}:8080 ..."
    $up = $false
    for ($i = 0; $i -lt 60 -and -not $up; $i++) {
        Start-Sleep -Seconds 3
        try { $up = (Invoke-RestMethod -Uri "http://${LanIp}:8080/api/v1/health" -TimeoutSec 5).status -eq 'UP' } catch { }
    }
    if (-not $up) { throw 'The backend did not report UP within 3 minutes. Read the backend window, then close both windows.' }

    # 7. Frontend: the checked API-mode bundle, built for this address and served on it.
    $env:VITE_API_MODE = 'api'
    $env:VITE_API_BASE_URL = "http://${LanIp}:8080"
    Push-Location $frontend
    try {
        & npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw 'Frontend dependency installation failed.' }
        & npm.cmd run check:bundle
        if ($LASTEXITCODE -ne 0) { throw 'API bundle answer-leak check failed.' }
        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' }
        Write-Host ''
        Write-Host "CForge LAN test: open http://${LanIp}:5173 on THIS PC to register (not http://localhost:5173)."
        Write-Host 'Open the emailed link on the phone (same Wi-Fi). Ctrl+C stops the frontend; then close the two service windows.'
        Write-Host 'Results stay PENDING MANUAL VALIDATION until the project owner records them.'
        & npm.cmd run preview -- --host $LanIp --port 5173 --strictPort
    } finally { Pop-Location }
} finally {
    foreach ($key in $keepEnv) { [Environment]::SetEnvironmentVariable($key, $previous[$key], 'Process') }
    $settings.Clear()
}
