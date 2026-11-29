[CmdletBinding()]
param(
    [string]$WorktreePath
)

$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($WorktreePath)) {
    $repoRoot = Split-Path -Path $PSScriptRoot -Parent
    $WorktreePath = Join-Path (Split-Path -Path $repoRoot -Parent) 'CForge-frontend'
}
$root = Split-Path $PSScriptRoot -Parent
$WorktreePath = [IO.Path]::GetFullPath($WorktreePath)
$pinned = 'd70acfa9eb7e17a29b992380a44c50ab9eb30d64'

$health = Invoke-RestMethod -Uri 'http://localhost:8080/api/v1/health' -TimeoutSec 45
if ($health.status -ne 'UP') { throw 'Start both backend services first.' }
if (Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue) {
    throw 'Port 5173 is already in use. Stop the existing frontend first.'
}

& git -C $root fetch origin CARCUEVA_BRANCH
if ($LASTEXITCODE -ne 0) { throw 'Could not fetch the teammate branch.' }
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
