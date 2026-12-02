import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const token = process.env.GH_TOKEN;
if (!token) throw new Error('GH_TOKEN is required');
const owner = 'hhxpoint';
const repo = 'petit-prince-starlight';
const message = 'feat: 小王子·星旅 0.1.0 — 可玩的 3D 星球垂直切片';

const api = `https://api.github.com/repos/${owner}/${repo}`;
const headers = {
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'dsh-starlight-release',
};

const request = async (path, options = {}) => {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(`${api}${path}`, {
      ...options,
      headers: { ...headers, ...(options.headers ?? {}) },
    });
    if (res.status === 404 || (res.status === 409 && path.startsWith('/git/ref/'))) {
      return { notFound: true, status: res.status };
    }
    if (!res.ok) {
      const text = await res.text();
      if (attempt === 4) throw new Error(`${options.method ?? 'GET'} ${path} -> ${res.status}: ${text.slice(0, 300)}`);
      await new Promise((r) => setTimeout(r, 800 * attempt));
      continue;
    }
    return { data: await res.json(), status: res.status };
  }
};

const files = execFileSync('git', ['ls-files', '-z'], { cwd: process.cwd() })
  .toString('utf8')
  .split('\0')
  .filter(Boolean);

console.log(`uploading ${files.length} files through the GitHub Git Data API`);

let refResult = await request('/git/ref/heads/main');
if (refResult.notFound) {
  // GitHub refuses blob creation in a repository with no commits. Seed one
  // placeholder commit through the Contents API, then use the Git Data API.
  await request('/contents/.gitkeep', {
    method: 'PUT',
    body: JSON.stringify({
      message: 'chore: initialize repository',
      content: Buffer.from('').toString('base64'),
    }),
  });
  refResult = await request('/git/ref/heads/main');
}
const parent = refResult.data.object.sha;
console.log('parent', parent);

const tree = [];
let blobCount = 0;
for (const file of files) {
  const content = fs.readFileSync(file);
  const blob = await request('/git/blobs', {
    method: 'POST',
    body: JSON.stringify({ content: content.toString('base64'), encoding: 'base64' }),
  });
  tree.push({ path: file.replaceAll('\\', '/'), mode: '100644', type: 'blob', sha: blob.data.sha });
  blobCount++;
  if (blobCount % 10 === 0) console.log(`  blobs ${blobCount}/${files.length}`);
}

const treeResult = await request('/git/trees', {
  method: 'POST',
  body: JSON.stringify({ tree }),
});
console.log('tree', treeResult.data.sha);

const commitBody = {
  message,
  tree: treeResult.data.sha,
  parents: parent ? [parent] : [],
};
const commitResult = await request('/git/commits', {
  method: 'POST',
  body: JSON.stringify(commitBody),
});
console.log('commit', commitResult.data.sha);

if (parent) {
  const update = await request('/git/refs/heads/main', {
    method: 'PATCH',
    body: JSON.stringify({ sha: commitResult.data.sha, force: false }),
  });
  if (!update.data) throw new Error('failed to update main ref');
} else {
  const create = await request('/git/refs', {
    method: 'POST',
    body: JSON.stringify({ ref: 'refs/heads/main', sha: commitResult.data.sha }),
  });
  if (!create.data) throw new Error('failed to create main ref');
}
console.log('main updated to', commitResult.data.sha);
