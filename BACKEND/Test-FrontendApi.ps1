[CmdletBinding()]
param(
    [string]$WorktreePath
)

$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($WorktreePath)) {
    $repoRoot = Split-Path -Path $PSScriptRoot -Parent
    $WorktreePath = Join-Path (Split-Path -Path $repoRoot -Parent) 'CForge-frontend-auto-verification'
}
$frontend = Join-Path ([IO.Path]::GetFullPath($WorktreePath)) 'FRONTEND'
if (-not (Test-Path (Join-Path $frontend 'src/services/api/index.ts'))) {
    throw 'Run Start-Frontend.ps1 first to create the unchanged frontend worktree.'
}
Push-Location (Join-Path $PSScriptRoot 'grading-service')
try {
    & npx.cmd --no-install tsx src/test-frontend-api.ts $frontend
    if ($LASTEXITCODE -ne 0) { throw 'Frontend-client integration test failed.' }
} finally {
    Pop-Location
}
