const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const PACKAGE_FILES = [
  path.join(ROOT_DIR, 'frontend', 'package.json'),
  path.join(ROOT_DIR, 'backend', 'package.json'),
];
const SEMVER_REGEX = /^(\d+)\.(\d+)\.(\d+)$/;
const ZERO_SHA_REGEX = /^0+$/;

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writePackageVersion(filePath, nextVersion) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const updated = raw.replace(
    /("version"\s*:\s*")\d+\.\d+\.\d+(")/,
    `$1${nextVersion}$2`
  );
  if (updated === raw) {
    throw new Error(`No se encontro el campo version en ${filePath}`);
  }
  fs.writeFileSync(filePath, updated, 'utf8');
}

function parseSemver(version) {
  const match = SEMVER_REGEX.exec(String(version).trim());
  if (!match) {
    throw new Error(`Version SemVer invalida: ${version}`);
  }
  return {
    major: Number.parseInt(match[1], 10),
    minor: Number.parseInt(match[2], 10),
    patch: Number.parseInt(match[3], 10),
  };
}

function readGitCommitMessages() {
  const beforeSha = (process.env.BEFORE_SHA || '').trim();
  const useRange = beforeSha && !ZERO_SHA_REGEX.test(beforeSha);
  const args = useRange
    ? ['log', '--format=%B%n---COMMIT_SEP---', `${beforeSha}..HEAD`]
    : ['log', '-n', '1', '--format=%B%n---COMMIT_SEP---'];
  try {
    return execFileSync('git', args, { cwd: ROOT_DIR, encoding: 'utf8' });
  } catch {
    return execFileSync('git', ['log', '-n', '1', '--format=%B%n---COMMIT_SEP---'], {
      cwd: ROOT_DIR,
      encoding: 'utf8',
    });
  }
}

function detectBumpFromCommits(logText) {
  const commits = logText
    .split('---COMMIT_SEP---')
    .map((block) => block.trim())
    .filter(Boolean);

  let hasMinor = false;
  for (const message of commits) {
    const firstLine = message.split(/\r?\n/)[0].trim();
    if (/BREAKING CHANGE/i.test(message) || /^[a-z]+(\([^)]+\))?!:/i.test(firstLine)) {
      return 'major';
    }
    if (/^feat(\([^)]+\))?:/i.test(firstLine)) {
      hasMinor = true;
    }
  }
  return hasMinor ? 'minor' : 'patch';
}

function computeNextVersion(currentVersion, target) {
  if (SEMVER_REGEX.test(target)) {
    return target;
  }
  const { major, minor, patch } = parseSemver(currentVersion);
  if (target === 'major') return `${major + 1}.0.0`;
  if (target === 'minor') return `${major}.${minor + 1}.0`;
  if (target === 'patch') return `${major}.${minor}.${patch + 1}`;
  throw new Error(`Argumento de version no valido: ${target}`);
}

function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry-run');
  const useGit = args.includes('--from-git');
  const explicitArg = args.find((arg) => !arg.startsWith('--'));

  const frontendPkg = readJson(PACKAGE_FILES[0]);
  const currentVersion = frontendPkg.version;
  const target = useGit
    ? detectBumpFromCommits(readGitCommitMessages())
    : explicitArg || 'patch';

  const nextVersion = computeNextVersion(currentVersion, target);

  if (!isDryRun) {
    for (const pkgPath of PACKAGE_FILES) {
      writePackageVersion(pkgPath, nextVersion);
    }
  }

  process.stdout.write(`${nextVersion}\n`);
}

main();
