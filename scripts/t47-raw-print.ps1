# T4.7 bench helper: send raw TSPL to a Windows queue exactly the way the
# `native` channel does (OpenPrinter → StartDocPrinter DATATYPE=RAW → WritePrinter).
# Used to prove a QR-588 accepts bytes on USB without going through the app UI.
#
#   pwsh -File scripts/t47-raw-print.ps1 -Printer 100X70 -Size 100x70
#   pwsh -File scripts/t47-raw-print.ps1 -Printer 50X40  -Size 50x40
param(
  [Parameter(Mandatory = $true)][string]$Printer,
  [ValidateSet('100x70', '50x40')][string]$Size = '100x70'
)

if (-not ('T47RawPrinter' -as [type])) {
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class T47RawPrinter {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DOCINFO {
    [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;
    [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;
    [MarshalAs(UnmanagedType.LPWStr)] public string pDataType;
  }

  [DllImport("winspool.drv", EntryPoint = "OpenPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern bool OpenPrinter(string name, out IntPtr handle, IntPtr defaults);
  [DllImport("winspool.drv", EntryPoint = "ClosePrinter", SetLastError = true)]
  static extern bool ClosePrinter(IntPtr handle);
  [DllImport("winspool.drv", EntryPoint = "StartDocPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern bool StartDocPrinter(IntPtr handle, int level, [In] DOCINFO doc);
  [DllImport("winspool.drv", EntryPoint = "EndDocPrinter")]
  static extern bool EndDocPrinter(IntPtr handle);
  [DllImport("winspool.drv", EntryPoint = "WritePrinter")]
  static extern bool WritePrinter(IntPtr handle, IntPtr bytes, int count, out int written);

  public static int Send(string printer, byte[] payload) {
    IntPtr handle;
    if (!OpenPrinter(printer, out handle, IntPtr.Zero)) return Marshal.GetLastWin32Error();
    try {
      var doc = new DOCINFO { pDocName = "LWLabel T4.7 bench", pDataType = "RAW" };
      if (!StartDocPrinter(handle, 1, doc)) return Marshal.GetLastWin32Error();
      IntPtr buffer = Marshal.AllocCoTaskMem(payload.Length);
      try {
        Marshal.Copy(payload, 0, buffer, payload.Length);
        int written;
        if (!WritePrinter(handle, buffer, payload.Length, out written)) return Marshal.GetLastWin32Error();
        if (written != payload.Length) return -written;
      } finally {
        Marshal.FreeCoTaskMem(buffer);
        EndDocPrinter(handle);
      }
      return 0;
    } finally {
      ClosePrinter(handle);
    }
  }
}
'@
}

$stamp = Get-Date -Format 'yyyyMMdd-HHmm'
$tspl = if ($Size -eq '100x70') {
  @"
SIZE 100 mm,70 mm
GAP 2 mm,0 mm
DIRECTION 1
REFERENCE 0,0
CLS
TEXT 30,30,"3",0,1,1,"LWLabel T4.7"
TEXT 30,85,"2",0,1,1,"QR-588 / 100X70 / native TSPL"
TEXT 30,120,"2",0,1,1,"$stamp / 203dpi"
BARCODE 30,170,"128",70,1,0,2,4,"T47-100X70-$stamp"
TEXT 30,265,"2",0,1,1,"if this label is readable the native channel works"
PRINT 1,1
"@
} else {
  @"
SIZE 50 mm,40 mm
GAP 2 mm,0 mm
DIRECTION 1
CLS
TEXT 20,20,"3",0,1,1,"T4.7 50X40"
TEXT 20,60,"2",0,1,1,"QR-588BT native"
TEXT 20,90,"2",0,1,1,"$stamp"
BARCODE 20,125,"128",55,1,0,2,4,"T47-50X40-$stamp"
PRINT 1,1
"@
}

$bytes = [Text.Encoding]::ASCII.GetBytes(($tspl -replace "`r`n", "`n"))
"printer=$Printer size=$Size bytes=$($bytes.Length)"
$code = [T47RawPrinter]::Send($Printer, $bytes)
if ($code -ne 0) { "SEND FAILED code=$code"; exit 1 }
"spooled OK"
Get-PrintJob -PrinterName $Printer -ErrorAction SilentlyContinue |
  Select-Object Id,DocumentName,JobStatus,SubmittedTime | Format-Table -AutoSize
