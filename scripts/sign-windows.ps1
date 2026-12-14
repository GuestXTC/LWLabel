<#
.SYNOPSIS
    Sign Windows build outputs (NSIS installer, MSIX, exe) with Authenticode.

.DESCRIPTION
    Local / intranet builds only. Public releases are signed by SignPath Foundation
    from the GitHub Actions pipeline and must NOT be signed here.

    Pick one credential source:
      -PfxPath <file.pfx> -PfxPassword <pwd>   file-based PFX
      -Thumbprint <sha1>                       certificate already in Cert:\CurrentUser\My
                                             (import the .pfx with "Mark this key as exportable")

.EXAMPLE
    pwsh -File scripts/sign-windows.ps1 `
      -Path 'src-tauri/target/release/bundle/nsis/LWLabel_0.9.114_x64-setup.exe' `
      -PfxPath 'C:\keys\LWLabel-selfsigned.pfx' -PfxPassword '***'
#>
[CmdletBinding(DefaultParameterSetName = 'Pfx')]
param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string[]]$Path,

    [Parameter(Mandatory = $true, ParameterSetName = 'Pfx')]
    [string]$PfxPath,

    [Parameter(ParameterSetName = 'Pfx')]
    [string]$PfxPassword,

    [Parameter(Mandatory = $true, ParameterSetName = 'Thumbprint')]
    [string]$Thumbprint,

    [string]$TimestampUrl = 'http://timestamp.digicert.com'
)

$ErrorActionPreference = 'Stop'

function Resolve-SignTool {
    $candidates = @()
    $kits = 'C:\Program Files (x86)\Windows Kits\10\bin'
    if (Test-Path $kits) {
        $candidates += Get-ChildItem $kits -Recurse -Filter signtool.exe -ErrorAction SilentlyContinue |
            Where-Object { $_.FullName -match '\\x64\\' } |
            Sort-Object FullName -Descending |
            Select-Object -ExpandProperty FullName
    }
    $cmd = Get-Command signtool.exe -ErrorAction SilentlyContinue
    if ($cmd) { $candidates += $cmd.Source }
    if (-not $candidates) { throw 'signtool.exe not found. Install the Windows SDK signing tools.' }
    return $candidates[0]
}

$signTool = Resolve-SignTool
Write-Host "signtool: $signTool"

if ($PSCmdlet.ParameterSetName -eq 'Pfx' -and -not (Test-Path -LiteralPath $PfxPath)) {
    throw "PFX not found: $PfxPath"
}

$targets = foreach ($p in $Path) {
    $item = Get-Item -LiteralPath $p -ErrorAction Stop
    if ($item.PSIsContainer) { Get-ChildItem $item.FullName -Recurse -Include *.exe, *.msi, *.msix }
    else { $item }
}
$targets = @($targets)
if (-not $targets) { throw 'No files to sign.' }

foreach ($file in $targets) {
    $signArgs = @('sign', '/fd', 'sha256', '/tr', $TimestampUrl, '/td', 'sha256')
    if ($PSCmdlet.ParameterSetName -eq 'Pfx') {
        $signArgs += @('/f', $PfxPath)
        if ($PfxPassword) { $signArgs += @('/p', $PfxPassword) }
    }
    else {
        $signArgs += @('/sha1', $Thumbprint)
    }
    $signArgs += $file.FullName

    Write-Host "signing $($file.Name)"
    & $signTool @args
    if ($LASTEXITCODE -ne 0) { throw "sign failed for $($file.Name) (exit $LASTEXITCODE)" }
}

foreach ($file in $targets) {
    Write-Host "verifying $($file.Name)"
    $out = & $signTool verify /pa /v $file.FullName 2>&1
    $out | Write-Host
    if ($LASTEXITCODE -ne 0) {
        # A self-signed root that is not in the trust store is expected on build machines.
        if ($out -match 'not trusted|certificate chain') {
            Write-Warning "signed OK, but the certificate chain is not trusted on this machine. Import the .cer into Trusted Root (LocalMachine) to validate."
        }
        else {
            throw "verify failed for $($file.Name)"
        }
    }
}

Write-Host 'done.'

