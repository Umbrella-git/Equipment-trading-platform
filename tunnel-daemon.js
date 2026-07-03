const { spawn } = require('child_process');
const http = require('http');

function startTunnel() {
  console.log('[tunnel] starting localtunnel on port 5173...');
  const child = spawn('npx', ['localtunnel', '--port', '5173'], {
    cwd: __dirname,
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let url = null;

  child.stdout.on('data', (data) => {
    const text = data.toString();
    process.stdout.write(text);
    const match = text.match(/https:\/\/[^\s]+\.loca\.lt/);
    if (match && !url) {
      url = match[0];
      console.log('[tunnel] public URL:', url);
    }
  });

  child.stderr.on('data', (data) => {
    process.stderr.write(data);
  });

  child.on('exit', (code) => {
    console.log('[tunnel] exited with code', code, '- restarting in 3s...');
    setTimeout(startTunnel, 3000);
  });

  // Keepalive ping every 60s to prevent idle timeout
  const keepalive = setInterval(() => {
    if (url) {
      http.get(url.replace('https://', 'http://'), (res) => {
        // just consume to keep the connection
        res.resume();
      }).on('error', () => {});
    }
  }, 60000);

  child.on('exit', () => clearInterval(keepalive));
}

startTunnel();
