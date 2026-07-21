<#
One-time migration: data/*.json -> Supabase `places` table.

Run this yourself, directly in your own PowerShell window (not through Claude) —
that keeps your service_role key off any browser and out of any chat/tool log:

  cd C:\Users\levko\myTrip
  .\migrate-to-supabase.ps1 -ProjectUrl "https://cmmmlfalznytjbyzyldu.supabase.co" -ServiceRoleKey "PASTE_YOUR_SERVICE_ROLE_KEY_HERE"

Add -DryRun to only print counts without writing anything.
#>
param(
  [Parameter(Mandatory = $true)][string]$ProjectUrl,
  [Parameter(Mandatory = $true)][string]$ServiceRoleKey,
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }
$root = $PSScriptRoot

function Build-Rows {
  $rows = [System.Collections.Generic.List[object]]::new()

  # trails.json ships already sorted (difficulty, walk_hours) — keep raw file
  # order as-is, same as the browser migration path, don't re-sort here.
  $trails = Get-Content (Join-Path $root 'data\trails.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  for ($i = 0; $i -lt $trails.Count; $i++) {
    $r = $trails[$i]
    $rows.Add([ordered]@{
      id = "trail-$i"; source = 'trail'; name = $r.name; description = $r.desc_he
      category = $r.category; website = ''; place_id = $r.place_id
      lat = $r.lat; lng = $r.lng; drive_min = $r.drive_min
      meta = [ordered]@{ difficulty = $r.difficulty; walk_hours = $r.walk_hours; rating = $r.rating; rating_count = $r.rating_count; extra_cost = $(if ($r.extra_cost) { $r.extra_cost } else { '' }) }
      seed_order = $i
    })
  }

  $attractions = Get-Content (Join-Path $root 'data\attractions.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  for ($i = 0; $i -lt $attractions.Count; $i++) {
    $r = $attractions[$i]
    $rows.Add([ordered]@{
      id = "attraction-$i"; source = 'attraction'; name = $r.name; description = $r.desc
      category = $r.category; website = $(if ($r.website) { $r.website } else { '' }); place_id = $r.place_id
      lat = $r.lat; lng = $r.lng; drive_min = $r.drive_min
      meta = [ordered]@{ type = $(if ($r.type) { $r.type } else { '' }); cost = $(if ($r.cost) { $r.cost } else { '' }) }
      seed_order = $i
    })
  }

  $viewpoints = Get-Content (Join-Path $root 'data\viewpoints.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  for ($i = 0; $i -lt $viewpoints.Count; $i++) {
    $r = $viewpoints[$i]
    $rows.Add([ordered]@{
      id = "viewpoint-$i"; source = 'viewpoint'; name = $r.name; description = $r.desc
      category = $r.category; website = $(if ($r.website) { $r.website } else { '' }); place_id = $r.place_id
      lat = $r.lat; lng = $r.lng; drive_min = $r.drive_min
      meta = [ordered]@{ walk_min = $r.walk_min; cost = $(if ($r.cost) { $r.cost } else { '' }) }
      seed_order = $i
    })
  }

  $shopping = Get-Content (Join-Path $root 'data\shopping.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  for ($i = 0; $i -lt $shopping.Count; $i++) {
    $r = $shopping[$i]
    $hours = if ($r.hours) { @($r.hours) } else { @() }
    $rows.Add([ordered]@{
      id = "shopping-$i"; source = 'shopping'; name = $r.name; description = $r.desc
      category = $r.category; website = $(if ($r.website) { $r.website } else { '' }); place_id = $r.place_id
      lat = $r.lat; lng = $r.lng; drive_min = $r.drive_min
      meta = [ordered]@{ type = $(if ($r.type) { $r.type } else { '' }); hours = $hours }
      seed_order = $i
    })
  }

  return $rows
}

$rows = Build-Rows
$counts = $rows | Group-Object { $_.source } | ForEach-Object { "$($_.Name)=$($_.Count)" }
Write-Output "Built $($rows.Count) rows: $($counts -join ', ')"

if ($DryRun) {
  Write-Output 'DryRun set — not writing anything. Sample row:'
  $rows[0] | ConvertTo-Json -Depth 5
  return
}

$headers = @{
  apikey        = $ServiceRoleKey
  Authorization = "Bearer $ServiceRoleKey"
  'Content-Type' = 'application/json'
  Prefer        = 'return=minimal'
}

$batchSize = 100
for ($i = 0; $i -lt $rows.Count; $i += $batchSize) {
  $batch = $rows[$i..([Math]::Min($i + $batchSize, $rows.Count) - 1)]
  $body = ConvertTo-Json -InputObject $batch -Depth 6
  try {
    Invoke-RestMethod -Uri "$ProjectUrl/rest/v1/places" -Method Post -Headers $headers -Body $body -ContentType 'application/json' | Out-Null
    Write-Output "Inserted $([Math]::Min($i + $batchSize, $rows.Count))/$($rows.Count)"
  } catch {
    Write-Output "FAILED at batch starting $i : $($_.Exception.Message)"
    if ($_.ErrorDetails) { Write-Output $_.ErrorDetails.Message }
    return
  }
}

Write-Output 'Done. Tell Claude it succeeded, or it can verify the row count itself with the anon key.'
