[CmdletBinding()]
param(
    [string]$WorktreePath = (Join-Path (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent) 'CForge-frontend')
)

$ErrorActionPreference = 'Stop'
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
