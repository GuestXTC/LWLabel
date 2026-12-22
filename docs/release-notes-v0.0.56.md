# LWLabel 0.0.56（0.56）

## 修复：画布就地编辑框宽度不对

- 双击画布文字进入就地编辑时，编辑框不再用「字符数 × 0.78em」估算宽度，也不再限制为 520px。
- 改为使用与文字绘制一致的实际字体进行画布测量，中文、宽字符、长备注会按真实宽度完整展开，编辑框覆盖整段文字，不再出现后半段文字露在编辑框外、看似被截断的问题。
- 同步考虑 `^FP` / 设备字体的字符间距，编辑时文字排版与画布保持一致。

## 测试

- `InlineTextEditor` 新增长中文内容编辑框宽度回归测试，验证宽度会随内容增长并超过旧的 520px 上限。
- `InlineTextEditor` 单元测试、`tsc -b --noEmit`、`eslint . --max-warnings 0` 与前端构建通过。

## 产物

| 文件 | 大小 | SHA-256 |
| --- | --- | --- |
| `LWLabel_0.0.56_x64-setup.exe` | 51,361,705 字节 | `e44307111a47b0bba62927fef87b039e5b9466bc376ba523e527af420b1d8766` |
| `LWLabel_0.0.56-portable.exe` | 13,270,016 字节 | `0cf601e19c7f0713ec9688ad1b21efbb98aa1fe73db96216c53e14ea5774f2d4` |
| `LWLabel_0.0.56_aarch64.dmg` | 71,826,976 字节 | `4d80d0d06efefcb7b10da577b16cb4d20f520bee27c7fdaf9d3f403f67e4ae3a` |
| `LWLabel_0.0.56_x64.dmg` | 74,570,896 字节 | `e7f7b21eacb35311119d99ecb3e85c013e39d6a55ace4ef74e6d3adc6f6e1823` |
| `LWLabel_0.0.56_amd64.AppImage` | 149,473,784 字节 | `2e001e2597d51616e49cf1590f57d4fff1c2a683f3cb08c8b904efe99471bd9a` |
| `LWLabel_0.0.56_amd64.deb` | 77,009,198 字节 | `562b78718d27c576afda2b5991332f29a3c7720c05eea588e1f739f0746509ea` |
| `LWLabel-0.0.56-1.x86_64.rpm` | 77,012,540 字节 | `250b29bf54a4a98c3cbc8f8276272bf8b1d196707e4c86301ff0c94534568d85` |
| `latest.json` | Tauri 更新清单 | — |

## 升级

```powershell
.\LWLabel_0.0.56_x64-setup.exe /S
```

macOS 安装包为 ad-hoc 签名、未公证，首次打开请右键 → 打开；Linux 可使用 AppImage 直接运行，或用 `.deb` / `.rpm` 安装。

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy