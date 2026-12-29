# 登录门 · zmzai.cloud

`auth.zmzai.cloud` 是 ZMZ AI 产品线的单点登录服务。

它复用 ZMZAI 账号体系的用户、session 和 cookie 规则，让 `zmzai.cloud`、`m.zmzai.cloud`、`z.zmzai.cloud`、`a.zmzai.cloud` 等子站共享同一套登录态。

## 职责

- 提供邮箱密码登录；
- 提供 GitHub OAuth 登录；
- 写入和清理跨子域 session cookie；
- 根据 `next` 参数把用户带回来源子站；
- 展示已登录用户和可进入的子站入口；
- 复用 `@zmzai/db` 的 User / Session / Account schema。

## 当前边界

- 注册入口由 Auth 的 `/register` 提供。
- 账号禁用、角色和 session schema 以共享数据库模型为准；
- 这是 ZMZ AI 内部 SSO，不是通用身份平台。

## GitHub 登录与关联

```text
GitHub ID 已绑定 ──────────────────→ 按原绑定登录
新 ID → 已验证主邮箱 ┬─ 新邮箱 ────→ 同时创建用户和绑定
                    └─ 已有邮箱 ┬─ 已绑其他 GitHub → 保留原绑定，提示用原账号登录
                                └─ 已验证的密码账号 → 核对两个账号 → 输入原密码并确认 → 关联并登录
```

已绑定 ID 登录无需 GitHub 邮箱接口。新 ID 缺少已验证主邮箱时，先到 GitHub 验证。原 ZMZAI 邮箱尚未验证时，先完成注册邮件验证。已绑定其他 GitHub 的账号可以切回原 GitHub 登录，或使用已有的 ZMZAI 密码登录。需要独立账号时可换用其他已验证且未注册的主邮箱。

Auth 在 `githublinkrequests` 中暂存关联请求，5 分钟过期，每次请求最多验证 5 次密码。取消或超时后可以从登录页重试。只有原账号验证通过并确认后才写入绑定并签发统一登录会话。首次注册和关联写入使用 MongoDB 事务，需要支持事务的副本集或分片集群、共享模型的唯一索引及临时集合的 TTL 索引创建权限。已有 User、Account 和 Session 无需迁移。

## 目录

| 路径 | 说明 |
| --- | --- |
| `app/login/page.tsx` | 登录页，支持邮箱密码和 GitHub 登录 |
| `app/page.tsx` | 已登录后的子站入口 |
| `app/logout-button.tsx` | 退出登录 |
| `providers/auth/github.ts` | GitHub OAuth 和身份匹配 |
| `app/link-github/page.tsx` | 核对账号、验证原密码和取消关联 |
| `providers/auth/github-link.ts` | 一次性关联请求和并发写入检查 |
| `providers/auth/session.ts` | session 读取、校验和写入 |
| `providers/auth/redirect.ts` | 登录后跳转边界 |
| `config/env.ts` | 服务端环境变量校验 |

## ZMZAI Code 产物分享

ZMZAI Code 产物分享使用 `/api/code/artifacts`。桌面端使用自己的 ZMZAI 会话上传单文件快照，接收页位于 `https://code.zmzai.cloud/liveshare/` 并使用浏览器登录态读取。文件保存在共享 MongoDB 的独立集合中，访问有效期为 7 天。

## 本地运行

```bash
pnpm install
pnpm dev
```

默认端口是 `3001`：

```bash
pnpm start
```

常用检查：

```bash
pnpm typecheck
```

### 隔离回归

本机需有 Node.js 22 或更新版本及可执行的 `mongod`。安装依赖后运行以下命令。

```bash
node --test tests/github.test.mjs
```

测试在临时目录启动只监听回环地址的 Auth、GitHub 模拟接口和单节点 MongoDB 副本集，使用随机端口、假账号和临时密钥。覆盖原绑定、邮箱接口故障、同邮箱确认、冲突、拒绝、取消、过期、重放和并发。测试不读取项目的 `.env.local`，不访问真实 GitHub，未覆盖线上域名与跨子域 Cookie 配置。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `APP_URL` | `http://localhost:3001` | 当前 auth 服务地址 |
| `MONGODB_URI` | 无 | 与 ZMZAI 账号体系共用的 MongoDB |
| `AUTH_SECRET` | 无 | 必须与 ZMZAI 一致，用于 session token hash |
| `SESSION_COOKIE_NAME` | `muzhi_session` | 登录态 cookie 名称 |
| `SESSION_COOKIE_DOMAIN` | 空 | 多子域共享登录时使用 |
| `SESSION_TTL_DAYS` | `30` | session 有效天数 |
| `GITHUB_CLIENT_ID` | 无 | GitHub OAuth App client id |
| `GITHUB_CLIENT_SECRET` | 无 | GitHub OAuth App secret |

## 相关仓库

- [`zmzai-db`](https://github.com/zmzai-cloud/zmzai-db)：User、Session、Account schema 的唯一来源；
- [`blog`](https://github.com/Ulanxx/blog) 提供课程和会员服务，使用统一账号登录。
- [`zmzai-cloud`](https://github.com/zmzai-cloud/zmzai-cloud)：产品矩阵主站。

Apache-2.0 · ZMZAI
