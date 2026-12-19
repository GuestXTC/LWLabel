# LWLabel 0.0.43（0.43）

## 修复

v0.0.42 新功能的逻辑缺陷修复（每项均补充对应单元测试）：

- **拼版统计**：标签数为 0 时最后一张排布数与省纸比例不再误报为整版数量，统一返回 0。
- **GS1 / UDI 合规**：有效期检查只认 (15) 保质期 / (17) 失效日期，(11) 生产日期与 (13) 包装日期不再被误报为过期。
- **首件校验**：防重码检查按条码对象身份去重，同一行内两个条码对象取相同值不再误报重复或重复行号。
- **批量数据选择**：勾选数据子集后，当前行索引改为映射到子集内的同一条记录，不再指向错行。
- **热文件夹**：待处理文件的目录归属改用相对路径判定，共享前缀的兄弟目录（如 `in` 与 `in2`）不再互相清理待处理状态导致文件永不触发。
- **RFID 批量写入**：`^RF` 数据含 `«变量»` 时按每条记录单独解析并下发完整标签块，不再复用只带设计默认值的存储格式。
- **TSPL 直发偏移**：打印偏移按位图实际渲染的 dpmm 网格换算，与 300 dpi 档案（12 dpmm）对齐，修正轻微缩放误差。

## 兼容性

文件格式与存档结构保持兼容，可直接覆盖升级；已有模板、变量、打印机设置和本地模板目录保持不变。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.43_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.43_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.43_x64-setup.exe /S
```

## Code signing policy（代码签名策略）

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

Committers and reviewers: [GuestXTC](https://github.com/GuestXTC) · Approvers: [GuestXTC](https://github.com/GuestXTC) · Privacy policy: [PRIVACY.md](https://github.com/GuestXTC/LWLabel/blob/main/PRIVACY.md)

See the full policy: https://github.com/GuestXTC/LWLabel#code-signing-policy