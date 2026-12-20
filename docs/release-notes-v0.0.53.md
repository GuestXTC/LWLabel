# LWLabel 0.0.53（0.53）

## 修复 GitHub Actions 格式检查失败

- `src-tauri/src/mcp.rs` 的 `cargo fmt` 差异已修正，Rust 格式检查通过，后续推送 `src-tauri/**` 时不再因 `fmt` 任务失败。

## 加固云端模板上传：只存规范化标签数据

此前上传接口虽然会校验标签设计，但设计对象 `props` 中未知字段、页面/对象顶层扩展字段、`_gfaCache` 缓存以及伪造的 `rawGf` 内容仍可能被原样写入云端，成为任意数据的存储通道。

- **统一规范化入口**：新增核心 `canonicalCloudTemplateDesign` / `canonicalCloudTemplateDesignFromText`，前端上传与服务端保存共用同一套校验与规范化逻辑。
- **字段白名单**：按当前对象注册表重建设计，丢弃未知对象类型、未知对象属性、页面或对象上的额外字段，并移除可再生的 `_gfaCache` 渲染缓存。
- **图形数据校验**：`rawGf` 必须满足 `^GF` 安全传输规则，且 ASCII hex 负载只允许十六进制字符；伪造或夹带脚本/可执行内容的图形数据会被拒绝。
- **文件边界**：拒绝 NUL/二进制内容、裸 ZPL、任意 JSON、重复对象 ID、未知对象类型；云端模板设计与上传文件上限 4 MB（UTF-8 字节），本地模板在浏览器读取和列表阶段也增加 20 MB 上限。
- **服务端兜底**：创建模板与追加版本都会把 `designFile` 归一化为规范设计后再入库，直接调用 API 也无法把扩展字段或缓存塞进云端模板；非法请求返回 400。
- **提示更新**：三地语言的上传失败提示补充 4 MB 大小限制说明。

## 回归测试

- `packages/core/src/lib/cloudTemplateDesign.test.ts`：覆盖载荷字段剥离、`_gfaCache` 清理、合法/伪造 `rawGf`、未知对象类型、重复 ID、二进制与超限设计。
- `packages/server/src/appTemplates.test.ts`：覆盖创建模板与追加版本后服务端只保存规范设计，确认构造的载荷字段不会入库。
- 全量 `pnpm test`：560 个测试文件、8227 项通过、1 项跳过；`pnpm lint`、`pnpm build`、`cargo fmt --all -- --check` 通过。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.53_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.53-portable.exe` | 便携版主程序，Windows x64 |

## 升级

```powershell
.\LWLabel_0.0.53_x64-setup.exe /S
```

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy