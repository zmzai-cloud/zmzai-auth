import { test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { githubServer } from './fixtures/github-server.mjs';

const password = 'Fixture-password123';
const next = 'https://code.zmzai.cloud/liveshare/?share=fixture';
const cookie = (res, name) => res.headers.getSetCookie()
  .find(value => value.startsWith(name + '='))?.split(';')[0];
const location = res => new URL(res.headers.get('location'));
const error = res => location(res).searchParams.get('error');

test('GitHub 登录和原账号确认（隔离的 Auth、GitHub 与 MongoDB）', async t => {
  const { base, db } = await githubServer(t);
  const users = db.collection('users');
  const accounts = db.collection('accounts');
  const sessions = db.collection('sessions');
  const links = db.collection('githublinkrequests');
  const passwordHash = await bcrypt.hash(password, 4);
  const seed = async (email, extra = {}) => (await users.insertOne({
    email, name: 'fixture', status: 'active', role: 'user', emailVerified: true,
    passwordHash, ...extra,
  })).insertedId;
  const request = (path, options) => fetch(base + path, { redirect: 'manual', ...options });
  let seq = 0;
  async function callback(id, email, options = {}) {
    const start = await request('/api/auth/github?next=' + encodeURIComponent(options.next ?? next));
    const params = new URLSearchParams({
      state: options.state ?? location(start).searchParams.get('state'),
      code: Buffer.from(JSON.stringify({ id, email, ...options })).toString('base64url'),
    });
    if (options.cancel) params.set('error', 'access_denied');
    return request('/api/auth/callback/github?' + params, { headers: {
      cookie: cookie(start, 'github_oauth_state'), 'x-forwarded-for': '192.0.2.' + (++seq),
    } });
  }
  async function pending(id, email, options) {
    const res = await callback(id, email, options);
    assert.equal(location(res).pathname, '/link-github');
    assert.equal(cookie(res, 'fixture_session'), undefined);
    assert.equal(cookie(res, 'github_oauth_state'), 'github_oauth_state=');
    const link = cookie(res, 'github_link');
    assert.match(link, /^github_link=[\w-]{43}$/);
    assert.match(res.headers.getSetCookie().find(c => c.startsWith('github_link=')), /HttpOnly/);
    const page = await request('/link-github', { headers: { cookie: link, 'accept-language': 'zh' } });
    assert.equal(page.headers.get('x-frame-options'), 'DENY');
    assert.equal(page.headers.get('referrer-policy'), 'same-origin');
    const html = await page.text();
    assert.ok(html.includes(email.trim().toLowerCase()) && html.includes('fixture-' + id));
    assert.ok(html.includes('确认关联并登录') && html.includes('取消关联'));
    const requestId = html.match(/name="requestId"[^>]*value="([a-f0-9]{32})"/)?.[1];
    assert.ok(requestId);
    return { link, requestId };
  }
  function submit({ link, requestId }, form = { action: 'confirm', password }, origin = base) {
    return request('/api/auth/github/link', {
      method: 'POST', headers: { cookie: link, origin },
      body: new URLSearchParams({ requestId, ...form }),
    });
  }
  async function signedIn(res, userId) {
    assert.equal(location(res).href, next);
    const me = await request('/api/me', { headers: { cookie: cookie(res, 'fixture_session') } });
    assert.equal((await me.json()).user.id, String(userId));
  }

  await t.test('同邮箱没有登录或写绑定，只有原账号密码及明确确认可完成关联', async () => {
    const email = 'owner@example.test';
    const userId = await seed(email);
    const link = await pending(101, email.toUpperCase());
    assert.equal(await accounts.countDocuments(), 0);
    assert.equal(await sessions.countDocuments(), 0);
    const record = await links.findOne({ requestId: link.requestId });
    assert.equal(record.userId, String(userId));
    assert.equal(record.identity.providerAccountId, '101');
    assert.ok(!JSON.stringify(record).includes(link.link.split('=')[1]));
    assert.ok(!JSON.stringify(record).includes(passwordHash));
    assert.equal((await submit(link, { password })).status, 400);
    assert.equal((await submit(link, { action: 'confirm', password, userId: 'other' })).status, 400);
    assert.equal((await submit(link, undefined, 'https://foreign.test')).status, 403);
    assert.equal(error(await submit(link, { action: 'confirm', password: 'wrong' })), 'password');
    assert.equal(await accounts.countDocuments(), 0);
    assert.equal(await sessions.countDocuments(), 0);
    const confirmed = await submit(link);
    assert.equal(confirmed.status, 303);
    await signedIn(confirmed, userId);
    assert.equal(cookie(confirmed, 'github_link'), 'github_link=');
    assert.equal(error(await submit(link)), 'github_link_expired');
    assert.equal(await accounts.countDocuments({ userId, provider: 'github', providerAccountId: '101' }), 1);
    assert.equal(await sessions.countDocuments(), 1);
    assert.equal(await links.countDocuments(), 0);
  });

  await t.test('已有 ID 优先于邮箱，邮箱变化、缺失或邮箱服务故障均不换绑', async () => {
    const email = 'bound@example.test';
    const userId = await seed(email);
    await seed('another@example.test');
    await accounts.insertOne({ userId, provider: 'github', providerAccountId: '201' });
    for (const current of ['another@example.test', null, 'unavailable']) {
      await signedIn(await callback(201, current), userId);
    }
    const conflict = await callback(202, email);
    assert.equal(error(conflict), 'github_link_conflict');
    assert.equal(location(conflict).searchParams.get('next'), next);
    assert.equal(cookie(conflict, 'github_link'), undefined);
    assert.equal(cookie(conflict, 'fixture_session'), undefined);
    assert.equal(await accounts.countDocuments({ userId }), 1);
    await users.updateOne({ _id: userId }, { $set: { status: 'disabled' } });
    assert.equal(error(await callback(201, email)), 'account_disabled');
    assert.equal(await sessions.countDocuments({ userId }), 3);
  });

  await t.test('只有新邮箱且由 GitHub 验证为主邮箱才能创建新用户', async () => {
    const email = 'fresh@example.test';
    const before = await users.countDocuments();
    for (const options of [{ primary: false }, { verified: false }, { verified: 'false' }]) {
      assert.equal(error(await callback(301, email, options)), 'github_no_verified_email');
    }
    assert.equal(error(await callback(301, null)), 'github_no_verified_email');
    assert.equal(error(await callback(null, email)), 'github_exchange_failed');
    assert.equal(await users.countDocuments(), before);
    const res = await callback(301, email);
    const created = await users.findOne({ email });
    assert.match(created.passwordHash, /^!oauth:/);
    assert.equal(created.emailVerified, true);
    await signedIn(res, created._id);
    assert.equal(await accounts.countDocuments({ userId: created._id, providerAccountId: '301' }), 1);
    assert.equal(error(await callback(302, email)), 'github_link_conflict');
    assert.equal(await users.countDocuments(), before + 1);
  });

  await t.test('state 不符、GitHub 拒绝、用户取消、过期及旧标签页均不能提交', async () => {
    const email = 'cancel@example.test';
    const userId = await seed(email);
    assert.equal(error(await callback(401, email, { state: 'other' })), 'github_state_mismatch');
    const denied = await callback(401, email, { cancel: true });
    assert.equal(error(denied), 'github_cancelled');
    assert.equal(cookie(denied, 'github_oauth_state'), 'github_oauth_state=');
    const first = await pending(401, email);
    const second = await pending(402, email);
    assert.equal(error(await submit({ ...first, link: second.link })), 'github_link_expired');
    const cancelled = await submit(second, { action: 'cancel' });
    assert.equal(error(cancelled), 'github_cancelled');
    assert.equal(location(cancelled).searchParams.get('next'), next);
    assert.equal(cookie(cancelled, 'github_link'), 'github_link=');
    assert.equal(error(await submit(second)), 'github_link_expired');
    await links.updateOne({ userId: String(userId) }, { $set: { expiresAt: new Date(0) } });
    assert.equal(error(await submit(first)), 'github_link_expired');
    assert.equal(await accounts.countDocuments({ userId }), 0);
    assert.equal(await sessions.countDocuments({ userId }), 0);
  });

  await t.test('原账号必须有效且已验证，确认时重新核对邮箱、状态和凭据', async () => {
    for (const [change, code] of [
      [{ emailVerified: false }, 'github_email_unverified'],
      [{ status: 'disabled' }, 'account_disabled'],
      [{ passwordHash: '!oauth:fixture' }, 'github_link_conflict'],
      [{ email: 'moved@example.test' }, null],
    ]) {
      const email = Object.keys(change)[0].toLowerCase() + '@example.test';
      const userId = await seed(email);
      const link = await pending(501, email);
      await users.updateOne({ _id: userId }, { $set: change });
      assert.equal(error(await submit(link)), 'github_link_conflict');
      if (code) assert.equal(error(await callback(501, email)), code);
      assert.equal(await accounts.countDocuments({ userId }), 0);
      assert.equal(await sessions.countDocuments({ userId }), 0);
    }
  });

  await t.test('密码失败次数受限，不能修改关联对象或跳到外站', async () => {
    const email = 'attempts@example.test';
    const userId = await seed(email);
    const pendingFirst = await pending(601, email);
    for (let i = 1; i <= 5; i++) {
      const res = await submit(pendingFirst, { action: 'confirm', password: 'wrong' });
      assert.equal(error(res), i === 5 ? 'github_rate_limited' : 'password');
    }
    assert.equal(error(await submit(pendingFirst)), 'github_link_expired');
    assert.equal(await accounts.countDocuments({ userId }), 0);
    const second = await pending(602, email, { next: 'https://outside.test/' });
    assert.equal(location(await submit(second)).href, base + '/');
  });

  await t.test('同一确认并发提交只签发一个会话', async () => {
    const email = 'replay@example.test';
    const userId = await seed(email);
    const pendingLink = await pending(701, email);
    const results = await Promise.all([submit(pendingLink), submit(pendingLink)]);
    assert.equal(results.filter(r => location(r).href === next).length, 1);
    assert.equal(results.filter(r => error(r) === 'github_link_expired').length, 1);
    assert.equal(await accounts.countDocuments({ userId }), 1);
    assert.equal(await sessions.countDocuments({ userId }), 1);
  });

  await t.test('同一请求的取消与确认同时到达时只能有一方成功', async () => {
    const email = 'cancel-race@example.test';
    const userId = await seed(email);
    const request = await pending(702, email);
    const [confirm, cancel] = await Promise.all([submit(request), submit(request, { action: 'cancel' })]);
    const linked = location(confirm).href === next;
    assert.equal(error(cancel), linked ? 'github_link_expired' : 'github_cancelled');
    if (!linked) assert.equal(error(confirm), 'github_link_expired');
    assert.equal(await accounts.countDocuments({ userId }), Number(linked));
    assert.equal(await sessions.countDocuments({ userId }), Number(linked));
    assert.equal(await links.countDocuments({ userId: String(userId) }), 0);
  });

  await t.test('同一原账号并发确认两个不同 ID，只能绑定一个', async () => {
    const email = 'parallel@example.test';
    const userId = await seed(email);
    const a = await pending(801, email);
    const b = await pending(802, email);
    const results = await Promise.all([submit(a), submit(b)]);
    assert.equal(results.filter(r => location(r).href === next).length, 1);
    assert.equal(results.filter(r => error(r) === 'github_link_conflict').length, 1);
    assert.equal(await accounts.countDocuments({ userId }), 1);
    assert.equal(await sessions.countDocuments({ userId }), 1);
  });

  await t.test('确认期间 GitHub ID 已归属另一账号，不覆盖或切换到另一账号', async () => {
    const email = 'late@example.test';
    const userId = await seed(email);
    const other = await seed('other@example.test');
    const link = await pending(901, email);
    await accounts.insertOne({ userId: other, provider: 'github', providerAccountId: '901' });
    const res = await submit(link);
    assert.equal(error(res), 'github_link_conflict');
    assert.equal(cookie(res, 'fixture_session'), undefined);
    assert.equal(await accounts.countDocuments({ userId }), 0);
    assert.equal(await accounts.countDocuments({ userId: other, providerAccountId: '901' }), 1);
    assert.equal(error(await submit(link)), 'github_link_expired');
  });

  await t.test('并发首次注册同邮箱不同 ID 不合并，同 ID 不产生孤立用户', async () => {
    const email = 'race@example.test';
    const results = await Promise.all([callback(1001, email), callback(1002, email)]);
    assert.equal(results.filter(r => location(r).href === next).length, 1);
    assert.equal(results.filter(r => error(r) === 'github_link_conflict').length, 1);
    const user = await users.findOne({ email });
    assert.equal(await accounts.countDocuments({ userId: user._id }), 1);
    assert.equal(await sessions.countDocuments({ userId: user._id }), 1);
    const emails = ['left@example.test', 'right@example.test'];
    await Promise.all(emails.map(address => callback(1003, address)));
    assert.equal(await users.countDocuments({ email: { $in: emails } }), 1);
    assert.equal(await accounts.countDocuments({ providerAccountId: '1003' }), 1);
  });
});
