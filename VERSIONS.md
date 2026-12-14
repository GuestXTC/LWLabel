# LWLabel · 版本索引

本仓库存放源码；Windows x64 安装包使用 NSIS，静默安装参数为 `/S`。

## 下载

| 渠道 | 地址 |
| --- | --- |
| GitHub Releases | <https://github.com/GuestXTC/LWLabel/releases/latest> |
| 当前版本直链 | <https://github.com/GuestXTC/LWLabel/releases/download/v0.0.1/LWLabel_0.0.1_x64-setup.exe> |
| Gitee 仓库 | <https://gitee.com/GuestXTC/LWLabel> |

## 当前版本

| 版本 | 安装包 | 主要变更 |
| --- | --- | --- |
| 0.0.1（0.01） | `LWLabel_0.0.1_x64-setup.exe` | 全新品牌 LWLabel；版本重置；37 种界面语言同步改名；保留 0.12.46 的全部打印与导入修复；修复重复启动时第二实例闪退（`0xC0000409`） |

## 安装

```powershell
# 覆盖升级，静默安装
.\LWLabel_0.0.1_x64-setup.exe /S
```

首次运行若被 SmartScreen 拦截，点「更多信息 → 仍要运行」（安装包未做代码签名）。

## 源码

根目录即完整源码树（Tauri 2 + React + Rust，pnpm workspace）：

```bash
pnpm install
pnpm dev                            # 开发
pnpm tauri build --bundles nsis     # 出安装包
```

环境：Node 20+、pnpm 9+、Rust stable。
