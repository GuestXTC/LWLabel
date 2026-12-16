# LWLabel 0.0.6（0.06）

本版修复「打印份数出错：打多张只出一张」的问题。

## 问题原因

- **TSPL 直发通道（QR-588 等驰腾/佳博系列）**：`src/lib/tspl.ts` 生成的脚本结尾写成了 `PRINT 份数,1`。TSPL 的 `PRINT m,n` 里，`m` 是「序列号套数」、`n` 才是「每一套的份数」；同一内容打多张要写成 `PRINT 1,n`。原先的 `PRINT 2,1` 在机器上只表示「序列号 1 打 1 份」，所以设置 2 份也只出一张。
- **GDI 通道**：`src-tauri/src/gdi.rs` 把整页位图交给驱动时只调用了一次 `StartPage / EndPage`，完全没展开记录里的份数，因此设置多少份都只打一张。

## 修复内容

- TSPL 脚本页尾改为 `PRINT 1,<份数>`，份数取设计里的打印份数（`label.printQuantity`，默认 1）。
- GDI 通道按份数循环 `StartPage / EndPage`，份数同样取设计里的打印份数。
- ZPL 通道（`^PQ`）不变：`.lw` 设计里的份数字段在 Zebra 通道仍写成 `^PQn`；系统打印仍由系统打印对话框询问份数。
- 同步修正界面里的注释与测试断言（`tspl.test.ts` 改为断言 `PRINT 1,3`）。

## 影响范围

- 打开格式、默认保存 `.lw`、`.prn` 可选另存、`latest.json` 自动更新、37 种界面语言均与 0.0.5 一致。
- 升级后无需重新设置份数，原来保存的 `.lw` 文件里的 `printQuantity` 直接生效。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.6_x64-setup.exe` | NSIS 安装程序，Windows x64，56,820,783 字节 |
| `LWLabel_0.0.6_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

SHA256：`91579808BE6ED0FFCF01974C2729FB80F0500BC6695B808D6EF8E55189B5D473`

## 升级

```powershell
.\LWLabel_0.0.6_x64-setup.exe /S
```

应用标识沿用 `de.u8array.zplab`，覆盖安装不会丢设置与已存凭据。

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.