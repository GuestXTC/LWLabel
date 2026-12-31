# LWLabel v1.1.8 发布说明

本次为 **上手体验与国内下载体验版本**：国内用户可直接从官网和 Gitee 下载安装包，应用内更新优先走国内源；桌面端首次使用新增打印机设置向导，选打印机、认机型、套纸张预设、打测试页一气呵成。不修改标签文件格式与打印协议。

## 新增与改进

### 国内直下镜像与更新源

- 官网 `lwlabel.cn` 新增 `/downloads/` 下载目录，提供 Windows 安装包 `LWLabel_1.1.8_x64-setup.exe`、签名文件 `.sig` 与更新清单 `latest.json`，国内下载无需绕行 GitHub。
- Gitee 仓库发布 `v1.1.8` 发行版，附件同步提供 Windows 安装包、`.sig` 与 `latest.json`，作为国内备用下载与更新源。
- 应用内更新端点调整为**先请求 `https://lwlabel.cn/downloads/latest.json`**，国内源不可达时自动回退到 GitHub Releases 的 `latest.json`。
- `scripts/make-latest-json.mjs` 支持传入下载基址，生成国内清单时把 Windows 安装包地址指向 `https://lwlabel.cn/downloads/`。

### 首启打印机设置向导

- 桌面端首次启动（或升级后尚未配置本地打印机）时自动弹出三步向导：
  1. **选择打印机**：列出本机打印队列并默认选中第一个，显示已保存的打印覆盖提示。
  2. **确认机型与标签纸**：自动匹配机型配置（如启锐 QR-588 识别为 TSPL / 203 dpi / 72 mm 最大纸宽），未匹配队列走系统打印通道；内置 50×40、100×70、50×30、100×60 mm 四种常用标签纸预设，也可自定义 10–300 mm 的宽高，超出机型最大纸宽时给出提示。
  3. **测试页预览与打印**：实时预览测试页，一键打印确认出纸；完成后默认按所选尺寸新建空白标签（可取消勾选），也可一键跳到完整打印设置。
- 跳过或完成向导后记录 `printerSetupDone`，不再重复弹出；欢迎页顶部新增“先配置打印机并打印测试页”主入口，打印设置页的打印方式标题旁新增“打印机快速设置”按钮，可随时重新打开向导。
- 向导文案提供简体中文、繁体中文与英文，其余语言回退英文。

## 回归测试

- 新增 `printerSetupPresets.test.ts`：校验纸张预设匹配、尺寸解析与取整、dpi 到 dpmm 换算。
- 新增 `PrinterSetupWizard.test.tsx`：覆盖机型自动识别、跳过并记住选择、套用预设打印测试页并新建标签、超宽警告与发送失败提示、无本机打印机时的引导。
- 更新 `WelcomeCard.test.tsx` 与 `labelStore.tripwire.test.ts`：校验新增打印机设置入口与 `printerSetupDone` 持久化字段。

## 验证结果

- `tsc -p tsconfig.test.json --noEmit`：通过。
- 改动文件 ESLint `--max-warnings 0`：通过。
- 向导、欢迎页、打印目标页与持久化键回归测试全部通过。

## 已知边界

- 向导自动弹出仅在桌面端生效；Web 版仍使用网络/系统打印方式，不弹出本地打印机向导。
- 国内镜像由 `lwlabel.cn` 提供静态文件，镜像的 `latest.json` 需随新版本同步更新；若未及时更新，请以 GitHub Releases 为准。
