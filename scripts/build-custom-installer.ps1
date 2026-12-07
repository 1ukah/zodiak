[CmdletBinding()]
param(
  [switch]$Publish,
  # Folder with zodiak-linux-x86_64.AppImage and its latest-linux.yml/beta-linux.yml,
  # built on Linux. They are uploaded with the Windows files, before the release is public.
  [string]$LinuxAssets
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$coreInstaller = Join-Path $projectRoot 'dist/zodiak-core-setup.exe'
$shellProject = Join-Path $projectRoot 'native/installer-shell/ZodiakInstaller.csproj'
$payloadDirectory = Join-Path $projectRoot 'native/installer-shell/Payload'
$assetsDirectory = Join-Path $projectRoot 'native/installer-shell/Assets'
$shellOutput = Join-Path $projectRoot 'native/installer-shell/publish/zodiak-setup.exe'
$publicInstaller = Join-Path $projectRoot 'dist/zodiak-setup.exe'
$displayVersion = (Get-Content (Join-Path $projectRoot 'VERSION') -Raw).Trim()
$isBeta = $displayVersion -match '^\d+\.\d+\.\d+-beta(?:\.\d+)*$'
if (-not $isBeta -and $displayVersion -notmatch '^\d+\.\d+\.\d+$') {
  throw 'Use a stable VERSION (1.2.0) or a beta VERSION (1.2.0-beta).'
}
$releaseBranch = if ($isBeta) { 'beta' } else { 'master' }
$manifestName = if ($isBeta) { 'beta.yml' } else { 'latest.yml' }
$updateManifest = Join-Path $projectRoot "dist/$manifestName"
$assemblyVersion = $displayVersion.Split('-')[0]
$linuxFiles = @()
if ($LinuxAssets) {
  $linuxManifestName = if ($isBeta) { 'beta-linux.yml' } else { 'latest-linux.yml' }
  $linuxFiles = @('zodiak-linux-x86_64.AppImage', $linuxManifestName) | ForEach-Object { Join-Path $LinuxAssets $_ }
  foreach ($file in $linuxFiles) {
    if (-not (Test-Path -LiteralPath $file)) { throw "The Linux release file $file is missing." }
  }
  $linuxManifest = Get-Content -LiteralPath $linuxFiles[1] -Raw
  if ($linuxManifest -notmatch "(?m)^version: $([regex]::Escape($displayVersion))\s*$") {
    throw "$linuxManifestName is not for version $displayVersion."
  }
}

if ($Publish) {
  # A tag existing on GitHub must identify the exact source being packaged.
  # actions/checkout can leave a peeled local tag for an annotated remote tag.
  # Fetch the authoritative tag into a private ref instead of replacing local tags.
  $releaseTagRef = 'refs/zodiak-release/tag'
  & git -C $projectRoot fetch --no-tags origin "+refs/heads/${releaseBranch}:refs/remotes/origin/$releaseBranch" "+refs/tags/v${displayVersion}:$releaseTagRef"
  if ($LASTEXITCODE -ne 0) { throw 'Could not fetch the release branch and tag.' }
  & git -C $projectRoot merge-base --is-ancestor HEAD "origin/$releaseBranch"
  if ($LASTEXITCODE -ne 0) { throw "Publish $displayVersion from the $releaseBranch branch." }
  $tagCommit = & git -C $projectRoot rev-parse "$releaseTagRef^{commit}"
  if ($LASTEXITCODE -ne 0) { throw "Push tag v$displayVersion before publishing." }
  $sourceCommit = & git -C $projectRoot rev-parse HEAD
  if ($tagCommit -ne $sourceCommit) { throw "Tag v$displayVersion must match the source being packaged." }
  & node (Join-Path $projectRoot 'scripts/check-changelog.cjs')
  if ($LASTEXITCODE -ne 0) { throw "Add a CHANGELOG.md section for $displayVersion before publishing." }
}

Push-Location $projectRoot
try {
  npm run version:sync
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $projectRoot 'scripts/create-launch-artwork.ps1')
  if ($LASTEXITCODE -ne 0) {
    throw 'Could not generate the Windows icon from build/icon.png.'
  }
  npm run build:system-audio-capture
  npm run build
  npx electron-builder --win nsis --publish never --config.nsis.artifactName=zodiak-core-setup.exe

  New-Item -ItemType Directory -Force -Path $payloadDirectory,$assetsDirectory | Out-Null
  Copy-Item -LiteralPath $coreInstaller -Destination (Join-Path $payloadDirectory 'zodiak-core-setup.exe') -Force
  # WPF does not natively render SVG; use the supplied raster counterpart of
  # build/logo.svg for the installer sidebar.
  Copy-Item -LiteralPath (Join-Path $projectRoot 'build/logo.png') -Destination (Join-Path $assetsDirectory 'logo.png') -Force
  Copy-Item -LiteralPath (Join-Path $projectRoot 'build/icon.ico') -Destination (Join-Path $assetsDirectory 'zodiak.ico') -Force

  dotnet publish $shellProject -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:Version=$displayVersion -p:AssemblyVersion=$assemblyVersion -p:FileVersion=$assemblyVersion -p:InformationalVersion=$displayVersion -o (Join-Path $projectRoot 'native/installer-shell/publish')
  Copy-Item -LiteralPath $shellOutput -Destination $publicInstaller -Force

  $version = (Get-Content (Join-Path $projectRoot 'package.json') -Raw | ConvertFrom-Json).version
  $hasher = [System.Security.Cryptography.SHA512]::Create()
  try {
    $sha512 = [Convert]::ToBase64String($hasher.ComputeHash([System.IO.File]::ReadAllBytes($publicInstaller)))
  }
  finally {
    $hasher.Dispose()
  }
  $releaseDate = [DateTime]::UtcNow.ToString('o')
  @"
version: $version
files:
  - url: zodiak-setup.exe
    sha512: $sha512
path: zodiak-setup.exe
sha512: $sha512
releaseDate: '$releaseDate'
"@ | Set-Content -LiteralPath $updateManifest -Encoding utf8

  if ($Publish) {
    $gh = Get-Command gh -ErrorAction SilentlyContinue
    if ($null -eq $gh) {
      throw 'GitHub CLI is required to publish the custom setup executable.'
    }
    $tag = "v$version"
    # A missing release is the normal first-publish path. PowerShell 7 can
    # turn gh's non-zero probe into a terminating NativeCommandError when
    # ErrorActionPreference is Stop, so keep that expected result contained.
    $releaseExists = $false
    try {
      & gh release view $tag 2>$null
      $releaseExists = $LASTEXITCODE -eq 0
    }
    catch {
      $releaseExists = $false
    }
    if (-not $releaseExists) {
      # Keep a new release hidden until both the installer and manifest exist.
      $createArguments = @('release', 'create', $tag, '--title', $tag, '--generate-notes', '--draft', '--verify-tag', '--target', $releaseBranch)
      if ($isBeta) { $createArguments += @('--prerelease', '--latest=false') }
      & gh @createArguments
      if ($LASTEXITCODE -ne 0) {
        throw 'GitHub release creation failed.'
      }
    }
    & gh release upload $tag $publicInstaller $updateManifest @linuxFiles --clobber
    if ($LASTEXITCODE -ne 0) {
      throw 'GitHub release upload failed.'
    }
    $editArguments = @('release', 'edit', $tag, '--draft=false')
    if ($isBeta) {
      $editArguments += @('--prerelease=true', '--latest=false')
    } else {
      $editArguments += @('--prerelease=false', '--latest')
    }
    & gh @editArguments
    if ($LASTEXITCODE -ne 0) { throw 'GitHub release publication failed.' }
  }
}
finally {
  Pop-Location
}
