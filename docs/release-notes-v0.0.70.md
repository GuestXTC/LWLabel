# LWLabel 0.0.70（0.70）

把 0.0.69 发布说明中列为“本轮未实现”的 8 项逐项落地，并补齐回归测试。

## 本轮实现

- **条码 X 维 mm / mil 专用 UI**：1D 与 2D 条码属性面板的 X 维支持 `dots / mm / mil` 分段切换；内部仍以整数 dots 存储，换算按当前标签 dpmm 进行并限制在安全范围内，失焦回显规范值；包含 `microPdfModuleWidth` 第二字段。
- **反白 / 深色背景条码颜色警告**：预检新增 `barcodeReverseContrast` 警告；当标签启用底色且底色为深色时，对 `^B*` 条码对象给出反白/深色警告，并在条码属性面板内联提示。
- **HRI 独立控制**：1D 条码新增“独立 HRI”（不发固件 HRI，改用独立 `^A0` 文本字段）、“显示原始值/编码值”、“HRI 显示校验位”、“独立字体高度”；画布预览同步使用独立字体高度。
- **QR 码 / DataMatrix 中文 ECI**：新增 UTF-8 ECI 选项（`^CI28`），默认开启并保持头部原有行为；关闭时在字段前后显式切换 `^CI0` / `^CI28`，旋转 QR 的 GFA 路径保持原行为。
- **时钟逐张实时刷新与节假日规则 UI**：打印机设置“时钟与时间”新增节假日列表、顺延工作日、逐张刷新选项；时钟标记计算支持按节假日表顺延，批量/多份打印在启用逐张刷新时按每张取当前时间生成独立帧。
- **可拖拽变换流水线 UI**：组合模板的变换步骤支持拖拽排序（带高亮与拖拽把手），同时保留上移/下移按钮，顺序随模板保存。
- **BTXML 与 COM 接口**：新增 `BTXML` 导入/导出（模板属性区），使用 `BarTenderDocument` 外壳与内嵌 base64 载荷保证 LWLabel 设计无损往返；新增 Windows Scriptlet COM 桥接 `LWLabel.Automation`（ProgID）及注册脚本、使用文档，通过 `lwlabel` CLI 执行导出/发送。
- **驻留图形下载与资源管理 UI**：该能力在 0.0.69 及之前已实现（`StoredGraphicsTab` 支持 `^GFA` 上传、写入打印机档案、发送、缓存列表与清理；模板侧支持 `^DF/^XF` 驻留格式），本轮核实并保留。

## 已知限制

- BTXML 采用 LWLabel 自有子集：可无损往返 LWLabel 设计，但非完整 BarTender BTXML 兼容；外部无内嵌载荷的 BarTender BTXML 会返回 `missing_payload`，不做猜测导入。
- COM 桥接为 Scriptlet（WSC），依赖本机 PATH 或 `LWLABEL_CLI` 指向的 `lwlabel` CLI；本机尚未执行 `regsvr32` 实机注册与 VBScript 调用验证。
- 独立 HRI 对旋转条码的文本坐标采用近似布局，尚未做真机逐项校验。
- 时钟逐张刷新与批量数据、多页、序列号调度的组合尚无专门自动化测试覆盖。
- 驻留图形/驻留模板沿用既有实现，本轮未新增行为变更。

## 验证

- `pnpm exec tsc -b --pretty false`、`pnpm run typecheck:test`、`pnpm run lint`、`pnpm run build` 通过。
- 全量单测：579 个测试文件，8346 通过 / 1 跳过（新增条码增强、BTXML、变换重排 3 个测试文件）。
- 版本号四处同步：`package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md`。

## 升级

- Windows：运行 `LWLabel_0.0.70_x64-setup.exe /S` 覆盖安装，已有设计文件与设置不受影响。
- macOS：下载对应架构 DMG，拖入 Applications 后右键 → 打开一次。
- Linux：`sudo apt install ./LWLabel_0.0.70_amd64.deb` 或 `sudo dnf install ./LWLabel-0.0.70-1.x86_64.rpm`，或直接运行 AppImage。

更新清单 `latest.json`：<https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json>

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy