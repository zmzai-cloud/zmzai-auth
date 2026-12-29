import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';

const root = fileURLToPath(new URL('../../', import.meta.url));
const host = '127.0.0.1';

async function freePort() {
  const server = createServer().listen(0, host);
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

// 只有临时副本使用回环地址。生产代码没有测试开关，不读取工作区的 .env 文件。
async function mockGithub(t, dir) {
  const server = createServer(async (req, res) => {
    const reply = data => res.end(JSON.stringify(data));
    if (req.url === '/login/oauth/access_token') {
      let body = '';
      for await (const chunk of req) body += chunk;
      return reply({ access_token: JSON.parse(body).code });
    }
    const token = req.headers.authorization.slice(7);
    const { id, email, primary = true, verified = true } =
      JSON.parse(Buffer.from(token, 'base64url').toString());
    if (req.url === '/user') {
      return reply({ id, login: 'fixture-' + id, name: null, avatar_url: null });
    }
    if (email === 'unavailable') res.statusCode = 503;
    reply([{ email, primary, verified }]);
  }).listen(0, host);
  await once(server, 'listening');
  t.after(() => server.close());
  const file = join(dir, 'providers/auth/github.ts');
  const source = await readFile(file, 'utf8');
  const local = 'http://' + host + ':' + server.address().port;
  const fixture = source.replaceAll('https://github.com/', local + '/')
    .replaceAll('https://api.github.com/', local + '/');
  assert.doesNotMatch(fixture, /https?:\/\/[^/]*github\.com/);
  await writeFile(file, fixture);
}

export async function githubServer(t) {
  const tmp = await mkdtemp(join(tmpdir(), 'auth-github-'));
  const dir = join(tmp, 'auth');
  await mkdir(dir);
  const env = { PATH: process.env.PATH, HOME: tmp, TMPDIR: tmp, NODE_ENV: 'test' };
  const children = [];
  let client;
  t.after(async () => {
    await client?.close();
    for (const child of children.reverse()) {
      if (child.exitCode !== null || child.signalCode !== null || !child.pid) continue;
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
    await rm(tmp, { recursive: true, force: true });
  });

  async function start(command, args, ready) {
    const child = spawn(command, args, { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
    children.push(child);
    let log = '';
    child.stdout.on('data', chunk => { log += chunk; });
    child.stderr.on('data', chunk => { log += chunk; });
    child.on('error', error => { log += error.message; });
    for (let i = 0; i < 300 && child.exitCode === null && child.pid; i++) {
      if (ready.test(log)) return;
      await delay(100);
    }
    assert.fail(log.slice(-2000));
  }

  // 只连接本次启动并报告就绪的进程，新建单节点副本集以覆盖真实事务并发。
  await mkdir(join(tmp, 'mongo'));
  const port = await freePort();
  await start('mongod', ['--dbpath', join(tmp, 'mongo'), '--replSet', 'authFixture',
    '--port', String(port), '--bind_ip', host, '--nounixsocket', '--oplogSize', '50',
    '--wiredTigerCacheSizeGB', '0.25'], /Waiting for connections/);
  const uri = 'mongodb://' + host + ':' + port + '/auth_fixture';
  client = await mongoose.mongo.MongoClient.connect(uri + '?directConnection=true');
  const admin = client.db('admin');
  await admin.command({ replSetInitiate: {
    _id: 'authFixture', members: [{ _id: 0, host: host + ':' + port }],
  } });
  for (let i = 0; i < 100; i++) {
    if ((await admin.command({ hello: 1 })).isWritablePrimary) break;
    await delay(100);
  }
  assert.ok((await admin.command({ hello: 1 })).isWritablePrimary);

  for (const path of ['app', 'config', 'lib', 'providers', 'next.config.ts',
    'postcss.config.mjs', 'tsconfig.json', 'package.json']) {
    await cp(join(root, path), join(dir, path), { recursive: true });
  }
  await symlink(join(root, 'node_modules'), join(dir, 'node_modules'));
  await mockGithub(t, dir);
  const appPort = await freePort();
  const base = 'http://' + host + ':' + appPort;
  Object.assign(env, {
    APP_URL: base, MONGODB_URI: uri + '?replicaSet=authFixture',
    AUTH_SECRET: randomBytes(32).toString('hex'), SESSION_COOKIE_NAME: 'fixture_session',
    GITHUB_CLIENT_ID: 'fixture', GITHUB_CLIENT_SECRET: 'fixture', EMAIL_PROVIDER: 'console',
    NEXT_TELEMETRY_DISABLED: '1', RAYON_NUM_THREADS: '2', UV_THREADPOOL_SIZE: '2',
  });
  await start(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'dev',
    '-H', host, '-p', String(appPort)], /Ready in/);
  return { base, db: client.db() };
}
