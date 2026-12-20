# LWLabel 0.0.50（0.50）

## 修复桌面端无法连接公网服务器

- **问题**：设置页填写 `https://lwlabel.cn` 后仍提示「连不上：unreachable」。原因是桌面端 Tauri 的系统内容安全策略（CSP）中 `connect-src` 只允许本地 `127.0.0.1` / `ipc`，WebView 拦截了所有发往公网或局域网服务器的请求；网页版和服务端接口本身正常。
- **修复**：在 `src-tauri/tauri.conf.json` 的 `csp` 与 `devCsp` 中放开 `http:` / `https:`，保留 `ipc:` 与 `http://ipc.localhost`，与网页版设计器的 CSP 策略一致。现在「我的服务器」可以正常连接 `https://lwlabel.cn`，也可以连接局域网自建服务和打印机地址。
- **回归测试**：`src/test/desktopCsp.test.ts` 新增断言，锁定 `csp` 与 `devCsp` 的 `connect-src` 必须包含 `http:`、`https:`、`ipc:`。

## 兼容性

- 仅调整桌面端 WebView 网络访问策略，不改变界面布局、文档格式、`.lw` / `.prn` / `.xtc` 文件、ZPL 输出和服务端 API。
- PC 桌面端原有三栏布局、鼠标交互、快捷键、右键菜单及打印 / 导出流程保持不变。
- `v0.0.2` 审核样本 Release 保持不动。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.50_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.50-portable.exe` | 便携版主程序，Windows x64 |

## 升级

```powershell
.\LWLabel_0.0.50_x64-setup.exe /S
```

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy