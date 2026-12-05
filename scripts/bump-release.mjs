import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const rootDir = process.cwd();

function parseArgs(argv) {
  const args = { bump: 'patch', version: '', notes: '', skipBuild: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--patch' || arg === '--minor' || arg === '--major') {
      args.bump = arg.slice(2);
    } else if (arg === '--version' && argv[i + 1]) {
      args.version = argv[i + 1].trim().replace(/^v/i, '');
      i += 1;
    } else if (arg === '--notes' && argv[i + 1]) {
      args.notes = argv[i + 1].trim();
      i += 1;
    } else if (arg === '--skip-build') {
      args.skipBuild = true;
    }
  }
  return args;
}

function incrementSemver(current, type) {
  const parts = String(current)
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const [major = 1, minor = 0, patch = 0] = parts;
  if (type === 'major') return `${major + 1}.0.0`;
  if (type === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

function run() {
  const opts = parseArgs(process.argv.slice(2));
  const pkgPath = path.join(rootDir, 'package.json');
  const versionJsonPath = path.join(rootDir, 'public', 'version.json');
  const resourceRcPath = path.join(rootDir, 'electron', 'win-launcher', 'resource.rc');
  const gradlePath = path.join(rootDir, 'android', 'app', 'build.gradle');
  const pbxprojPath = path.join(rootDir, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj');

  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const versionJson = JSON.parse(fs.readFileSync(versionJsonPath, 'utf8'));

  const nextVersion = opts.version || incrementSemver(pkg.version, opts.bump);
  if (!/^\d+\.\d+\.\d+$/.test(nextVersion)) {
    throw new Error(`Versión inválida "${nextVersion}". Usa formato X.Y.Z (ej. 1.3.1).`);
  }

  const nextCode = (Number(versionJson.versionCode) || 1) + 1;
  const today = new Date().toISOString().slice(0, 10);
  const nextNotes =
    opts.notes || `Actualización v${nextVersion} de CronoBlock con mejoras y correcciones.`;

  // 1. package.json
  pkg.version = nextVersion;
  fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

  // 2. public/version.json
  versionJson.version = nextVersion;
  versionJson.versionCode = nextCode;
  versionJson.releasedAt = today;
  versionJson.notes = nextNotes;
  fs.writeFileSync(versionJsonPath, `${JSON.stringify(versionJson, null, 2)}\n`, 'utf8');

  // 3. electron/win-launcher/resource.rc
  if (fs.existsSync(resourceRcPath)) {
    const winVerComma = `${nextVersion.replace(/\./g, ',')},0`;
    const winVerDot = `${nextVersion}.0`;
    let rc = fs.readFileSync(resourceRcPath, 'utf8');
    rc = rc.replace(/FILEVERSION\s+\d+,\d+,\d+,\d+/, `FILEVERSION ${winVerComma}`);
    rc = rc.replace(/PRODUCTVERSION\s+\d+,\d+,\d+,\d+/, `PRODUCTVERSION ${winVerComma}`);
    rc = rc.replace(/VALUE "FileVersion",\s*"[^"]+"/, `VALUE "FileVersion", "${winVerDot}"`);
    rc = rc.replace(/VALUE "ProductVersion",\s*"[^"]+"/, `VALUE "ProductVersion", "${winVerDot}"`);
    fs.writeFileSync(resourceRcPath, rc, 'utf8');
  }

  // 4. android/app/build.gradle
  if (fs.existsSync(gradlePath)) {
    let gradle = fs.readFileSync(gradlePath, 'utf8');
    gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${nextCode}`);
    gradle = gradle.replace(/versionName\s+"[^"]+"/, `versionName "${nextVersion}"`);
    fs.writeFileSync(gradlePath, gradle, 'utf8');
  }

  // 5. ios/App/App.xcodeproj/project.pbxproj
  if (fs.existsSync(pbxprojPath)) {
    let pbx = fs.readFileSync(pbxprojPath, 'utf8');
    pbx = pbx.replace(/CURRENT_PROJECT_VERSION = \d+;/g, `CURRENT_PROJECT_VERSION = ${nextCode};`);
    pbx = pbx.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${nextVersion};`);
    fs.writeFileSync(pbxprojPath, pbx, 'utf8');
  }

  // 6. electron/main.cjs
  const electronMainPath = path.join(rootDir, 'electron', 'main.cjs');
  if (fs.existsSync(electronMainPath)) {
    let mainCjs = fs.readFileSync(electronMainPath, 'utf8');
    mainCjs = mainCjs.replace(
      /const BUNDLED_VERSION = '[^']+';/,
      `const BUNDLED_VERSION = '${nextVersion}';`
    );
    mainCjs = mainCjs.replace(
      /const BUNDLED_VERSION_CODE = \d+;/,
      `const BUNDLED_VERSION_CODE = ${nextCode};`
    );
    fs.writeFileSync(electronMainPath, mainCjs, 'utf8');
  }

  // 7. README.md version badge
  const readmePath = path.join(rootDir, 'README.md');
  if (fs.existsSync(readmePath)) {
    let readme = fs.readFileSync(readmePath, 'utf8');
    readme = readme.replace(
      /badge\/latest-v\d+\.\d+\.\d+-/g,
      `badge/latest-v${nextVersion}-`
    );
    fs.writeFileSync(readmePath, readme, 'utf8');
  }

  console.log(`Versión actualizada a v${nextVersion} (compilación ${nextCode}) en todas las plataformas.`);

  if (!opts.skipBuild) {
    let hasMingw = false;
    try {
      execSync('command -v x86_64-w64-mingw32-windres || command -v windres', { stdio: 'ignore' });
      hasMingw = true;
    } catch {
      hasMingw = false;
    }

    if (hasMingw) {
      console.log('Recompilando ejecutable de Windows y sincronizando Android/iOS...');
      execSync('npm run build:win:direct', { stdio: 'inherit', cwd: rootDir });
    } else {
      console.log('Sincronizando Android/iOS...');
    }
    execSync('npm run cap:sync', { stdio: 'inherit', cwd: rootDir });
  }
}

run();
