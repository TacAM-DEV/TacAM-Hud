# Saves the CS2 window content as PNG for every name read from stdin (also while it is covered by other windows).
# Used by shots-cs2.cjs; prints "ready", then the file path per frame. "exit" ends it.
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public class Win {
  [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out Rect r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
"@
[Win]::SetProcessDPIAware() | Out-Null
$window = (Get-Process cs2 | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1).MainWindowHandle
"ready"
while (($name = [Console]::In.ReadLine()) -ne $null -and $name -ne 'exit') {
  $r = New-Object Win+Rect
  [Win]::GetClientRect($window, [ref]$r) | Out-Null
  $bitmap = New-Object Drawing.Bitmap $r.Right, $r.Bottom
  $graphics = [Drawing.Graphics]::FromImage($bitmap)
  $dc = $graphics.GetHdc()
  [Win]::PrintWindow($window, $dc, 3) | Out-Null  # client area + PW_RENDERFULLCONTENT
  $graphics.ReleaseHdc($dc)
  $file = Join-Path $env:TEMP "tacam-$name.png"
  $bitmap.Save($file)
  $graphics.Dispose(); $bitmap.Dispose()
  $file
}
