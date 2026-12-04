[CmdletBinding()]
param([string]$BaseUrl = 'http://localhost:8080/api/v1')

$ErrorActionPreference = 'Stop'
$BaseUrl = $BaseUrl.TrimEnd('/')
function Send-CForge([string]$Method, [string]$Path, $Body = $null, [hashtable]$Headers = @{}) {
    $argsMap = @{ Method = $Method; Uri = "$BaseUrl$Path"; Headers = $Headers; TimeoutSec = 120 }
    if ($null -ne $Body) {
        $argsMap.ContentType = 'application/json'
        $argsMap.Body = $Body | ConvertTo-Json -Compress
    }
    Invoke-RestMethod @argsMap
}

$email = (Read-Host 'Enter a NEW test email address you control').Trim().ToLowerInvariant()
$password = 'Test-' + [Guid]::NewGuid().ToString('N')
$registration = Send-CForge 'POST' '/auth/register' @{ email = $email; displayName = 'Link integration test'; password = $password }
if ($registration.status -ne 'pending_verification' -or $registration.session.student.emailVerified -ne $false) {
    throw 'Expected an unverified student after registration.'
}
$pendingHeaders = @{ Authorization = "Bearer $($registration.session.token)" }
$loginHeaders = $null
try {
    $before = Send-CForge 'GET' '/auth/verification-status' -Headers $pendingHeaders
    if ($before.verified) { throw 'Expected verification to be false.' }
    Write-Host 'PASS: pending registration'
    # Treat the emailed URL as a credential. Enter locally, without displaying it.
    $secret = Read-Host 'Copy the full verification link from the email (do NOT open it first)' -AsSecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
    try {
        $link = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
        if ($link -notmatch '(?:[?&])token=([A-Za-z0-9_-]{43})(?:&|$)') { throw 'Invalid link format.' }
        $token = $Matches[1]
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
        $secret.Dispose()
        $link = $null
    }
    # No Authorization header: equivalent to a browser with no existing login.
    # Phase 6 (B6-12): the link only verifies. It must NOT sign in the browser or device that opens it; only the
    # original registration session continues automatically.
    $result = Send-CForge 'POST' '/auth/verify-email' @{ token = $token }
    if ($result.status -ne 'verified' -or $null -ne $result.session) {
        throw 'Expected {status: verified} without a session.'
    }
    Write-Host 'PASS: the link verifies without signing in the device that opened it'
    $after = Send-CForge 'GET' '/auth/verification-status' -Headers $pendingHeaders
    if (-not $after.verified) { throw 'Original session did not observe verification.' }
    $student = Send-CForge 'GET' '/auth/me' -Headers $pendingHeaders
    if ($student.id -ne $registration.session.student.id -or -not $student.emailVerified) {
        throw 'Original registration session is not verified.'
    }
    Write-Host 'PASS: the original registration session continues as verified'
    try {
        Send-CForge 'POST' '/auth/verify-email' @{ token = $token } | Out-Null
        throw 'Used link was incorrectly accepted.'
    } catch {
        if ($null -eq $_.Exception.Response -or [int]$_.Exception.Response.StatusCode -ne 409) { throw }
    }
    Write-Host 'PASS: link reuse rejected (409)'
} finally {
    $token = $null
    if ($loginHeaders) { Send-CForge 'POST' '/auth/logout' -Headers $loginHeaders | Out-Null }
    Send-CForge 'POST' '/auth/logout' -Headers $pendingHeaders | Out-Null
}
Write-Host 'Verification link test completed. Test account remains in Supabase.'
