import { test } from 'node:test';
import assert from 'node:assert/strict';

// Run against isolated Auth and MongoDB, with two verified fixture accounts.
test('已登录接收方可用 Code 链接读取原字节，匿名及其他源不能读取', async t => {
  const { AUTH_TEST_PORT, AUTH_TEST_EMAIL, AUTH_TEST_VIEWER_EMAIL, AUTH_TEST_PASSWORD } = process.env;
  assert.match(AUTH_TEST_PORT ?? '', /^\d{4,5}$/);
  assert.ok(AUTH_TEST_EMAIL?.endsWith('.test') && AUTH_TEST_VIEWER_EMAIL?.endsWith('.test') && AUTH_TEST_PASSWORD);
  assert.notEqual(AUTH_TEST_EMAIL, AUTH_TEST_VIEWER_EMAIL);

  const base = 'http://127.0.0.1:' + AUTH_TEST_PORT;
  const codeOrigin = 'https://code.zmzai.cloud';
  const uploadPath = '/api/code/artifacts';
  const name = '交付物快照.pdf';
  const bytes = Buffer.from([0, 69, 255, 37, 65]);
  const postJson = (path, input, cookie = '') => fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify(input),
    redirect: 'error',
  });
  async function login(email, next) {
    const response = await postJson('/api/login', { email, password: AUTH_TEST_PASSWORD, next });
    assert.equal(response.status, 200);
    const cookie = response.headers.getSetCookie()[0].split(';', 1)[0];
    t.after(() => postJson('/api/logout', {}, cookie));
    return { cookie, next: (await response.json()).next };
  }
  const upload = (cookie, options = {}) => fetch(base + uploadPath, {
    method: 'POST',
    headers: {
      cookie, 'content-type': 'application/octet-stream', 'x-code-artifact-name': encodeURIComponent(name),
      ...options.headers,
    },
    body: options.body ?? bytes,
    duplex: 'half',
    redirect: 'error',
  });

  assert.equal((await upload('')).status, 401);
  const owner = (await login(AUTH_TEST_EMAIL)).cookie;
  assert.equal((await upload(owner, { headers: { origin: 'https://foreign.test' } })).status, 403);
  assert.equal((await upload(owner, { headers: { 'x-code-artifact-name': '%2Ffile.txt' } })).status, 400);
  assert.equal((await upload(owner, { body: Buffer.alloc(8 * 1024 * 1024 + 1) })).status, 413);

  const created = await upload(owner);
  assert.equal(created.status, 201);
  const { url, expiresAt } = await created.json();
  const link = new URL(url);
  assert.equal(link.origin, codeOrigin);
  assert.equal(link.pathname, '/liveshare/');
  assert.match(link.searchParams.get('share') ?? '', /^[A-Za-z0-9_-]{32}$/);

  const getArtifact = (cookie, origin = codeOrigin) => fetch(
    base + uploadPath + '/' + link.searchParams.get('share'),
    { headers: { origin, cookie }, redirect: 'error' },
  );
  const anonymous = await getArtifact('');
  assert.equal(anonymous.status, 401);
  assert.equal(anonymous.headers.get('access-control-allow-origin'), codeOrigin);
  assert.equal(anonymous.headers.get('x-code-artifact-name'), null);
  const viewer = await login(AUTH_TEST_VIEWER_EMAIL, url);
  assert.equal(viewer.next, url);
  const foreign = await getArtifact(viewer.cookie, 'https://foreign.test');
  assert.equal(foreign.status, 403);
  assert.equal(foreign.headers.get('access-control-allow-origin'), null);
  const opened = await getArtifact(viewer.cookie);
  assert.equal(opened.status, 200);
  assert.equal(opened.headers.get('access-control-allow-credentials'), 'true');
  assert.equal(opened.headers.get('cache-control'), 'private, no-store');
  assert.equal(opened.headers.get('content-disposition'), 'attachment');
  assert.equal(decodeURIComponent(opened.headers.get('x-code-artifact-name')), name);
  assert.equal(opened.headers.get('x-code-artifact-expires'), expiresAt);
  assert.deepEqual(Buffer.from(await opened.arrayBuffer()), bytes);
});
