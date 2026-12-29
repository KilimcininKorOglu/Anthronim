// Loads .env into process.env. index.js must import this module first: the other
// modules read process.env while they load, and imports run in source order.
import fs from 'node:fs';

function unquote(value) {
  const quoted = (value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"));
  return quoted ? value.slice(1, -1) : value;
}

// Variables that the shell already set win over the file.
function applyLine(rawLine) {
  const line = rawLine.trim();
  if (!line || line.startsWith('#')) return;
  const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
  if (!match) return;
  const [, key, value] = match;
  if (!(key in process.env)) process.env[key] = unquote(value);
}

function loadDotEnv() {
  try {
    fs.readFileSync(new URL('.env', import.meta.url), 'utf8').split('\n').forEach(applyLine);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error('.env yükleme hatası:', err.message);
    }
  }
}

loadDotEnv();
