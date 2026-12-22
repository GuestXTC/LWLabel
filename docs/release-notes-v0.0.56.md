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
| `latest.json` | Tauri 更新清单 | — |

## 升级

```powershell
.\LWLabel_0.0.56_x64-setup.exe /S
```

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy