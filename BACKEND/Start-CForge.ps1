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

function New-CForgeSecret {
    $bytes = New-Object byte[] 48
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $rng.GetBytes($bytes)
        return [Convert]::ToBase64String($bytes)
    } finally {
        $rng.Dispose()
    }
}

Write-Host 'Open CForge in Supabase > Connect > Session pooler (port 5432).'
$poolerHost = (Read-Host 'Session pooler host (hostname only)').Trim()
if ($poolerHost -notmatch '^[A-Za-z0-9.-]+\.pooler\.supabase\.com$') {
    throw 'Enter the exact Session pooler hostname shown in Supabase, without the URL scheme or port.'
}
$username = (Read-Host 'Session pooler database username').Trim()
if ($username -notmatch '^postgres\.xyunzrwmvwtnyqcrxdid$') {
    throw 'Enter the Session pooler username for the CForge project.'
}
$password = Read-Host 'Supabase database password' -AsSecureString
if ($password.Length -eq 0) { throw 'Database password cannot be empty.' }

Write-Host 'Configure the outgoing email account (Gmail App Password; SSL on 465 or STARTTLS on 587).'
$smtpHost = (Read-Host 'SMTP host [smtp.gmail.com]').Trim()
if (-not $smtpHost) { $smtpHost = 'smtp.gmail.com' }
$smtpPort = (Read-Host 'SMTP port [465] (465 SSL, 587 STARTTLS)').Trim()
if (-not $smtpPort) { $smtpPort = '465' }
if ($smtpPort -notin @('465', '587')) { throw 'Choose SMTP port 465 or 587.' }
$smtpUser = (Read-Host 'SMTP sender email address').Trim()
if (-not $smtpUser) { throw 'SMTP sender email is required.' }
$smtpPassword = Read-Host 'SMTP app password' -AsSecureString
if ($smtpPassword.Length -eq 0) { throw 'SMTP app password is required.' }

$aiEnabled = (Read-Host 'Enable Gemini AI tutor? [y/N]').Trim() -match '^(y|yes)'CFORGE_GRADING_SECRET', 'CFORGE_JWT_SECRET', 'SUPABASE_DB_URL',
    'SUPABASE_DB_USERNAME', 'SUPABASE_DB_PASSWORD', 'CFORGE_GRADING_URL', 'CFORGE_CORS_ORIGIN', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USERNAME', 'SMTP_PASSWORD', 'SMTP_FROM', 'SMTP_AUTH', 'SMTP_STARTTLS', 'SMTP_SSL', 'CFORGE_FRONTEND_URL', 'CFORGE_AI_ENABLED', 'GEMINI_API_KEY', 'GEMINI_MODEL')
$previous = @{}
foreach ($key in $keys) { $previous[$key] = [Environment]::GetEnvironmentVariable($key, 'Process') }

try {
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

    # The grading process needs only its own shared secret, not database credentials.
    foreach ($key in $keys) { [Environment]::SetEnvironmentVariable($key, $null, 'Process') }
    $env:CFORGE_GRADING_SECRET = New-CForgeSecret
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/k', 'node_modules\.bin\tsx.cmd src/server-main.ts' -WorkingDirectory $grading

    $env:CFORGE_JWT_SECRET = New-CForgeSecret
    $env:SUPABASE_DB_URL = "jdbc:postgresql://${poolerHost}:5432/postgres?sslmode=require"
    $env:SUPABASE_DB_USERNAME = $username
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
    try {
        $env:SUPABASE_DB_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    }
    $env:CFORGE_GRADING_URL = 'http://127.0.0.1:8081'
    $env:CFORGE_CORS_ORIGIN = 'http://localhost:5173'
    $env:SMTP_HOST = $smtpHost
    $env:SMTP_PORT = $smtpPort
    $env:SMTP_USERNAME = $smtpUser
    $env:SMTP_FROM = $smtpUser
    $env:SMTP_AUTH = 'true'
    $env:SMTP_STARTTLS = ($smtpPort -eq '587').ToString().ToLowerInvariant()
    $env:SMTP_SSL = ($smtpPort -eq '465').ToString().ToLowerInvariant()
    $env:CFORGE_FRONTEND_URL = 'http://localhost:5173'
    $mailPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($smtpPassword)
    try {
        $env:SMTP_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($mailPointer).Replace(' ', '')
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($mailPointer)
    }
    $env:CFORGE_AI_ENABLED = $aiEnabled.ToString().ToLowerInvariant()
    $env:GEMINI_MODEL = $aiModel
    if ($aiEnabled) {
        $aiPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($aiKey)
        try {
            $env:GEMINI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($aiPointer).Trim()
        } finally {
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($aiPointer)
        }
    }
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/k', 'mvn spring-boot:run' -WorkingDirectory $backend
    Write-Host 'Started two service windows. Wait for both startup messages before running Test-CForge.ps1.'
    Write-Host 'Secrets were passed through process environment variables only. Restarting generates new JWT secrets and invalidates old tokens.'
} finally {
    foreach ($key in $keys) {
        [Environment]::SetEnvironmentVariable($key, $previous[$key], 'Process')
    }
    $password.Dispose()
    $smtpPassword.Dispose()
    if ($aiKey) { $aiKey.Dispose() }
}

$aiKey = $null
$aiModel = 'gemini-3.1-flash-lite'
if ($aiEnabled) {
    $aiKey = Read-Host 'Gemini API key' -AsSecureString
    if ($aiKey.Length -eq 0) { throw 'Gemini API key is required when AI is enabled.' }
    $chosenModel = (Read-Host 'Gemini model [gemini-3.1-flash-lite]').Trim()
    if ($chosenModel) { $aiModel = $chosenModel }
    if ($aiModel -notmatch '^gemini-[a-z0-9.-]{1,80}'CFORGE_GRADING_SECRET', 'CFORGE_JWT_SECRET', 'SUPABASE_DB_URL',
    'SUPABASE_DB_USERNAME', 'SUPABASE_DB_PASSWORD', 'CFORGE_GRADING_URL', 'CFORGE_CORS_ORIGIN', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USERNAME', 'SMTP_PASSWORD', 'SMTP_FROM', 'SMTP_AUTH', 'SMTP_STARTTLS', 'SMTP_SSL', 'CFORGE_FRONTEND_URL')
$previous = @{}
foreach ($key in $keys) { $previous[$key] = [Environment]::GetEnvironmentVariable($key, 'Process') }

try {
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

    # The grading process needs only its own shared secret, not database credentials.
    foreach ($key in $keys) { [Environment]::SetEnvironmentVariable($key, $null, 'Process') }
    $env:CFORGE_GRADING_SECRET = New-CForgeSecret
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/k', 'node_modules\.bin\tsx.cmd src/server-main.ts' -WorkingDirectory $grading

    $env:CFORGE_JWT_SECRET = New-CForgeSecret
    $env:SUPABASE_DB_URL = "jdbc:postgresql://${poolerHost}:5432/postgres?sslmode=require"
    $env:SUPABASE_DB_USERNAME = $username
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
    try {
        $env:SUPABASE_DB_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    }
    $env:CFORGE_GRADING_URL = 'http://127.0.0.1:8081'
    $env:CFORGE_CORS_ORIGIN = 'http://localhost:5173'
    $env:SMTP_HOST = $smtpHost
    $env:SMTP_PORT = $smtpPort
    $env:SMTP_USERNAME = $smtpUser
    $env:SMTP_FROM = $smtpUser
    $env:SMTP_AUTH = 'true'
    $env:SMTP_STARTTLS = ($smtpPort -eq '587').ToString().ToLowerInvariant()
    $env:SMTP_SSL = ($smtpPort -eq '465').ToString().ToLowerInvariant()
    $env:CFORGE_FRONTEND_URL = 'http://localhost:5173'
    $mailPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($smtpPassword)
    try {
        $env:SMTP_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($mailPointer).Replace(' ', '')
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($mailPointer)
    }
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/k', 'mvn spring-boot:run' -WorkingDirectory $backend
    Write-Host 'Started two service windows. Wait for both startup messages before running Test-CForge.ps1.'
    Write-Host 'Secrets were passed through process environment variables only. Restarting generates new JWT secrets and invalidates old tokens.'
} finally {
    foreach ($key in $keys) {
        [Environment]::SetEnvironmentVariable($key, $previous[$key], 'Process')
    }
    $password.Dispose()
    $smtpPassword.Dispose()
}
) { throw 'Enter a valid Gemini model ID.' }
}

$keys = @('CFORGE_GRADING_SECRET', 'CFORGE_JWT_SECRET', 'SUPABASE_DB_URL',
    'SUPABASE_DB_USERNAME', 'SUPABASE_DB_PASSWORD', 'CFORGE_GRADING_URL', 'CFORGE_CORS_ORIGIN', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USERNAME', 'SMTP_PASSWORD', 'SMTP_FROM', 'SMTP_AUTH', 'SMTP_STARTTLS', 'SMTP_SSL', 'CFORGE_FRONTEND_URL')
$previous = @{}
foreach ($key in $keys) { $previous[$key] = [Environment]::GetEnvironmentVariable($key, 'Process') }

try {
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

    # The grading process needs only its own shared secret, not database credentials.
    foreach ($key in $keys) { [Environment]::SetEnvironmentVariable($key, $null, 'Process') }
    $env:CFORGE_GRADING_SECRET = New-CForgeSecret
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/k', 'node_modules\.bin\tsx.cmd src/server-main.ts' -WorkingDirectory $grading

    $env:CFORGE_JWT_SECRET = New-CForgeSecret
    $env:SUPABASE_DB_URL = "jdbc:postgresql://${poolerHost}:5432/postgres?sslmode=require"
    $env:SUPABASE_DB_USERNAME = $username
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
    try {
        $env:SUPABASE_DB_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    }
    $env:CFORGE_GRADING_URL = 'http://127.0.0.1:8081'
    $env:CFORGE_CORS_ORIGIN = 'http://localhost:5173'
    $env:SMTP_HOST = $smtpHost
    $env:SMTP_PORT = $smtpPort
    $env:SMTP_USERNAME = $smtpUser
    $env:SMTP_FROM = $smtpUser
    $env:SMTP_AUTH = 'true'
    $env:SMTP_STARTTLS = ($smtpPort -eq '587').ToString().ToLowerInvariant()
    $env:SMTP_SSL = ($smtpPort -eq '465').ToString().ToLowerInvariant()
    $env:CFORGE_FRONTEND_URL = 'http://localhost:5173'
    $mailPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($smtpPassword)
    try {
        $env:SMTP_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($mailPointer).Replace(' ', '')
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($mailPointer)
    }
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/k', 'mvn spring-boot:run' -WorkingDirectory $backend
    Write-Host 'Started two service windows. Wait for both startup messages before running Test-CForge.ps1.'
    Write-Host 'Secrets were passed through process environment variables only. Restarting generates new JWT secrets and invalidates old tokens.'
} finally {
    foreach ($key in $keys) {
        [Environment]::SetEnvironmentVariable($key, $previous[$key], 'Process')
    }
    $password.Dispose()
    $smtpPassword.Dispose()
}
