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
$email = "smoke-$([Guid]::NewGuid().ToString('N'))@example.invalid"
$password = "Test-$([Guid]::NewGuid().ToString('N'))"
$session = Invoke-CForge 'POST' '/auth/register' @{ displayName = 'CForge smoke test'; email = $email; password = $password; demo = @{ scenario = 'A'; title = 'Backend smoke test' } }
Assert-CForge ($session.token -and $session.student.email -eq $email) 'Registration'
$headers = @{ Authorization = "Bearer $($session.token)" }

try {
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
