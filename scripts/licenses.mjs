// Writes THIRD_PARTY_LICENSES.txt: the license texts of everything that the
// container image adds to its base system. The Docker build runs it, so the file
// always matches the installed packages. A missing text stops the build.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const OUTPUT = 'THIRD_PARTY_LICENSES.txt';
const LICENSE_FILE = /^(licen[sc]e|copying|notice)/i;

function packageDirs() {
  const list = execFileSync('npm', ['ls', '--omit=dev', '--all', '--parseable'], { encoding: 'utf8' });
  // The first line is the project itself.
  return list.trim().split('\n').slice(1);
}

function readPackage(dir) {
  const { name, version, license } = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  const files = fs.readdirSync(dir).filter(f => LICENSE_FILE.test(f)).sort();
  if (!files.some(f => !/^notice/i.test(f))) throw new Error(`${name} ${version} has no license file`);
  const text = files.map(f => fs.readFileSync(path.join(dir, f), 'utf8').trim()).join('\n\n');
  return { name, version, license, text };
}

// SQLite is compiled into better-sqlite3. It is in the public domain and ships
// no license file; the notice is the first comment of its header.
function readSqlite() {
  const header = fs.readFileSync('node_modules/better-sqlite3/deps/sqlite3/sqlite3.h', 'utf8');
  const version = header.match(/#define SQLITE_VERSION\s+"([^"]+)"/)?.[1];
  const notice = header.match(/^\/\*[\s\S]*?\n\*{10,}/)?.[0];
  if (!version || !notice?.includes('disclaims copyright')) throw new Error('SQLite notice not found in sqlite3.h');
  const text = notice.split('\n').slice(1, -1).map(line => line.replace(/^\*\* ?/, '')).join('\n').trim();
  return { name: 'SQLite', version, license: 'Public domain', text };
}

// The official Node.js image does not contain the license of Node.js.
async function readNode() {
  const url = `https://raw.githubusercontent.com/nodejs/node/${process.version}/LICENSE`;
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`Node.js license: HTTP ${res.status} from ${url}`);
  return { name: 'Node.js', version: process.version.slice(1), license: 'MIT and others', text: (await res.text()).trim() };
}

const components = [await readNode(), readSqlite(), ...packageDirs().map(readPackage)];
const empty = components.filter(c => !c.text);
if (empty.length > 0) throw new Error(`Empty license text: ${empty.map(c => c.name).join(', ')}`);

const line = '='.repeat(80);
const sections = components.map(c => `${line}\n${c.name} ${c.version}\nLicense: ${c.license}\n${line}\n\n${c.text}\n`);
fs.writeFileSync(OUTPUT, `Third-party software in the Anthronim container image\n\n${sections.join('\n')}`);
console.log(`${OUTPUT}: ${components.length} components`);
