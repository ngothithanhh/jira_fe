import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
import { stripVTControlCharacters } from 'node:util';

const require = createRequire(import.meta.url);
const next = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'dev', ...process.argv.slice(2)], {
  stdio: ['inherit', 'pipe', 'inherit'],
});

next.stdout.pipe(process.stdout, { end: false });
next.on('error', (error) => console.error(error.message));
next.on('close', (code) => {
  process.exitCode = code ?? 1;
});

if (process.platform !== 'win32') {
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => next.kill(signal));
  }
}

if (process.env.BROWSER !== 'none') {
  const lines = createInterface({ input: next.stdout });
  let localUrl;

  // Next.js prints the actual port before its ready message, including when it picks a fallback port.
  lines.on('line', (line) => {
    const message = stripVTControlCharacters(line);
    const address = message.match(/^\s*- Local:\s+(https?:\/\/\S+)/);
    if (address) localUrl = address[1];
    if (!localUrl || !message.includes('Ready in ')) return;

    lines.close();
    openBrowser(new URL('/app/', localUrl).href);
  });
}

function openBrowser(url) {
  const commands = {
    win32: ['rundll32.exe', 'url.dll,FileProtocolHandler'],
    darwin: ['open'],
  };
  const [command, ...args] = commands[process.platform] ?? ['xdg-open'];
  const browser = spawn(command, [...args, url], { detached: true, stdio: 'ignore', windowsHide: true });
  const warn = () => console.warn(`Could not open the browser. Open ${url} manually.`);
  browser.on('error', warn);
  browser.on('exit', (code) => {
    if (code) warn();
  });
  browser.unref();
}
