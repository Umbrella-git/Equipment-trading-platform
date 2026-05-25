// Stop dev servers by killing processes on ports 3001 and 5173
const { execSync } = require('child_process');

const ports = [3001, 5173];

for (const port of ports) {
  try {
    const result = execSync(`netstat -ano | findstr ":${port} "`, { encoding: 'utf8', windowsHide: true });
    const lines = result.trim().split('\r\n');
    const pids = new Set();
    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      const pid = parts[parts.length - 1];
      if (pid && /^\d+$/.test(pid) && pid !== '0') {
        if (line.includes('LISTENING')) {
          pids.add(pid);
        }
      }
    }
    for (const pid of pids) {
      try {
        execSync(`taskkill /F /PID ${pid}`, { windowsHide: true });
        console.log(`Killed server on port ${port} (PID ${pid})`);
      } catch {}
    }
  } catch {}
}

console.log('Done.');
