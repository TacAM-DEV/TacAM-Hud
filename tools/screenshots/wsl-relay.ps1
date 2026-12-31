# Windows side of wsl-relay.cjs; ends when CS2 is closed.
while($true){try{$a=New-Object Net.Sockets.TcpClient('127.0.0.1',2121);$b=New-Object Net.Sockets.TcpClient('127.0.0.1',2020)
$x=$a.GetStream();$y=$b.GetStream();$t1=$x.CopyToAsync($y);$t2=$y.CopyToAsync($x);[Threading.Tasks.Task]::WaitAny(@($t1,$t2))|Out-Null}catch{};if($a){$a.Close()};if($b){$b.Close()};Start-Sleep 1; if(-not (Get-Process cs2 -ErrorAction SilentlyContinue)){break}}
