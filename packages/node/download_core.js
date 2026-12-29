import { createHash } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { Readable } from 'node:stream';
import { finished } from 'node:stream/promises';

// When changing this version, run node download_core.js update_hashes
const version = '0.5.5';
const versionHashes = {
  'powersync_x64.dll': '849aa1ca9bc2fbf11c989aa006e647770fc2a352b031b4ca20eb4d243fa8ad5f',
  'powersync_x86.dll': '3c14595474fdbfb1957e0b0af47cfac57d69ea08bf00926b97319d9db6ee6db6',
  'powersync_aarch64.dll': '7d01976eb36e780adaaae1fcd6f7e97a9a046a1e43c42fef9d9eca2ddfe3d73b',
  'libpowersync_x86.linux.so': '1ff6b3c32e4c0621ebe4874f6029ec690f696eb565462f0b649b3f32dbdbb438',
  'libpowersync_x64.linux.so': '9593a7f67a7c7291891efd7ddea24e400112ac68aa514092c3df4867b245bdfa',
  'libpowersync_aarch64.linux.so': '351731768e7f65748192d57d8006bc0d24e128d1016e1283804c99581da4345d',
  'libpowersync_armv7.linux.so': '4a54e7d70c293f25bfa15261ae34dd8a745989095f1a5f0cc144df02c630fc78',
  'libpowersync_riscv64gc.linux.so': 'd9afccd1da2a9a22f600ab24db0299ac8d956474908a9254bb5d104822a311c2',
  'libpowersync_x64.macos.dylib': '773e58d74f5e10020919b312184a47f683fa5f1425ef135087b3dcd890e72688',
  'libpowersync_aarch64.macos.dylib': 'd4e83235fe5136b345ad942a56097c58aa4a86d28949c5a89d458aed4d6929ab'
};

const assets = Object.keys(versionHashes);
const repository = 'powersync-ja/powersync-sqlite-core';

// Optional, used to avoid rate limits (e.g. on shared CI runners). The token doesn't need any special permissions.
const githubToken = process.env.GITHUB_TOKEN;
let releaseAssets = null;

async function authenticatedFindReleaseAssets() {
  const response = await fetch(`https://api.github.com/repos/${repository}/releases/tags/v${version}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${githubToken}`
    }
  });
  if (response.status != 200) {
    throw `Could not fetch release v${version} of ${repository}: ${response.status}`;
  }

  const release = await response.json();
  return Object.fromEntries(release.assets.map((asset) => [asset.name, asset.url]));
}

const fetchAsset = async (asset) => {
  if (!githubToken) {
    const url = `https://github.com/${repository}/releases/download/v${version}/${asset}`;
    console.log(`Downloading ${url}`);
    const response = await fetch(url);
    if (response.status != 200) {
      throw `Could not download ${url}`;
    }
    return response;
  }

  // With a token, use the API (which respects authentication for rate limits) instead of the browser download URL.
  releaseAssets ??= authenticatedFindReleaseAssets();
  const url = (await releaseAssets)[asset];
  if (url == null) {
    throw `Release v${version} of ${repository} has no asset ${asset}`;
  }

  console.log(`Downloading ${asset} from ${url}`);
  const response = await fetch(url, {
    headers: {
      Accept: 'application/octet-stream',
      Authorization: `Bearer ${githubToken}`
    }
  });
  if (response.status != 200) {
    throw `Could not download ${url}: ${response.status}`;
  }
  return response;
};

const hashStream = async (input) => {
  for await (const chunk of input.pipe(createHash('sha256')).setEncoding('hex')) {
    return chunk;
  }
};

const hashLocal = async (filePath) => {
  try {
    const handle = await fs.open(filePath, 'r');
    const input = handle.createReadStream();

    const result = await hashStream(input);
    await handle.close();
    return result;
  } catch {
    return null;
  }
};

const downloadAsset = async (asset) => {
  const destinationPath = path.resolve('lib', asset);
  const expectedHash = versionHashes[asset];

  // Check if file exists and has correct hash
  const currentHash = await hashLocal(destinationPath);
  if (currentHash == expectedHash) {
    console.debug(`${asset} is up-to-date, skipping download`);
    return;
  }

  const response = await fetchAsset(asset);
  const file = await fs.open(destinationPath, 'w');
  await finished(Readable.fromWeb(response.body).pipe(file.createWriteStream()));
  await file.close();

  const hashAfterDownloading = await hashLocal(destinationPath);
  if (hashAfterDownloading != expectedHash) {
    throw `Unexpected hash after downloading ${asset} (got ${hashAfterDownloading}, expected ${expectedHash})`;
  }
  console.log(`Successfully downloaded ${asset}`);
};

const checkAsset = async (asset) => {
  const destinationPath = path.resolve('lib', asset);
  const expectedHash = versionHashes[asset];
  const currentHash = await hashLocal(destinationPath);

  return {
    asset,
    destinationPath,
    expectedHash,
    currentHash,
    exists: currentHash !== null,
    isValid: currentHash == expectedHash
  };
};

const download = async () => {
  try {
    await fs.access('lib');
  } catch {
    await fs.mkdir('lib');
  }

  // First check all assets
  console.log('Checking existing files...');
  const checks = await Promise.all(assets.map((asset) => checkAsset(asset, asset)));

  const toDownload = checks.filter((check) => !check.isValid);
  const upToDate = checks.filter((check) => check.isValid);

  // Print summary
  if (upToDate.length > 0) {
    console.log('\nUp-to-date files:');
    for (const check of upToDate) {
      console.log(`  ✓ ${check.asset}`);
    }
  }

  if (toDownload.length > 0) {
    console.log('\nFiles to download:');
    for (const check of toDownload) {
      if (!check.exists) {
        console.log(`  • ${check.asset} (missing)`);
      } else {
        console.log(`  • ${check.asset} (hash mismatch)`);
      }
    }

    console.log('\nStarting downloads...');
    await Promise.all(toDownload.map((check) => downloadAsset(check.asset)));

    console.log('\nAll downloads completed successfully!');
  } else {
    console.log('\nAll files are up-to-date, nothing to download.');
  }
};

const updateReferenceHashes = async () => {
  for (const asset of Object.keys(versionHashes)) {
    const response = await fetchAsset(asset);
    const hash = await hashStream(Readable.fromWeb(response.body));

    console.log(`  '${asset}': '${hash}',`);
  }
};

if (process.argv[process.argv.length - 1] == 'update_hashes') {
  await updateReferenceHashes();
} else {
  await download();
}
