[CmdletBinding()]
param(
    [string]$WorktreePath,
    [switch]$TutorPreview,
    # Serve the older reviewed revision below instead of this working copy (Phase 6: the working copy is the default).
    [switch]$Pinned
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent

function Start-CheckedBundle([string]$frontend) {
    $env:VITE_API_MODE = 'api'
    $env:VITE_API_BASE_URL = 'http://localhost:8080'
    Push-Location $frontend
    try {
        & npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw 'Frontend dependency installation failed.' }
        # Dev servers expose source files; only serve the checked API-mode production bundle.
        & npm.cmd run check:bundle
        if ($LASTEXITCODE -ne 0) { throw 'API bundle answer-leak check failed.' }
        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' }
        Write-Host 'Starting the checked API-mode bundle at http://localhost:5173'
        & npm.cmd run preview -- --host localhost --port 5173 --strictPort
        if ($LASTEXITCODE -ne 0) { throw 'Vite preview failed to start.' }
    } finally {
        Pop-Location
    }
}

$health = Invoke-RestMethod -Uri 'http://localhost:8080/api/v1/health' -TimeoutSec 45
if ($health.status -ne 'UP') { throw 'Start both backend services first.' }
if (Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue) {
    throw 'Port 5173 is already in use. Stop the existing frontend first.'
}

if (-not $Pinned) {
    # Default: this working copy, so the frontend matches the backend and grading service started from the same folder.
    Start-CheckedBundle (Join-Path $root 'FRONTEND')
    return
}

if ([string]::IsNullOrWhiteSpace($WorktreePath)) {
    $repoRoot = Split-Path -Path $PSScriptRoot -Parent
    $folder = 'CForge-frontend-research-aligned'
    $WorktreePath = Join-Path (Split-Path -Path $repoRoot -Parent) $folder
}
$WorktreePath = [IO.Path]::GetFullPath($WorktreePath)
$pinned = '72ade573bd2b11e07ff47d4ab86f582c761eed2f'
Write-Warning 'Pinned OLDER frontend revision (before formal assessment and the Phase 4-6 changes): it does not match the current backend. Omit -Pinned to serve this working copy.'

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
Start-CheckedBundle (Join-Path $WorktreePath 'FRONTEND')
