# LWLabel 0.0.27（0.27）

## 变更内容

- **精简内置字体**：移除 8 个内置字体文件与对应下拉项：
  - 思源黑体 Thin / Light / DemiLight / Regular（保留 Medium / Bold / Black）
  - 未来荧黑 Light / Regular（保留 Medium / Bold）
  - 得意黑
  - 霞鹜文楷
- **内置字体展示名改为英文族名**（有英文名的一律用英文名）：
  - Noto Sans SC Medium / Bold / Black
  - Noto Serif SC Regular / Medium / SemiBold / Bold
  - Glow Sans SC Medium / Bold
  - Sarasa Mono SC / Sarasa Mono SC Bold
  - Resource Han Rounded CN Regular / Bold
  - LXGW Neo XiHei Regular
  - Zhuque Fangsong Regular
  - ZCOOL QingKe HuangYou
- 同步清理 `NOTICE.txt` 中已移除字体的条目，并更新字体展示名单元测试。

## 兼容性

- `.lw` / `.xtc` 文件格式、AI 配置与凭据沿用 0.0.26，无迁移步骤。若旧文档引用了已移除的内置字体文件，会按现有回退逻辑使用默认字体。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.27_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.27_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.27_x64-setup.exe /S
```

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.