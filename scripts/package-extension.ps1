# Build Chrome and Firefox extension ZIPs for distribution.
# Prerequisite: extension/shared/config-bg.js filled with your Supabase project (see docs/SETUP.md).

$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$src = Join-Path $root "extension"
$dist = Join-Path $root "dist"
$config = Join-Path $src "shared\config-bg.js"

if (-not (Test-Path $config)) {
    Write-Error "Missing config-bg.js - copy shared/config-bg.example.js and fill in Supabase URL + anon key."
}

$configText = Get-Content $config -Raw
if ($configText -match 'SUPABASE_URL:\s*"https://YOUR_PROJECT' -or $configText -match 'SUPABASE_ANON_KEY:\s*"YOUR_ANON') {
    Write-Error "config-bg.js still contains placeholders. Edit it before packaging."
}

Write-Host "Generating icons..."
python (Join-Path $root "scripts\generate_icons.py")
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$exclude = @(
    "shared\config-bg.example.js",
    "shared\config.example.js",
    "shared\config.js",
    "manifest.chrome.json",
    "manifest.firefox.json"
)

# Compress-Archive uses backslashes on Windows; Firefox AMO requires forward slashes in ZIP paths.
function Write-ZipWithForwardSlashes {
    param(
        [string]$SourceDir,
        [string]$ZipPath
    )

    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem

    if (Test-Path $ZipPath) { Remove-Item $ZipPath -Force }

    $root = (Resolve-Path $SourceDir).Path.TrimEnd('\')
    $zip = [System.IO.Compression.ZipFile]::Open($ZipPath, [System.IO.Compression.ZipArchiveMode]::Create)
    try {
        Get-ChildItem $SourceDir -Recurse -File | ForEach-Object {
            $entryName = $_.FullName.Substring($root.Length + 1).Replace('\', '/')
            [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $entryName)
        }
    } finally {
        $zip.Dispose()
    }
}

function Build-Package {
    param(
        [string]$Name,
        [string]$ManifestSource
    )

    $out = Join-Path $dist $Name
    if (Test-Path $out) { Remove-Item $out -Recurse -Force }
    New-Item -ItemType Directory -Path $out | Out-Null

    Get-ChildItem $src -Recurse | ForEach-Object {
        $rel = $_.FullName.Substring($src.Length + 1)
        $skip = $false
        foreach ($e in $exclude) {
            if ($rel -eq $e) { $skip = $true; break }
        }
        if ($skip) { return }

        $dest = Join-Path $out $rel
        if ($_.PSIsContainer) {
            New-Item -ItemType Directory -Path $dest -Force | Out-Null
        } else {
            $destDir = Split-Path $dest -Parent
            if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }
            Copy-Item $_.FullName $dest -Force
        }
    }

    Copy-Item (Join-Path $src $ManifestSource) (Join-Path $out "manifest.json") -Force

    $zip = Join-Path $dist "$Name.zip"
    Write-ZipWithForwardSlashes -SourceDir $out -ZipPath $zip
    Write-Host "Created $zip"
}

if (Test-Path $dist) { Remove-Item $dist -Recurse -Force }
New-Item -ItemType Directory -Path $dist | Out-Null

Build-Package -Name "flyff-blacklist-chrome" -ManifestSource "manifest.chrome.json"
Build-Package -Name "flyff-blacklist-firefox" -ManifestSource "manifest.firefox.json"

Write-Host ""
Write-Host "Done. ZIP files are in dist/"
Write-Host "  Chrome/Opera: flyff-blacklist-chrome.zip"
Write-Host "  Firefox:      flyff-blacklist-firefox.zip"
