# Use Chrome/Opera manifest (service worker) — run before loading in chrome://extensions
Copy-Item -Path "$PSScriptRoot\..\extension\manifest.chrome.json" -Destination "$PSScriptRoot\..\extension\manifest.json" -Force
Write-Host "manifest.json = Chrome/Opera (service_worker). Reload the extension in chrome://extensions"
