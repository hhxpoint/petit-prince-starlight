import fs from 'node:fs';

const token = process.env.GH_TOKEN;
if (!token) throw new Error('GH_TOKEN is required');
const owner = 'hhxpoint';
const repo = 'petit-prince-starlight';
const version = process.env.RELEASE_VERSION;
const sha = process.env.RELEASE_SHA;
if (!version || !sha) throw new Error('RELEASE_VERSION and RELEASE_SHA are required');
const title = `小王子 · 星旅 ${version}`;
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
    tag: version,
    message: title,
    object: sha,
    type: 'commit',
  }),
});
console.log('tag object', tag.sha);

try {
  await request('/git/refs', {
    method: 'POST',
    body: JSON.stringify({ ref: `refs/tags/${version}`, sha: tag.sha }),
  });
  console.log('tag ref created');
} catch (error) {
  console.log('tag ref note:', error.message.slice(0, 200));
}

const body = fs.readFileSync('docs/RELEASE_NOTES.md', 'utf8').trim();
const release = await request('/releases', {
  method: 'POST',
  body: JSON.stringify({
    tag_name: version,
    target_commitish: sha,
    name: title,
    body,
    draft: false,
    prerelease: false,
  }),
});
console.log('release', release.id, release.html_url);
