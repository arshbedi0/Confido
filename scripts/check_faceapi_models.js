const fs = require('fs');
const path = require('path');

const modelsDir = path.join(__dirname, '..', 'public', 'models');

function readManifest(manifestPath) {
  try {
    const raw = fs.readFileSync(manifestPath, 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    console.error(`Failed to read/parse manifest ${manifestPath}:`, e.message);
    return null;
  }
}

function gatherExpectedFiles() {
  const expected = new Set();

  const tinyManifest = path.join(modelsDir, 'tiny_face_detector_model-weights_manifest.json');
  const exprManifest = path.join(modelsDir, 'face_expression_model-weights_manifest.json');

  [tinyManifest, exprManifest].forEach((m) => {
    if (!fs.existsSync(m)) return;
    const json = readManifest(m);
    if (!json) return;
    // manifest may be an array or object
    const entries = Array.isArray(json) ? json : [json];
    entries.forEach((e) => {
      if (e.paths && Array.isArray(e.paths)) {
        e.paths.forEach((p) => expected.add(p));
      }
    });
  });

  return Array.from(expected);
}

function listActualFiles() {
  if (!fs.existsSync(modelsDir)) return [];
  return fs.readdirSync(modelsDir);
}

function main() {
  console.log('Checking public/models for expected face-api weight files...');
  const expected = gatherExpectedFiles();
  if (!expected.length) {
    console.warn('No expected files found in manifests. Ensure the manifest JSON files exist in public/models.');
  }

  const actual = listActualFiles();
  console.log('\nFiles currently in public/models:');
  if (actual.length === 0) console.log('  (none)');
  else actual.forEach((f) => console.log('  ', f));

  console.log('\nExpected files from manifests:');
  expected.forEach((f) => console.log('  ', f));

  const missing = expected.filter((f) => !actual.includes(f));
  if (missing.length === 0) {
    console.log('\nAll expected model shard files are present.');
  } else {
    console.error('\nMissing files (place these under public/models):');
    missing.forEach((f) => console.error('  ', f));
    process.exitCode = 2;
  }
}

main();
