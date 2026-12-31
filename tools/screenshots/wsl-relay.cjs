// Only for WSL: CS2's console port listens on the Windows localhost, which WSL cannot reach. wsl-relay.ps1 (on
// Windows) connects out to port 2121 here and joins it with CS2; the test server uses port 2120 as console port.
const net = require('net');
let cs2 = null;
const waiting = [];
const join = () => {
  if (!cs2 || !waiting.length) return;
  const pair = [cs2, waiting.shift()];
  cs2 = null;
  pair[0].pipe(pair[1]).pipe(pair[0]);
  for (const [a, b] of [pair, [...pair].reverse()]) a.on('close', () => b.destroy());
};
net.createServer((s) => { s.on('error', () => s.destroy()); cs2 = s; join(); }).listen(2121, '127.0.0.1');
net.createServer((s) => { s.on('error', () => s.destroy()); waiting.push(s); join(); }).listen(2120, '127.0.0.1');
