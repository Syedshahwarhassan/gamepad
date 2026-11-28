const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { build } = require('esbuild');
const { inject } = require('postject');

async function main() {
  if (process.platform !== 'win32' || process.arch !== 'x64') {
    throw new Error('The executable build supports Windows x64 only.');
  }
  if (Number(process.versions.node.split('.')[0]) < 22) {
    throw new Error('Building the executable requires Node.js 22 or newer.');
  }

  const root = path.resolve(__dirname, '..');
  const outputDir = path.join(root, 'dist');
  const executablePath = path.join(outputDir, 'PhoneGamepad.exe');
  const temporaryExecutablePath = path.join(outputDir, '.PhoneGamepad.tmp.exe');
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'phone-gamepad-sea-'));
  const bundlePath = path.join(tempDir, 'server.cjs');
  const blobPath = path.join(tempDir, 'sea.blob');
  const configPath = path.join(tempDir, 'sea-config.json');

  try {
    await build({
      entryPoints: [path.join(root, 'server.js')],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      outfile: bundlePath,
      external: ['@jitsi/robotjs']
    });

    fs.writeFileSync(configPath, JSON.stringify({
      main: bundlePath,
      output: blobPath,
      disableExperimentalSEAWarning: true
    }));
    execFileSync(process.execPath, ['--experimental-sea-config', configPath], { stdio: 'inherit' });

    fs.mkdirSync(outputDir, { recursive: true });
    fs.copyFileSync(process.execPath, temporaryExecutablePath);
    await inject(
      temporaryExecutablePath,
      'NODE_SEA_BLOB',
      fs.readFileSync(blobPath),
      { sentinelFuse: 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2' }
    );

    if (fs.existsSync(executablePath)) fs.rmSync(executablePath);
    fs.renameSync(temporaryExecutablePath, executablePath);
    console.log(`Created ${executablePath}`);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
    if (fs.existsSync(temporaryExecutablePath)) fs.rmSync(temporaryExecutablePath);
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
