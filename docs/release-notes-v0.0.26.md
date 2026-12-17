# LWLabel 0.0.26（0.26）

## 变更内容

- **新增 4 款内置中文字体**（全部可免费商用、允许随软件再分发）：
  - 资源圆体 Regular / Bold（SIL OFL 1.1）——圆润黑体，适合食品、日化、儿童标签
  - 霞鹜新晰黑 Regular（IPA Font License 1.0）——干净现代黑体，适合工业标签正文与小字
  - 朱雀仿宋 Regular（SIL OFL 1.1）——仿宋气质，适合茶叶、文创、传统产品
  - 站酷庆科黄油体（SIL OFL 1.1）——粗圆标题字，适合促销、零食等大标题
- 新字体与原有内置字体保持一致：按 ASCII + 常用标点 + GB2312 全部汉字子集化，统一 TrueType(glyf) 轮廓，可直接用于画布与 ZPL `~DY` 上传。
- `resources/fonts` 新增 `OFL.txt` 与 `LICENSE-IPA-LXGWNeoXiHei.txt` 完整授权文本，`NOTICE.txt` 补充四款字体的作者、许可与来源。
- 字体下拉内置分组追加：资源圆体 Regular、资源圆体 Bold、霞鹜新晰黑 Regular、朱雀仿宋 Regular、站酷庆科黄油体。

## 兼容性

- `.lw` / `.xtc` 文件格式、AI 配置与凭据沿用 0.0.25，无迁移步骤。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.26_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.26_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.26_x64-setup.exe /S
```

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.