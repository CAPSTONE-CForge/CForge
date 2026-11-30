[CmdletBinding()]
param(
    [string]$WorktreePath,
    [switch]$TutorPreview
)

$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($WorktreePath)) {
    $repoRoot = Split-Path -Path $PSScriptRoot -Parent
    $folder = if ($TutorPreview) { 'CForge-frontend-tutor-preview' } else { 'CForge-frontend-auto-verification' }
    $WorktreePath = Join-Path (Split-Path -Path $repoRoot -Parent) $folder
}
$root = Split-Path $PSScriptRoot -Parent
$WorktreePath = [IO.Path]::GetFullPath($WorktreePath)
$pinned = if ($TutorPreview) { 'dc7cc15ab2d12c664364c5917f25b72ed660e1c1' } else { 'da19d29784ad0bf450232f82aae469aefb113c74' }
if ($TutorPreview) { Write-Warning 'Tutor UI preview: newer account and other features are not yet fully aligned with this backend.' }

$health = Invoke-RestMethod -Uri 'http://localhost:8080/api/v1/health' -TimeoutSec 45
if ($health.status -ne 'UP') { throw 'Start both backend services first.' }
if (Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue) {
    throw 'Port 5173 is already in use. Stop the existing frontend first.'
}

# Reuse the reviewed revision if it is already present locally.
& git -C $root rev-parse --verify --quiet "$pinned^{commit}" | Out-Null
if ($LASTEXITCODE -ne 0) {
    $fetched = $false
    for ($attempt = 1; $attempt -le 3; $attempt++) {
        Write-Host "Downloading reviewed frontend revision (attempt $attempt of 3)..."
        & git -C $root -c http.version=HTTP/1.1 fetch --no-tags --depth=1 origin $pinned
        if ($LASTEXITCODE -eq 0) {
            $fetched = $true
            break
        }
        if ($attempt -lt 3) { Start-Sleep -Seconds 3 }
    }
    if (-not $fetched) {
        throw 'GitHub transfer failed after three attempts. Check your internet connection and rerun the launcher; no branch was changed.'
    }
}
if (-not (Test-Path $WorktreePath)) {
    & git -C $root worktree add --detach $WorktreePath $pinned
    if ($LASTEXITCODE -ne 0) { throw 'Could not create a detached frontend worktree.' }
}
$head = & git -C $WorktreePath rev-parse HEAD
if ($LASTEXITCODE -ne 0 -or $head -ne $pinned) {
    throw 'Existing worktree is not the reviewed frontend revision. Use a new -WorktreePath; no files were overwritten.'
}
$dirty = & git -C $WorktreePath status --porcelain --untracked-files=no
if ($LASTEXITCODE -ne 0 -or $dirty) {
    throw 'The frontend worktree has local tracked changes. Use an untouched worktree.'
}
$frontend = Join-Path $WorktreePath 'FRONTEND'
$env:VITE_API_MODE = 'api'
$env:VITE_API_BASE_URL = 'http://localhost:8080'

Push-Location $frontend
try {
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Frontend dependency installation failed.' }
    Write-Host 'Starting the unchanged frontend in API mode at http://localhost:5173'
    & npm.cmd run dev -- --host localhost --port 5173 --strictPort
    if ($LASTEXITCODE -ne 0) { throw 'Vite failed to start.' }
} finally {
    Pop-Location
}
