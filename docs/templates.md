# 模板库使用与接口（v0.11）

模板库把「设计文件 + 版本历史」放在服务端，桌面端只做设计和取用。一个模板由名称、文件夹、尺寸和一条版本链组成；版本只增不改，回滚也是**追加一个新版本**指向旧内容。

## 1. 数据与状态

| 字段 | 说明 |
| --- | --- |
| `id` | 服务端生成的模板 id |
| `name` / `folder` | 名称与文件夹（`/箱贴` 这种路径式字符串） |
| `widthMm` / `heightMm` / `dpi` | 取自首版设计文件的标签尺寸 |
| `status` | `draft` → `approved`；`DELETE` 归档后不再出现在列表 |
| `currentVersion` | 当前 head 版本号，从 1 开始 |

版本行：`version`、`note`、`author`、`sha256`（设计文件内容摘要）、`createdAt`。`sha256` 相同表示内容逐字节一致，回滚校验就靠它。

## 2. 接口

前缀 `/api/v1`，全部需要 `Authorization: Bearer <token>`。

| 方法 | 路径 | 请求体 | 返回 |
| --- | --- | --- | --- |
| GET | `/templates?q=&folder=` | — | `{ templates: [...] }`，新的在前，归档的隐藏 |
| POST | `/templates` | `{ name, folder?, designFile, note?, author? }` | 模板（`currentVersion=1`） |
| GET | `/templates/{id}` | — | `{ template, current }`，`current` 带 `designFile` |
| PATCH | `/templates/{id}` | `{ name?, folder?, status? }` | 模板 |
| DELETE | `/templates/{id}` | — | 归档 |
| GET | `/templates/{id}/versions` | — | `{ versions: [...] }`（不含正文） |
| POST | `/templates/{id}/versions` | `{ designFile, note?, author? }` | 新版本行 |
| GET | `/templates/{id}/versions/{version}` | — | 版本行 + `designFile` |
| POST | `/templates/{id}/rollback/{version}` | — | 新版本行（note 形如 `rollback of v1`） |
| POST | `/templates/{id}/publish` | — | 模板（`status=approved`） |

请求体是严格对象：多一个未知字段就 400，不会被静默忽略。

## 3. 桌面端

- 服务器地址：**设置 → 应用 → 我的服务器**。填 `主机:端口` 即可（自动补 `/api/v1`），令牌填同处或打印机设置里；地址只存本机（随会话持久化），令牌进系统凭据库。换服务器不用重新安装。
- 入口：菜单「模板库」→ 抽屉面板。左侧列表（搜索框按名称/文件夹过滤），右侧当前模板的版本列表与正文信息。
- 上传：选择本地 `.zpl` / `.prn` 设计文件，客户端解析成设计文件后 `POST /templates`；未设置服务器时面板提示「未设置服务器」，只能本地打开，不报错。
- 版本：选中模板后可见版本链；点某一版「回滚」= 调 rollback，链尾多一版；「发布」把状态改成 approved。
- 打印：输出对话框按当前设计生成 ZPL，不受模板库影响（模板是取用来源，不是打印前提）。

## 4. 常见操作

```bash
# 建模板（designFile 为设计文件 JSON）
curl -X POST http://127.0.0.1:8811/api/v1/templates \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"name":"箱贴 A","folder":"/箱贴","designFile":{...}}'

# 回滚到 v1
curl -X POST http://127.0.0.1:8811/api/v1/templates/$ID/rollback/1 \
  -H "Authorization: Bearer $TOKEN"
```

## 5. 排查

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 400 且提示未知字段 | 请求体带了多余键 | 按上表字段裁剪 |
| 409 | 模板已归档还追加版本 | 先 PATCH 改回 `draft` |
| 面板显示「未设置服务器」 | 本机没有设置地址，构建也没带默认地址 | 设置 → 应用 → 我的服务器 里填地址和令牌 |
| 测试连接报 CORS / 无响应 | 服务器太旧，未放开桌面 WebView 的源 | 升级服务器；或给 `LWLABEL_CORS_ORIGINS` 加 `http://tauri.localhost` |
| 回滚后内容不符 | 客户端缓存了旧设计 | 重新 `GET /templates/{id}` 取正文 |

回归用例：`packages/server/src/regression.v011.test.ts` 的「M1 模板闭环」两例。
