# Windows only: the Update button opens this in a new window, then sends its chat to the background.
# This waits for that chat to show up there, restarts it on the installed Claude Code, and opens it here.
# It restarts that one chat and no other.
param(
  [Parameter(Mandatory)][string]$SessionId,
  [Parameter(Mandatory)][string]$Cwd,
  [int]$WaitSeconds = 90,
  [switch]$NoAttach
)

$Cwd = $Cwd.Replace('/', '\')
$startedAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
$deadline = (Get-Date).AddSeconds($WaitSeconds)
$mine = $null
Write-Host 'Waiting for the chat to move to the background...'

while ($null -eq $mine -and (Get-Date) -lt $deadline) {
  Start-Sleep -Seconds 1
  $all = try { (claude agents --json | Out-String) | ConvertFrom-Json } catch { @() }
  $background = @($all | Where-Object { $_.kind -eq 'background' -and $_.id })
  $mine = $background | Where-Object { $_.sessionId -eq $SessionId } | Select-Object -First 1

  if ($null -eq $mine) {
    # The move may give the chat a new id: then it is the one that appeared in this folder just now.
    $new = @($background | Where-Object { $_.cwd -eq $Cwd -and $_.startedAt -gt $startedAt })
    if ($new.Count -eq 1) { $mine = $new[0] }
  }
}

if ($null -eq $mine) {
  Write-Host 'The chat did not move, so nothing was restarted. It is still in its own window, or under: claude --resume' -ForegroundColor Yellow
  exit 1
}

# Let the hand-over finish writing before the restart.
Start-Sleep -Seconds 3
claude respawn $mine.id

if ($LASTEXITCODE -ne 0) {
  Write-Host "The restart failed. Your chat is safe in the background. Open it with: claude attach $($mine.id)" -ForegroundColor Yellow
  exit 1
}

if (-not $NoAttach) { claude attach $mine.id }
