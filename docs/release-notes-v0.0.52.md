# LWLabel 0.0.52（0.52）

## 收紧本地模板上传校验

修复「本地模板上传到云端模板」校验过宽的问题：此前只要文件是 JSON 就可能被当作设计文件上传，任意 JSON 或缺少标签信息的内容也能进入上传流程。

- **格式校验**：只接受 `.lw` / `.json` 本地模板；上传前按 LWLabel 设计文件 schema 完整解析和校验，并统一转换为当前 schema 版本。
- **标签校验**：必须是真正的标签设计，`label.widthMm`、`label.heightMm`、`label.dpmm` 均为正数，至少包含一个页面，并通过页面数量、对象总数和分组嵌套深度限制检查。
- **明确拒绝**：任意 JSON（即使包含 `label` 字段）、损坏 JSON、裸 ZPL、旧版 `.ddl` / `.xtc` 内容、空页面设计或标签尺寸非法的内容都会在本地被拒绝并提示原因，不会调用上传接口。
- **服务端兜底**：云端 API 的创建模板（`POST /templates`）和追加版本（`POST /templates/{id}/versions`）同样校验 `designFile` 是否为有效标签设计，非法请求返回 400，旧客户端或直接调用 API 也不能上传任意内容。
- **兼容性**：读取云端已有版本仍使用宽松的响应 schema，不会影响历史云端模板的查看与读取。

## 回归测试

- `src/lib/templateImport.test.ts`：覆盖合法设计上传、旧 schema 升级、任意 JSON 拒绝、非法尺寸/密度/空页面拒绝、裸 ZPL 与损坏 JSON 拒绝。
- `LocalTemplatePanel.test.tsx`：覆盖非法 `label` JSON 不会触发云端创建请求。
- `packages/server/src/appTemplates.test.ts`：覆盖创建模板和追加版本对非标签设计、空页面、零宽度、零密度返回 400。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.52_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.52-portable.exe` | 便携版主程序，Windows x64 |

## 升级

```powershell
.\LWLabel_0.0.52_x64-setup.exe /S
```

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy