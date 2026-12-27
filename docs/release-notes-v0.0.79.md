# v0.0.79 — P2-4 企业 SSO（OIDC / LDAP）与会话凭据

## 新增

- **OIDC 单点登录**：支持授权码 + PKCE 流程，自动读取 `.well-known/openid-configuration`，校验 id_token 的 RS256/HS256 签名、`iss`、`aud`、`exp` 与 `nonce`；一次性 `state` 10 分钟过期，防止重放与 CSRF。支持从 id_token 或 access token 读取组声明（默认 `groups`）。
- **LDAP / Active Directory 登录**：纯 Node 实现的最小 BER 编解码，支持 `ldap://` 与 `ldaps://`；服务账号绑定后按用户过滤器检索，再以用户 DN 绑定验证口令；也支持 `userDnTemplate` 直接绑定。用户名中的 `* ( ) \` 等字符按 RFC 4515 转义，空口令直接拒绝（避免匿名绑定绕过）。
- **组 → 角色映射**：LDAP `memberOf` 或 OIDC 组声明按映射表匹配（支持组名或完整 DN），命中多个组时取权限最高角色，未命中回落默认角色（默认 `viewer`）。
- **数据库会话**：schema v8 新增 `auth_sessions` 表，会话令牌为 256 位随机串、仅存 SHA-256 摘要；支持 `Authorization: Bearer` 与 HttpOnly / SameSite=Lax `lwlabel_session` Cookie；可配置会话时长（默认 480 分钟），支持过期校验、单会话注销、管理员查看与吊销任意会话。
- **登录事件审计**：`auth.login.success`、`auth.login.failure`、`auth.logout`、`auth.session.revoke` 写入防篡改审计链，记录提供方、组信息与失败原因，不记录口令或令牌。
- **登录失败限速**：按客户端 IP 限制 5 分钟内最多 10 次失败，超出返回 `429` 与 `Retry-After`。
- **关闭本地静态凭据**：`LWLABEL_AUTH_DISABLE_LOCAL=1` 时禁用 `LWLABEL_TOKEN` / `LWLABEL_READONLY_TOKEN` / 角色令牌，仅保留 SSO 会话与带作用域、可过期、可轮换的 API Token。

## 服务端路由

- 公开：`GET /api/v1/auth/providers`、`POST /api/v1/auth/login/ldap`、`GET /api/v1/auth/oidc/login`（`?format=json` 返回授权地址）、`GET /api/v1/auth/oidc/callback`
- 已认证：`GET /api/v1/auth/me`、`POST /api/v1/auth/logout`
- 管理：`GET /api/v1/auth/sessions`、`DELETE /api/v1/auth/sessions/{id}`
- CORS 增加 `credentials` 支持，便于浏览器携带会话 Cookie。

## 配置

`packages/server/README.md`（同步至镜像说明 `.github/release/server-README.md`）新增「Enterprise SSO」一节，列出全部 `LWLABEL_LDAP_*`、`LWLABEL_OIDC_*`、`LWLABEL_AUTH_DISABLE_LOCAL` 与 `LWLABEL_SESSION_TTL_MINUTES` 变量及示例。

## 验证

- 全量 `pnpm test`：598 个测试文件、8503 passed / 1 skipped；`tsc -b`、`typecheck:test`、`lint`、`build`、`licenses:check`、`attribution:check` 全部通过。
- 新增 `packages/server/src/sso.test.ts`（17 个测试）：组角色映射、LDAP 过滤器编码、假 LDAP 服务上的服务绑定/检索/用户绑定、口令错误与空口令拒绝、过滤器注入转义、直接 DN 模板绑定、会话创建/过期/吊销、OIDC 发现/PKCE/RS256 验签/角色映射/重放拒绝/错误 nonce 拒绝、环境变量解析，以及 HTTP 路由的登录、Cookie 与 Bearer 认证、审计、失败限速、本地令牌关闭与会话吊销。