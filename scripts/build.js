const fs = require('fs');
const { build, context } = require('esbuild');

const webviewBundle = {
  entryPoints: ['./media/webview/mermaid-entry.js'],
  bundle: true,
  minify: true,
  platform: 'browser',
  format: 'iife',
  outfile: './out/webview/mermaid.js',
};

const buildConfigs = [
  {
    entryPoints: ['./src/extension.ts'],
    bundle: true,
    minify: true,
    platform: 'node',
    target: 'node16',
    format: 'cjs',
    outfile: './out/native/extension.js',
    external: ['vscode'],
  },
];

function copyPreviewAssets() {
  fs.cpSync('./media/webview', './out/webview', { recursive: true });
  fs.mkdirSync('./out/webview/icons', { recursive: true });
  for (const pack of [
    'fa6-solid',
    'fa6-regular',
    'fa6-brands',
    'logos',
    'mdi',
  ]) {
    fs.copyFileSync(
      require.resolve(`@iconify-json/${pack}/icons.json`),
      `./out/webview/icons/${pack}.json`,
    );
  }
  for (const provider of ['aws', 'azure', 'gcp']) {
    fs.copyFileSync(
      require.resolve(`@robinmordasiewicz/icons-${provider}/icons.json`),
      `./out/webview/icons/${provider}.json`,
    );
  }
}

function cleanGeneratedFiles() {
  fs.rmSync('./out', { recursive: true, force: true });
}

async function buildAll() {
  cleanGeneratedFiles();
  fs.mkdirSync('./out/webview', { recursive: true });
  await Promise.all(
    [...buildConfigs, webviewBundle].map((config) => build(config)),
  );
  copyPreviewAssets();
  console.log('Mermaid preview extension built.');
}

async function watchAll() {
  cleanGeneratedFiles();
  fs.mkdirSync('./out', { recursive: true });
  fs.mkdirSync('./out/webview', { recursive: true });
  await build(webviewBundle);
  copyPreviewAssets();
  const contexts = await Promise.all(
    buildConfigs.map((config) => context(config)),
  );
  await Promise.all(contexts.map((buildContext) => buildContext.watch()));
  console.log('Watching Mermaid preview builds.');
}

const task = process.argv.includes('--watch') ? watchAll : buildAll;
task().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
