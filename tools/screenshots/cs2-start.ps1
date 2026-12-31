# Starts CS2 through the HLAE that TacAM downloaded: 1920x1080 window without border, no sound, no Steam overlay, console on port 2020.
# The game window goes behind all others. CS2 saves -sw, the resolution and fps_max: back up userdata/<id>/730/local/cfg first.
$env:SteamNoOverlayUIDrawing="1"
Add-Type @"
using System;using System.Runtime.InteropServices;
public class M{[DllImport("user32.dll")]public static extern bool SetWindowPos(IntPtr h,IntPtr a,int x,int y,int w,int hh,uint f);}
"@
$h="$env:APPDATA\TacAM HUD\hlae"; $e='C:\Program Files (x86)\Steam\steamapps\common\Counter-Strike Global Offensive\game\bin\win64\cs2.exe'
$cmd='-insecure -afxFixNetCon -netconport 2020 -novid -nosound -sw -noborder -w 1920 -h 1080 +fps_max 120'
Start-Process "$h\HLAE.exe" -WorkingDirectory $h -ArgumentList "-noGui -autoStart -noConfig -afxDisableSteamStorage -customLoader -hookDllPath `"$h\x64\AfxHookSource2.dll`" -programPath `"$e`" -cmdLine `"$cmd`""
for($i=0;$i -lt 40;$i++){Start-Sleep 1;$p=Get-Process cs2 -ErrorAction SilentlyContinue|?{$_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -eq 'Counter-Strike 2'};if($p){break}}
Start-Sleep 4;[M]::SetWindowPos($p.MainWindowHandle,[IntPtr]1,0,0,1920,1080,0x10)|Out-Null;"window after $i s, id $($p.Id)"
