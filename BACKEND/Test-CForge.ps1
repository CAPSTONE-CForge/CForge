[CmdletBinding()]
param(
    [string]$BaseUrl = 'http://localhost:8080/api/v1'
)

$ErrorActionPreference = 'Stop'
$BaseUrl = $BaseUrl.TrimEnd('/')
function Invoke-CForge {
    param([string]$Method, [string]$Path, $Body = $null, [hashtable]$Headers = @{})
    $params = @{ Method = $Method; Uri = "$BaseUrl$Path"; Headers = $Headers; TimeoutSec = 45; ErrorAction = 'Stop' }
    if ($null -ne $Body) {
        $params.ContentType = 'application/json'
        $params.Body = $Body | ConvertTo-Json -Depth 20 -Compress
    }
    Invoke-RestMethod @params
}
function Assert-CForge {
    param([bool]$Condition, [string]$Message)
    if (-not $Condition) { throw "FAILED: $Message" }
    Write-Host "PASS: $Message"
}

# Explicitly use a synthetic test account. The account itself remains in Supabase.
$email = (Read-Host "Enter a NEW test email address you control (test account will be reset)").Trim().ToLowerInvariant()
$password = "Test-$([Guid]::NewGuid().ToString('N'))"
$registration = Invoke-CForge 'POST' '/auth/register' @{ displayName = 'CForge smoke test'; email = $email; password = $password; demo = @{ scenario = 'A'; title = 'Backend smoke test' } }
$session = $registration.session
Assert-CForge ($registration.status -eq 'pending_verification' -and $session.token -and $session.student.email -eq $email) 'Pending registration'
$headers = @{ Authorization = "Bearer $($session.token)" }

try {
    $status = Invoke-CForge 'GET' '/auth/verification-status' -Headers $headers
    Assert-CForge ($status.verified -eq $false) 'Account initially unverified'
    try {
        Invoke-CForge 'GET' '/content/catalog' -Headers $headers | Out-Null
        throw 'Unverified account accessed content.'
    } catch {
        if ($null -eq $_.Exception.Response -or [int]$_.Exception.Response.StatusCode -ne 403) { throw }
    }
    Write-Host 'PASS: unverified account blocked'
    Read-Host 'Open the email verification link in your browser, then press Enter' | Out-Null
    $status = Invoke-CForge 'GET' '/auth/verification-status' -Headers $headers
    Assert-CForge ($status.verified -eq $true) 'Email verified'
    $student = Invoke-CForge 'GET' '/auth/me' -Headers $headers
    Assert-CForge ($student.id -eq $session.student.id) 'Authenticated student profile'
    $catalog = Invoke-CForge 'GET' '/content/catalog' -Headers $headers
    Assert-CForge ($catalog.objectives.Count -eq 23 -and $catalog.activities.Count -gt 0) 'Content catalogue'
    $activityId = [string]$catalog.activities[0].id
    $activity = Invoke-CForge 'GET' "/content/activities/$activityId" -Headers $headers
    Assert-CForge ($activity.id -eq $activityId) 'Activity details'

    $settings = Invoke-CForge 'GET' '/me/settings' -Headers $headers
    $settings.theme = 'dark'
    $saved = Invoke-CForge 'PUT' '/me/settings' $settings $headers
    Assert-CForge ($saved.theme -eq 'dark') 'Settings update'
    $draft = Invoke-CForge 'PUT' "/progress/drafts/$activityId" @{ code = 'int main(void) { return 0; }' } $headers
    Assert-CForge ($draft.activityId -eq $activityId) 'Save draft'
    $drafts = @(Invoke-CForge 'GET' '/progress/drafts' -Headers $headers)
    Assert-CForge ($drafts.Count -eq 1 -and $drafts[0].activityId -eq $activityId) 'Retrieve draft'

    $events = @(Invoke-CForge 'POST' '/progress/events' @{ events = @(@{ type = 'lab_run'; payload = @{ module = 'functions'; experimentId = 'smoke-test' } }) } $headers)
    Assert-CForge ($events.Count -eq 1 -and $events[0].schemaVersion -eq 1) 'Append progress event'
    $diagnostic = $catalog.items | Where-Object { $_.purpose -eq 'diagnostic' } | Select-Object -First 1
    if ($diagnostic) {
        $item = Invoke-CForge 'POST' '/evaluations/items' @{ itemId = $diagnostic.id; response = @{ kind = 'skip' } } $headers
        Assert-CForge ($item.skipped -eq $true -and $item.event.type -eq 'diagnostic_response') 'Diagnostic grading integration'
    }
    $history = @(Invoke-CForge 'GET' '/progress/events' -Headers $headers)
    Assert-CForge ($history.Count -ge 1) 'Retrieve progress'
    Invoke-CForge 'DELETE' '/progress' -Headers $headers | Out-Null
    $history = @(Invoke-CForge 'GET' '/progress/events' -Headers $headers)
    Assert-CForge ($history.Count -eq 0) 'Reset test progress'
} finally {
    Invoke-CForge 'POST' '/auth/logout' -Headers $headers | Out-Null
}

$login = Invoke-CForge 'POST' '/auth/login' @{ email = $email; password = $password }
Assert-CForge ($login.student.id -eq $session.student.id -and $login.token) 'Login'
Invoke-CForge 'POST' '/auth/logout' -Headers @{ Authorization = "Bearer $($login.token)" } | Out-Null
Write-Host 'Smoke test completed. The synthetic account remains in the database; no existing student accounts were modified.'
