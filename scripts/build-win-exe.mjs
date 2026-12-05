import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const launcherDir = path.join(rootDir, 'electron', 'win-launcher');
const bundleHeaderPath = path.join(launcherDir, 'dist_bundle.h');
const resourceRcPath = path.join(launcherDir, 'resource.rc');
const resourceObjPath = path.join(launcherDir, 'resource.res');
const mainCppPath = path.join(launcherDir, 'main.cpp');
const outputDir = path.join(rootDir, 'downloads', 'windows');
const outputExePath = path.join(outputDir, 'CronoBlock.exe');

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_MAP[ext] || 'application/octet-stream';
}

function collectFiles(dir, baseRel = '') {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const rel = baseRel ? `${baseRel}/${entry.name}` : entry.name;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (rel === 'assets/aistudio' || rel.startsWith('assets/aistudio/')) {
        continue;
      }
      results.push(...collectFiles(fullPath, rel));
    } else if (entry.isFile()) {
      if (
        entry.name === 'CronoBlock.apk' ||
        entry.name === 'CronoBlock.exe' ||
        entry.name.endsWith('.map')
      ) {
        continue;
      }
      results.push({
        urlPath: `/${rel.replace(/\\/g, '/')}`,
        fullPath,
      });
    }
  }
  return results;
}

function findTool(candidates) {
  for (const candidate of candidates) {
    if (candidate.includes('\\') || candidate.includes('/')) {
      if (fs.existsSync(candidate)) return `"${candidate}"`;
      continue;
    }
    try {
      const checkCmd = process.platform === 'win32' ? `where ${candidate}` : `command -v ${candidate}`;
      execSync(checkCmd, { stdio: 'ignore' });
      return candidate;
    } catch {
      // try next
    }
  }
  return null;
}

function run() {
  const skipWebBuild = process.argv.includes('--skip-web-build');
  if (!skipWebBuild) {
    console.log('1/3 Compilando bundle web...');
    execSync('npm run build', { stdio: 'inherit', cwd: rootDir });
  } else {
    console.log('1/3 Usando bundle web existente en dist/...');
  }

  fs.rmSync(path.join(distDir, 'CronoBlock.exe'), { force: true });
  fs.rmSync(path.join(distDir, 'CronoBlock.apk'), { force: true });

  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error('No se encontró dist/index.html después de compilar.');
  }

  const windresCmd = findTool([
    'x86_64-w64-mingw32-windres',
    'C:\\msys64\\mingw64\\bin\\windres.exe',
    'C:\\mingw64\\bin\\windres.exe',
    'C:\\ProgramData\\mingw64\\mingw64\\bin\\windres.exe',
    'windres',
  ]);
  const gppCmd = findTool([
    'x86_64-w64-mingw32-g++',
    'C:\\msys64\\mingw64\\bin\\g++.exe',
    'C:\\mingw64\\bin\\g++.exe',
    'C:\\ProgramData\\mingw64\\mingw64\\bin\\g++.exe',
    'g++',
  ]);

  if (!windresCmd || !gppCmd) {
    throw new Error('No se encontró toolchain MinGW (windres / g++) para compilar CronoBlock.exe.');
  }

  fs.mkdirSync(outputDir, { recursive: true });
  const assets = collectFiles(distDir);
  console.log(`2/3 Empaquetando ${assets.length} archivos web en downloads/windows/CronoBlock.exe...`);

  const lines = [
    '#pragma once',
    '#include <cstddef>',
    '#include <cstdint>',
    '',
    'struct EmbeddedAsset {',
    '  const char* path;',
    '  const char* mimeType;',
    '  const uint8_t* data;',
    '  size_t size;',
    '};',
    '',
  ];

  assets.forEach((asset, idx) => {
    const buf = fs.readFileSync(asset.fullPath);
    const varName = `ASSET_DATA_${idx}`;
    lines.push(`static const uint8_t ${varName}[] = {`);
    for (let i = 0; i < buf.length; i += 24) {
      const slice = buf.subarray(i, i + 24);
      const hex = Array.from(slice, (b) => `0x${b.toString(16).padStart(2, '0')}`).join(',');
      lines.push(`  ${hex},`);
    }
    if (buf.length === 0) {
      lines.push('  0x00');
    }
    lines.push('};');
    lines.push('');
  });

  lines.push('static const EmbeddedAsset EMBEDDED_ASSETS[] = {');
  assets.forEach((asset, idx) => {
    const varName = `ASSET_DATA_${idx}`;
    const buf = fs.readFileSync(asset.fullPath);
    const mime = getMimeType(asset.fullPath);
    lines.push(
      `  { "${asset.urlPath}", "${mime}", ${varName}, ${buf.length} },`
    );
  });
  lines.push('};');
  lines.push(`static const size_t EMBEDDED_ASSET_COUNT = ${assets.length};`);
  lines.push('');

  fs.writeFileSync(bundleHeaderPath, lines.join('\n'), 'utf8');

  try {
    console.log('3/3 Compilando ejecutable nativo Windows x64...');
    execSync(
      `${windresCmd} "${resourceRcPath}" -O coff -o "${resourceObjPath}"`,
      { stdio: 'inherit', cwd: launcherDir }
    );
    execSync(
      `${gppCmd} -std=c++17 -O2 -mwindows -municode -static "${mainCppPath}" "${resourceObjPath}" -o "${outputExePath}" -lws2_32 -lshell32 -luser32 -s`,
      { stdio: 'inherit', cwd: rootDir }
    );

    const stats = fs.statSync(outputExePath);
    console.log(`Listo: downloads/windows/CronoBlock.exe (${(stats.size / (1024 * 1024)).toFixed(2)} MB)`);
  } finally {
    if (fs.existsSync(bundleHeaderPath)) fs.unlinkSync(bundleHeaderPath);
    if (fs.existsSync(resourceObjPath)) fs.unlinkSync(resourceObjPath);
  }
}

run();
