# Use Firefox manifest (background.scripts) — run before loading in about:debugging
Copy-Item -Path "$PSScriptRoot\..\extension\manifest.firefox.json" -Destination "$PSScriptRoot\..\extension\manifest.json" -Force
Write-Host "manifest.json = Firefox (background.scripts). Reload the extension in about:debugging"
