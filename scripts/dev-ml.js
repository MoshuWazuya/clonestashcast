import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const mlDir = path.join(rootDir, 'stashcast-ml');

const venvPython =
  process.platform === 'win32'
    ? path.join(mlDir, '.venv', 'Scripts', 'python.exe')
    : path.join(mlDir, '.venv', 'bin', 'python');

if (!fs.existsSync(venvPython)) {
  console.error(
    `[ML] Python virtual environment not found at: ${venvPython}\n` +
      `Run: python -m venv stashcast-ml/.venv && stashcast-ml/.venv/Scripts/pip install -r stashcast-ml/requirements.txt`,
  );
  process.exit(1);
}

const port = process.env.ML_PORT || '8000';
const child = spawn(
  venvPython,
  ['-m', 'uvicorn', 'main:app', '--app-dir', 'stashcast-ml', '--reload', '--port', port],
  {
    cwd: rootDir,
    stdio: 'inherit',
  },
);

child.on('exit', (code) => {
  process.exit(code ?? 0);
});

child.on('error', (err) => {
  console.error('[ML] Failed to start uvicorn:', err);
  process.exit(1);
});
