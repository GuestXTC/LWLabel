# LWLabel · 版本索引

本仓库存放源码；Windows x64 安装包使用 NSIS，静默安装参数为 `/S`。

## 下载

| 渠道 | 地址 |
| --- | --- |
| GitHub Releases | <https://github.com/GuestXTC/LWLabel/releases/latest> |
| 当前版本直链 | <https://github.com/GuestXTC/LWLabel/releases/download/v0.0.34/LWLabel_0.0.34_x64-setup.exe> |
| 更新清单 | <https://github.com/GuestXTC/LWLabel/releases/latest/download/latest.json> |
| Gitee 仓库 | <https://gitee.com/GuestXTC/LWLabel> |

## 当前版本

| 版本 | 安装包 | 主要变更 |
| --- | --- | --- |
| 0.0.34（0.34） | `LWLabel_0.0.34_x64-setup.exe` | 文本对象可当变量用：给文本/条码命名后，其他对象可用 `«名称»` 引用，也可在 `fx` 公式里直接写名称套函数（如 `upper(品名)`、`left(品名, 8)`）；文本递归引用带环保护；导出 ZPL 时内联文本引用并按行计算 `fx` 公式变量，单值/批量一致；属性面板新增名称提示与校验，插入变量菜单列出文本变量 |
| 0.0.33（0.33） | `LWLabel_0.0.33_x64-setup.exe` | 更换全新品牌 logo（深灰蓝圆角方形「标签 + LW」标识）：Windows 安装/卸载程序图标与窗口任务栏图标、macOS 图标、MSIX 磁贴、桌面标题栏标识、网页 favicon 与 README logo 全部同步替换 |
| 0.0.32（0.32） | `LWLabel_0.0.32_x64-setup.exe` | 新增绿色与蓝色两套主题：设置 → 外观可选浅色/深色/绿色/蓝色，绿色为淡绿灰底 + 墨绿主色（#127a4a），蓝色为淡蓝灰底 + 正蓝主色（#1d5fd0），画布、标尺、选择框与状态色同步换色，37 种语言文案补齐 |
| 0.0.31（0.31） | `LWLabel_0.0.31_x64-setup.exe` | 修复输入打印数量时右侧预览重新适配：预览只在画面对象、当前行数据、变量、标签尺寸或密度变化时重新截图，`^PQ` 数量不再触发重拍，缩放倍数保持不动；父级重渲染不再重拍画布，预览自适应倍数不再先跳到 800% |
| 0.0.30（0.30） | `LWLabel_0.0.30_x64-setup.exe` | 修复空白标签不显示「系统打印」入口：只要是可打印的标签文档，即使画布为空也保留「系统打印」并默认选中，网页版打开输出对话框即可调起系统打印对话框；文件导出仍要求有对象 |
| 0.0.29（0.29） | `LWLabel_0.0.29_x64-setup.exe` | 网页版移除 Zebra Browser Print 专用代理入口，改用「系统打印」并设为默认：通过操作系统打印对话框按驱动输出，任何已安装驱动的打印机均可使用；旧的 Browser Print 选择自动回落为系统打印，无需安装任何 Zebra 代理；同步 37 种语言标签 |
| 0.0.28（0.28） | `LWLabel_0.0.28_x64-setup.exe` | 内置模板扩充为 7 个分类共 56 个（每类 8 个，新增 42 个，覆盖通用、物流仓储、零售商超、食品饮料、制造资产、化工合规、医疗医药），补齐三语文案；修复「从模板新建」卡片预览空白，按真实模板对象渲染文字、图形、条码与二维码缩略图 |
| 0.0.27（0.27） | `LWLabel_0.0.27_x64-setup.exe` | 精简内置字体：移除思源黑体 Thin/Light/DemiLight/Regular、未来荧黑 Light/Regular、得意黑、霞鹜文楷；其余内置字体展示名统一改为英文族名（Noto Sans SC / Noto Serif SC / Glow Sans SC / Sarasa Mono SC / Resource Han Rounded CN / LXGW Neo XiHei / Zhuque Fangsong / ZCOOL QingKe HuangYou） |
| 0.0.26（0.26） | `LWLabel_0.0.26_x64-setup.exe` | 内置字体新增 4 款开源字形：资源圆体 Regular/Bold、霞鹜新晰黑 Regular、朱雀仿宋 Regular、站酷庆科黄油体；随包附带完整 OFL 与 IPA 授权文本 |
| 0.0.25（0.25） | `LWLabel_0.0.25_x64-setup.exe` | 修复安装版内置字体目录定位：优先读取 `resources/fonts`（兼容 `fonts/`），字体下拉重新显示随包分发的 OFL 开源字体，不再误回退到 5 个 Windows 系统字体 |
| 0.0.24（0.24） | `LWLabel_0.0.24_x64-setup.exe` | 放在标签外的对象不再提示也不再阻止打印；打印按标签边界裁切，打印预览与图片导出同样裁剪到标签纸张内，不再显示外面的内容 |
| 0.0.23（0.23） | `LWLabel_0.0.23_x64-setup.exe` | 修复打印前校验误判：缩窄/拉扁后的条码按画布实际渲染尺寸判断越界与一键修复，不再套用 300×120 默认包围盒；桌面本地校验与服务端 `/preflight` 均支持传入实测足迹 |
| 0.0.22（0.22） | `LWLabel_0.0.22_x64-setup.exe` | 安装包注册 `.xtc` 文件关联，双击 `.xtc` 直接由 LWLabel 打开；修复文件对话框打开 `.lw/.prn/.xtc` 后未记住路径导致 Ctrl+S 不能原位保存、另存为默认名重复后缀（`.xtc.lw`）、启动瞬间双击文件路径可能丢失、Base URL 粘贴 `/models` 端点未规整 |
| 0.0.21（0.21） | `LWLabel_0.0.21_x64-setup.exe` | 修复 AI 助手 5 项问题：模型输出 JSON 解析忽略说明文字中的花括号、切换任务清理旧结果与人工编辑面板并按原任务校验、备用方案 ID 完整去重、删除方案时保存配置后才删 Key、Base URL 含 `/embeddings` 时正确拼接各端点 |
| 0.0.20（0.20） | `LWLabel_0.0.20_x64-setup.exe` | 修复 AI 助手剩余 6 项问题：校验重试保留 schema 规则与上次输出、上下文截断保持合法 JSON、切换设置页保留未保存编辑并同步 Key 状态、字段映射拒绝重复映射、处理 SSE 错误帧、AI 新建设计不再继承旧覆盖项 |
| 0.0.19（0.19） | `LWLabel_0.0.19_x64-setup.exe` | 包含 0.0.18 的全部 7 项 AI 助手修复；因 0.0.16/0.0.17 的 updater 私钥无法取回，重新生成签名密钥并替换 updater 公钥（0.0.17 及更早版本需手动安装本版，之后可继续自动更新） |
| 0.0.18（0.18） | `LWLabel_0.0.18_x64-setup.exe` | 修复 AI 助手 7 项高优先级问题：SSE 中文分片乱码、停止未取消后端流与旧流污染、AI Key 禁止经通用凭据 IPC 读写、已有重叠不再阻断修改且实心背景框可垫在文字下、新建设计时保留数据源并校验字段映射列、修改后不再残留未声明变量标记、对话连接测试改为真实探测模型 |
| 0.0.17（0.17） | `LWLabel_0.0.17_x64-setup.exe` | 新增内置 AI 助手：在线/本地 OpenAI 兼容方案、统一模板 JSON Schema 与结构化变更操作、越界/重叠/渲染校验与自动重试、人工编辑降级、字段映射、流式输出、自动回退、系统凭据库存 Key、独立向量方案与 token 估算 |
| 0.0.16（0.16） | `LWLabel_0.0.16_x64-setup.exe` | 程序内 GitHub 链接、桌面端外部链接白名单与安装包主页地址全部改为 `github.com/GuestXTC/LWLabel`；因本机缺少原 updater 私钥，重新生成签名密钥并替换 updater 公钥（0.0.15 及更早版本需手动下载安装本版，之后可继续自动更新） |
| 0.0.15（0.15） | `LWLabel_0.0.15_x64-setup.exe` | 补齐 `core:window:allow-start-dragging` 权限，修复 0.0.14 标题栏按住左键仍无法拖动窗口的问题 |
| 0.0.14（0.14） | `LWLabel_0.0.14_x64-setup.exe` | 自绘标题栏空白处可按住左键拖动窗口（整行启用 Tauri deep 拖动区，按钮/标签点击不受影响），双击空白处最大化/还原 |
| 0.0.13（0.13） | `LWLabel_0.0.13_x64-setup.exe` | 新增「文件 → 另存为…」（Ctrl+Shift+S）：总是弹出保存对话框保存一份副本，当前标签仍指向原文件；同时补上 Ctrl+S 保存快捷键；37 种语言同步 |
| 0.0.12（0.12） | `LWLabel_0.0.12_x64-setup.exe` | .lw 保存所选打印机连接；打开时自动恢复，网络/服务器/浏览器打印直连恢复，本机系统队列与 USB 先校验，找不到则保留当前选择并弹出黄色提示；多文档标签页各记各的打印机 |
| 0.0.11（0.11） | `LWLabel_0.0.11_x64-setup.exe` | 双击标签上的文字直接就地编辑（回车/失焦提交，Esc 取消，多行 Ctrl+回车提交）；非文字对象仍打开右侧属性面板 |
| 0.0.10（0.10） | `LWLabel_0.0.10_x64-setup.exe` | 去掉顶部右上角打印预览按钮与版本号徽章；启动静默查更新，有新版本只显示「有更新」文字，点击到 GitHub Releases 下载 |
| 0.0.9（0.09） | `LWLabel_0.0.9_x64-setup.exe` | 修复 CI fmt 检查失败（gdi.rs 按 rustfmt 排版）；属性面板把「背景」「默认图形样式」移到最底部 |
| 0.0.8（0.08） | `LWLabel_0.0.8_x64-setup.exe` | 修复打印内容相对标签纸偏小、右侧底部留白：抓取标签位图时误把白纸投影宽度算进像素比（TSPL 直发 / GDI / 系统打印位图同修） |
| 0.0.7（0.07） | `LWLabel_0.0.7_x64-setup.exe` | 修复「系统字体」下拉选中本机字体无效；常用系统字体（微软雅黑/黑体/宋体/等线/楷体/仿宋/Arial 等）置顶；重启后自动重新载入设计引用的系统字体 |
| 0.0.6（0.06） | `LWLabel_0.0.6_x64-setup.exe` | 修复 TSPL 直发 `PRINT 1,n` 份数参数顺序错误导致的「打多张只出一张」；GDI 通道按份数循环出页；ZPL `^PQ` 不变 |
| 0.0.5（0.05） | `LWLabel_0.0.5_x64-setup.exe` | Release 附带 `latest.json` + `.sig`，应用内自动更新打通；因旧私钥缺失，生成新密钥对并替换 updater 公钥 |
| 0.0.4（0.04） | `LWLabel_0.0.4_x64-setup.exe` | 仅构建流水线：Docker 镜像改到 `ghcr.io/guestxtc/*`，修复 release 时推送上游命名空间被拒；应用行为与 0.0.3 相同 |
| 0.0.3（0.03） | `LWLabel_0.0.3_x64-setup.exe` | 设计文件默认保存格式改为 `.lw`；`.prn` 作为可选的同内容另存；打开仍支持 `.ddl` / `.xtc` / `.zpl` / `.prn`；安装包注册 `.lw` 关联 |
| 0.0.2（0.02） | `LWLabel_0.0.2_x64-setup.exe` | 版本标签支持 0.02 起的递增（`0.0.N → 0.NN`）；沿用 0.0.1 的闪退修复与全部打印/导入能力 |
| 0.0.1（0.01） | `LWLabel_0.0.1_x64-setup.exe` | 全新品牌 LWLabel；版本重置；37 种界面语言同步改名；保留 0.12.46 的全部打印与导入修复；修复重复启动时第二实例闪退（`0xC0000409`） |

版本号规则：每提交一次加 0.01（0.01 → 0.02 → 0.03……），`package.json` / `Cargo.toml` / `Cargo.lock` / 第三方许可清单里的语义化版本同步递增补丁号（0.0.2、0.0.3……），界面显示取末位。

## 安装

```powershell
# 覆盖升级，静默安装
.\LWLabel_0.0.7_x64-setup.exe /S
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
