[CmdletBinding()]
param([switch]$Configure)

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

# Windows DPAPI protects SecureString properties exported via Export-Clixml.
# Store outside the repository and OneDrive; only this Windows user on this PC
# can normally decrypt the saved secrets. This is a local developer launcher.
if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
    throw 'This launcher requires Windows for DPAPI-protected credentials.'
}
$configRoot = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'CForge'
$configFile = Join-Path $configRoot 'backend-config.clixml'

function Read-ConfigText([string]$Label, [string]$Default = '') {
    $prompt = if ($Default) { "$Label [$Default]" } else { $Label }
    $value = (Read-Host $prompt).Trim()
    if ($value) { return $value }
    return $Default
}

function Read-ConfigSecret([string]$Label, [System.Security.SecureString]$Existing) {
    $prompt = if ($Existing -and $Existing.Length -gt 0) { "$Label (Enter to keep saved value)" } else { $Label }
    $value = Read-Host $prompt -AsSecureString
    if ($value.Length -gt 0) { return $value }
    $value.Dispose()
    if ($Existing -and $Existing.Length -gt 0) { return $Existing }
    throw "$Label is required."
}

function Assert-CForgeConfig($Config) {
    if ($Config.Version -ne 1) { throw 'Unsupported configuration version.' }
    if ($Config.PoolerHost -notmatch '^[A-Za-z0-9.-]+\.pooler\.supabase\.com$') {
        throw 'Enter the exact Supabase Session pooler hostname, without scheme or port.'
    }
    if ($Config.Username -notmatch '^postgres\.[a-z0-9]{20}$') {
        throw 'Enter the Session pooler username from Connect (postgres.<project-ref>).'
    }
    if ($Config.Password -isnot [System.Security.SecureString] -or $Config.Password.Length -eq 0) {
        throw 'Database password is required.'
    }
    if ($Config.SmtpHost -notmatch '^[A-Za-z0-9.-]+$' -or $Config.SmtpPort -notin @('465', '587')) {
        throw 'Enter a valid SMTP hostname and port 465 or 587.'
    }
    if ($Config.SmtpUser -notmatch '^[^@\s]+@[^@\s]+\.[^@\s]+$' -or
        $Config.SmtpPassword -isnot [System.Security.SecureString] -or $Config.SmtpPassword.Length -eq 0) {
        throw 'A valid SMTP sender email and app password are required.'
    }
    if ($Config.AiEnabled -isnot [bool] -or $Config.AiModel -notmatch '^gemini-[a-z0-9.-]{1,80}$') {
        throw 'Invalid Gemini configuration.'
    }
    if ($Config.AdminEmail -and ($Config.AdminEmail -split ',' | Where-Object { $_.Trim() -notmatch '^[^@\s]+@[^@\s]+\.[^@\s]+$' })) {
        throw 'Enter valid admin email addresses, separated by commas.'
    }
    if ($Config.AiEnabled -and ($Config.AiKey -isnot [System.Security.SecureString] -or $Config.AiKey.Length -eq 0)) {
        throw 'Gemini API key is required when AI is enabled.'
    }
}

$config = $null
if (Test-Path -LiteralPath $configFile) {
    try {
        $config = Import-Clixml -LiteralPath $configFile
        Assert-CForgeConfig $config
    } catch {
        if (-not $Configure) {
            throw 'Saved configuration could not be loaded. Run Start-CForge.ps1 -Configure to enter credentials again.'
        }
        Write-Warning 'Saved configuration could not be loaded. Enter new credentials.'
        $config = $null
    }
}

if ($config -and [string]::IsNullOrWhiteSpace($config.AdminEmail)) {
    if (-not $Configure) { Write-Host 'Admin access needs configuration; continuing setup to add the admin email allowlist.' }
    $Configure = $true
}

if ($Configure -or $null -eq $config) {
    Write-Host 'CForge configuration. Press Enter to keep displayed defaults or existing saved secrets.'
    Write-Host 'Supabase > Connect > Session pooler (port 5432).'
    $old = $config
    $poolerHost = Read-ConfigText 'Session pooler host (hostname only)' $old.PoolerHost
    $username = Read-ConfigText 'Session pooler database username (postgres.<project-ref>)' $old.Username
    $oldDbPassword = $old.Password
    if ($old -and ($poolerHost -ne $old.PoolerHost -or $username -ne $old.Username)) {
        Write-Host 'Database host or username changed. Enter the password for the new database.'
        $oldDbPassword = $null
    }
    $password = Read-ConfigSecret 'Supabase database password' $oldDbPassword
    $smtpHostDefault = if ($old.SmtpHost) { $old.SmtpHost } else { 'smtp.gmail.com' }
    $smtpPortDefault = if ($old.SmtpPort) { $old.SmtpPort } else { '465' }
    $smtpHost = Read-ConfigText 'SMTP host' $smtpHostDefault
    $smtpPort = Read-ConfigText 'SMTP port (465 SSL, 587 STARTTLS)' $smtpPortDefault
    $smtpUser = Read-ConfigText 'SMTP sender email address' $old.SmtpUser
    $smtpPassword = Read-ConfigSecret 'SMTP app password' $old.SmtpPassword
    $adminEmail = Read-ConfigText 'Admin email allowlist (comma-separated)' $old.AdminEmail
    if ([string]::IsNullOrWhiteSpace($adminEmail)) { throw 'At least one admin email address is required.' }
    $aiDefault = if ($old.AiEnabled) { 'y' } else { 'n' }
    $answer = Read-ConfigText 'Enable Gemini AI tutor? (y/n)' $aiDefault
    if ($answer -notmatch '^(y|yes|n|no)$') { throw 'Choose y or n for Gemini.' }
    $aiEnabled = $answer -match '^(y|yes)$'
    $aiKey = $null
    $aiModel = if ($old.AiModel) { $old.AiModel } else { 'gemini-3.1-flash-lite' }
    if ($aiEnabled) {
        $aiKey = Read-ConfigSecret 'Gemini API key' $old.AiKey
        $aiModel = Read-ConfigText 'Gemini model' $aiModel
    }
    $config = [pscustomobject]@{
        Version = 1
        PoolerHost = $poolerHost
        Username = $username
        Password = $password
        SmtpHost = $smtpHost
        SmtpPort = $smtpPort
        SmtpUser = $smtpUser
        SmtpPassword = $smtpPassword
        AdminEmail = $adminEmail
        AiEnabled = $aiEnabled
        AiKey = $aiKey
        AiModel = $aiModel
    }
    Assert-CForgeConfig $config
    New-Item -ItemType Directory -Path $configRoot -Force | Out-Null
    $tempFile = Join-Path $configRoot ("backend-config-" + [Guid]::NewGuid().ToString('N') + '.tmp')
    try {
        $config | Export-Clixml -LiteralPath $tempFile -Depth 3
        Move-Item -LiteralPath $tempFile -Destination $configFile -Force
    } finally {
        if (Test-Path -LiteralPath $tempFile) { Remove-Item -LiteralPath $tempFile -Force }
    }
    Write-Host "Saved local configuration: $configFile"
} else {
    Write-Host 'Using saved CForge configuration. Run with -Configure to change it.'
}

$poolerHost = $config.PoolerHost
$username = $config.Username
$password = $config.Password
$smtpHost = $config.SmtpHost
$smtpPort = $config.SmtpPort
$smtpUser = $config.SmtpUser
$smtpPassword = $config.SmtpPassword
$aiEnabled = $config.AiEnabled
$aiKey = $config.AiKey
$aiModel = $config.AiModel

$keys = @('CFORGE_GRADING_SECRET', 'CFORGE_JWT_SECRET', 'SUPABASE_DB_URL',
    'SUPABASE_DB_USERNAME', 'SUPABASE_DB_PASSWORD', 'CFORGE_GRADING_URL', 'CFORGE_CORS_ORIGIN', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USERNAME', 'SMTP_PASSWORD', 'SMTP_FROM', 'SMTP_AUTH', 'SMTP_STARTTLS', 'SMTP_SSL', 'CFORGE_FRONTEND_URL', 'CFORGE_ADMIN_EMAILS', 'CFORGE_AI_ENABLED', 'GEMINI_API_KEY', 'GEMINI_MODEL')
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
    $env:CFORGE_ADMIN_EMAILS = $config.AdminEmail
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
    Write-Host 'Secrets are saved locally using Windows DPAPI and passed to the backend through process environment variables. Restarting generates new JWT secrets and invalidates old tokens.'
} finally {
    foreach ($key in $keys) {
        [Environment]::SetEnvironmentVariable($key, $previous[$key], 'Process')
    }
    $password.Dispose()
    $smtpPassword.Dispose()
    if ($aiKey) { $aiKey.Dispose() }
}
