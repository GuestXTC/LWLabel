param(
  [switch]$Unregister
)
# 注册/卸载 LWLabel Windows COM 自动化桥（Scriptlet COM 组件）。
# 需以管理员身份运行；CLI 需在 PATH 中，或设置环境变量 LWLABEL_CLI 指向 lwlabel.exe。
$ErrorActionPreference = 'Stop'
$wsc = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot 'LWLabelAutomation.wsc')).Path
$argsList = @('/s')
if ($Unregister) { $argsList += '/u' }
$argsList += "`"$wsc`""
$proc = Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\regsvr32.exe') -ArgumentList $argsList -Wait -PassThru
if ($proc.ExitCode -ne 0) { throw "regsvr32 failed with exit code $($proc.ExitCode)" }
if ($Unregister) { Write-Host 'LWLabel.Automation 已卸载' } else { Write-Host 'LWLabel.Automation 已注册（ProgID: LWLabel.Automation）' }