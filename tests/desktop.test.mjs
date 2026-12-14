import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

// Run only against an isolated local Auth server with a verified fixture account.
test('桌面授权必须绑定凭据，只能兑换一次，退出后浏览器仍保持登录', async () => {
  const { AUTH_TEST_PORT, AUTH_TEST_EMAIL, AUTH_TEST_PASSWORD } = process.env;
  assert.match(AUTH_TEST_PORT ?? '', /^\d{4,5}$/);
  assert.ok(AUTH_TEST_EMAIL?.endsWith('.test') && AUTH_TEST_PASSWORD);
  const base = 'http://127.0.0.1:' + AUTH_TEST_PORT;
  const post = (path, body, cookie = '') => fetch(base + '/api/' + path, {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify(body), redirect: 'error',
  });
  const session = response => response.headers.getSetCookie()[0].split(';')[0];
  const login = await post('login', {email: AUTH_TEST_EMAIL, password: AUTH_TEST_PASSWORD});
  assert.equal(login.status, 200);
  const browser = session(login);
  try {
    const verifier = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const request = { action: 'approve', challenge };
    assert.equal((await post('desktop', request)).status, 401);
    const approval = await post('desktop', request, browser);
    assert.equal(approval.status, 200);
    const { code } = await approval.json();
    const exchange = proof => post('desktop', { action: 'exchange', code, verifier: proof });
    assert.equal((await exchange(challenge)).status, 401);
    const results = await Promise.all([exchange(verifier), exchange(verifier)]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 401]);
    const desktop = session(results.find(r => r.ok));
    assert.ok(desktop !== browser);
    const me = async cookie => (await fetch(base+'/api/me', {headers:{cookie},redirect:'error'})).status;
    assert.equal(await me(desktop), 200);
    assert.equal((await post('logout', {}, desktop)).status, 200);
    assert.equal(await me(desktop), 401);
    assert.equal(await me(browser), 200);
  } finally {
    await post('logout', {}, browser);
  }
});
