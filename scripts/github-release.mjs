import fs from 'node:fs';

const token = process.env.GH_TOKEN;
const owner = 'hhxpoint';
const repo = 'petit-prince-starlight';
const sha = 'e3d31d2627e6176c6ff0f6c68df07019b5605773';
const headers = {
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'dsh-starlight-release',
};
const api = `https://api.github.com/repos/${owner}/${repo}`;

const request = async (path, options = {}) => {
  const res = await fetch(`${api}${path}`, {
    ...options,
    headers: { ...headers, ...(options.headers ?? {}) },
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    /* ignore */
  }
  if (!res.ok) throw new Error(`${options.method ?? 'GET'} ${path} -> ${res.status}: ${text.slice(0, 400)}`);
  return data;
};

const tag = await request('/git/tags', {
  method: 'POST',
  body: JSON.stringify({
    tag: 'v0.1.0',
    message: '小王子 · 星旅 v0.1.0',
    object: sha,
    type: 'commit',
  }),
});
console.log('tag object', tag.sha);

try {
  await request('/git/refs', {
    method: 'POST',
    body: JSON.stringify({ ref: 'refs/tags/v0.1.0', sha: tag.sha }),
  });
  console.log('tag ref created');
} catch (error) {
  console.log('tag ref note:', error.message.slice(0, 200));
}

const body = fs
  .readFileSync('docs/RELEASE_NOTES.md', 'utf8')
  .trim();
const release = await request('/releases', {
  method: 'POST',
  body: JSON.stringify({
    tag_name: 'v0.1.0',
    target_commitish: sha,
    name: '小王子 · 星旅 v0.1.0',
    body,
    draft: false,
    prerelease: false,
  }),
});
console.log('release', release.id, release.html_url);
