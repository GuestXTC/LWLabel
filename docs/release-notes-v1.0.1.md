# LWLabel v1.0.1

## 本次更新

### 修复：文字转曲线不支持中文、中文字符消失

- **按实际字体转曲**：文本对象的「文字转曲线」不再固定读取内置 PrintLab ZPL 字形。现在按画布所用字体解析轮廓：已上传的自定义字体别名（`fontId` → `customFonts` 路径）、本机/内置系统字体（`printerFontName`，未载入缓存时自动从系统字体目录补读）、内置设备字体 A–H（分别对应 Vera Mono Bold、OCR-B、OCR-A、PrintLab Mono）、默认字体 PrintLab ZPL。Unicode 编码由该字体真实的 glyph id 与 `hmtx` 前进宽度推进，中文、日文、韩文与全角标点都能正确取到字形。
- **逐字回退中文字体**：在主字体缺字时逐字符回退到随包内置的 **Noto Sans SC Medium**（TrueType，随前端构建打包，离线可用）。即使文本选用英文/默认 PrintLab 字体，中英文混排也能把中文补成真实轮廓，不再只转换英文数字而丢掉中文。
- **不再静默丢字**：转换前检查 `missingGlyphs`；只要仍有字符在主字体和中文字体回退里都找不到字形（例如 Emoji 或极生僻字），就取消本次转曲并在面板列出缺字，不再生成「少字」的轮廓对象。所选字体为 CFF/OpenType-PS 轮廓（如部分 `.otf`）时给出明确提示，请改用 TrueType（`.ttf`/`.ttc`）字体。
- **尺寸与行高**：按所有参与字体（主字体 + 中文字体回退）的 ascender/descender 取并集计算行高，较高的中文字形不会超出 24 网格顶部；同时支持 `^A` 字宽（`fontWidth`）的横向拉伸比例，转曲后的占位宽高与画布一致。
- **界面文案**：更新「文字转曲线」tooltip，并新增缺字、CFF 字体的中文简体/繁体/英文提示。

### 调整：移除日语界面

- 应用语言列表、设置中的 Chrome 界面字典、命令目录摘要、Microsoft Store 语言资源（`ja` / `日本語`）以及 MSIX 清单中的日语声明已全部删除；打包与界面均不再提供日语选项，后续版本也不再支持日语。
- 支持语言数量由 37 种调整为 36 种（README、Linux metainfo、Microsoft Store 功能说明同步）。

### 测试与门禁

- `packages/core/src/lib/glyphOutline.test.ts` 新增：Noto Sans SC 中文+英文混合转曲、PrintLab 主字体 + 中文回退逐字补全、缺字报告（Emoji）、`fontWidthDots` 横向拉伸。
- 新增 `src/lib/outlineFonts.test.ts`：默认内置字体 + 中文回退、缓存中的系统/内置中文字体、上传字体别名解析、缺失本地字体回退内置字体、CFF 字体报错。
- `pnpm exec vitest run` 相关用例、`pnpm exec tsc -b --noEmit`、`pnpm typecheck:test`、`pnpm build`、`pnpm lint` 通过。
- 版本号同步至 `package.json`、`packages/sdk/package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/THIRD-PARTY-LICENSES-RUST.md`。
- 移除日语后 `languageCount.test.ts`、`chrome.test.ts`、`catalogSummaries.test.ts`、`msixScripts.test.ts` 相关用例通过。