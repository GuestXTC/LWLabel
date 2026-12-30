export interface WorkbenchItem {
  /** Stable item key, e.g. #1 or a feature id. */
  code: string;
  label: string;
  keywords: string;
  categoryId: string;
  subTab: string;
}

export interface WorkbenchCategory {
  id: string;
  title: string;
  summary: string;
}

export const WORKBENCH_CATEGORIES: WorkbenchCategory[] = [
  { id: "geometry", title: "标签与几何", summary: "标签库、异形轮廓、方向、多模板页、图层与锁、成组、吸附镜像、双面与拼版" },
  { id: "printerMedia", title: "打印机与介质", summary: "原生速度档位、打印宽度、单对象浓度、介质传感器、回卷碳带、切刀剥离、休眠与硬件档案" },
  { id: "dateTime", title: "日期时间与班次", summary: "独立时分秒偏移、班次跨零点归属、月末与周对齐、打印机硬件时钟、日期有效范围" },
  { id: "resident", title: "驻留资源与原生指令", summary: "SmartPrint 驻留召回、^FN 模板字段、9100 语言识别、串口握手重试、打印头点阵对齐与指令精简" },
  { id: "batchJobs", title: "批量打印与打印中心", summary: "批次封条切刀、预览缩放并排、打印中心、Batch Maker 打印包、选择性重印、队列暂停恢复与失败策略" },
  { id: "formulaScript", title: "变换、公式与脚本", summary: "序列化变换、多事件脚本与共享VB库、命名公式、罗马/自定义进制、拼音简繁、条件属性与唯一性红框" },
];

export const WORKBENCH_ITEMS: WorkbenchItem[] = [
  { code: "#1", label: "标签库 (Stock Library)", keywords: "stock 标签库 规格 sku avery", categoryId: "geometry", subTab: "stock" },
  { code: "#5", label: "非矩形轮廓与越界检查", keywords: "异形 圆标 椭圆 三角 模切 轮廓", categoryId: "geometry", subTab: "outline" },
  { code: "#6", label: "标签方向与页方向分离", keywords: "方向 旋转 横向 纵向", categoryId: "geometry", subTab: "orientation" },
  { code: "#7", label: "多模板页与角色命名", keywords: "模板页 多页 正标 背标", categoryId: "geometry", subTab: "pages" },
  { code: "#9", label: "背景层与模板层分离", keywords: "背景层 图层 layer", categoryId: "geometry", subTab: "layers" },
  { code: "#11", label: "对象成组与嵌套解组", keywords: "成组 分组 group 解组", categoryId: "geometry", subTab: "group" },
  { code: "#13", label: "位置锁与内容锁分离", keywords: "锁定 位置锁 positionLocked", categoryId: "geometry", subTab: "layers" },
  { code: "#15", label: "双重吸附与 0.1mm 自定义网格", keywords: "吸附 网格 snap 0.1", categoryId: "geometry", subTab: "snap" },
  { code: "#16", label: "标尺与 pt / dots 单位", keywords: "标尺 单位 mm cm in pt dots 磅", categoryId: "geometry", subTab: "snap" },
  { code: "#18", label: "任意角度旋转与对象镜像", keywords: "镜像 翻转 旋转 mirror flip", categoryId: "geometry", subTab: "mirror" },
  { code: "#19", label: "双面打印 (Duplex)", keywords: "双面 正反 翻页 duplex", categoryId: "geometry", subTab: "duplex" },
  { code: "#20", label: "异构 N-up 页面拼版", keywords: "拼版 nup 多模 混排", categoryId: "geometry", subTab: "nup" },
  { code: "#23", label: "打印宽度与标签宽度独立", keywords: "打印宽度 pw 宽度", categoryId: "printerMedia", subTab: "speed" },
  { code: "#24", label: "原生打印速度档位", keywords: "速度 speed 档位 ips", categoryId: "printerMedia", subTab: "speed" },
  { code: "#25", label: "单对象打印浓度偏移", keywords: "浓度 热量 heat darkness", categoryId: "printerMedia", subTab: "speed" },
  { code: "#26", label: "介质类型与传感器阈值", keywords: "介质 传感器 阈值 黑标 间隙", categoryId: "printerMedia", subTab: "media" },
  { code: "#28", label: "回卷模式切换", keywords: "回卷 rewind 模式", categoryId: "printerMedia", subTab: "rewind" },
  { code: "#31", label: "回卷张力/方向按机型暴露", keywords: "张力 扭矩 tension 回卷", categoryId: "printerMedia", subTab: "rewind" },
  { code: "#32", label: "碳带节省策略", keywords: "碳带 节省 ribbon save", categoryId: "printerMedia", subTab: "rewind" },
  { code: "#29", label: "切刀精细控制", keywords: "切刀 切割 cutter 偏移", categoryId: "printerMedia", subTab: "cutter" },
  { code: "#30", label: "剥离器偏移", keywords: "剥离 peel 偏移", categoryId: "printerMedia", subTab: "cutter" },
  { code: "#37", label: "打印头休眠/省电策略", keywords: "休眠 省电 sleep energy", categoryId: "printerMedia", subTab: "power" },
  { code: "#39", label: "固件与硬件特性档案", keywords: "硬件 检测 能力 固件 档案", categoryId: "printerMedia", subTab: "power" },
  { code: "#294", label: "时间独立时分秒偏移", keywords: "时间 偏移 时 分 秒 hms", categoryId: "dateTime", subTab: "hms" },
  { code: "SHIFT-01", label: "班次跨零点归属", keywords: "班次 跨零点 夜班 业务日", categoryId: "dateTime", subTab: "shift" },
  { code: "#300", label: "月末偏移与周对齐", keywords: "月末 闰年 周 对齐 month", categoryId: "dateTime", subTab: "month" },
  { code: "#304", label: "打印机 RTC 硬件时钟", keywords: "rtc 时钟 硬件 sgd", categoryId: "dateTime", subTab: "rtc" },
  { code: "#306", label: "日期有效范围校验", keywords: "有效期 范围 周末 节假日 校验", categoryId: "dateTime", subTab: "valid" },
  { code: "#45", label: "SmartPrint 智能驻留模板打印", keywords: "smartprint 驻留 召回 模板", categoryId: "resident", subTab: "smartprint" },
  { code: "#46", label: "打印机代码模板字段 (^FN)", keywords: "模板字段 fn 编号 代码模板", categoryId: "resident", subTab: "smartprint" },
  { code: "#48", label: "打印机语言自动识别 (9100)", keywords: "语言识别 zpl tspl 9100 探测", categoryId: "resident", subTab: "langProbe" },
  { code: "#52", label: "串口握手错误处理与超时重试", keywords: "串口 rtscts 流控 握手 重试 超时", categoryId: "resident", subTab: "serialRetry" },
  { code: "#57", label: "打印头点阵对齐双值核对", keywords: "打印头 dpi dpmm 点距 累积偏差", categoryId: "resident", subTab: "alignment" },
  { code: "#58", label: "打印指令精简开关", keywords: "精简 压缩 zpl 注释 指令流", categoryId: "resident", subTab: "compact" },
  { code: "#348", label: "批次间切刀与分页标记", keywords: "批次 切刀 分页 标记 cut", categoryId: "batchJobs", subTab: "batchPlan" },
  { code: "#349", label: "批次记录头尾封条标签", keywords: "头封条 尾封条 批次封条 header footer", categoryId: "batchJobs", subTab: "batchPlan" },
  { code: "#351", label: "预览缩放与并排查看", keywords: "预览 缩放 并排 对比 preview zoom", categoryId: "batchJobs", subTab: "previewMulti" },
  { code: "#353", label: "一键跳转到出错记录", keywords: "出错 跳转 定位 错误记录", categoryId: "batchJobs", subTab: "batchPlan" },
  { code: "#354", label: "打印中心 (Print Center)", keywords: "打印中心 print center 多任务 合并", categoryId: "batchJobs", subTab: "printCenter" },
  { code: "#355", label: "Batch Maker 自包含打印包", keywords: "batch maker 打印包 自包含 分发", categoryId: "batchJobs", subTab: "batchPkg" },
  { code: "#357", label: "历史作业选择性重印", keywords: "重印 历史 选择性 原序列号 递增", categoryId: "batchJobs", subTab: "reprintHist" },
  { code: "#360", label: "打印作业暂停/继续/取消", keywords: "队列 暂停 继续 取消 挂起", categoryId: "batchJobs", subTab: "queueCtrl" },
  { code: "#363", label: "打印完成后动作", keywords: "完成后 蜂鸣 webhook 回调 动作", categoryId: "batchJobs", subTab: "queueCtrl" },
  { code: "#364", label: "打印失败处理策略", keywords: "失败 重试 跳过 中止 retry", categoryId: "batchJobs", subTab: "queueCtrl" },
  { code: "#253", label: "序列化作为一种变换", keywords: "序列化 变换 流水号 递增 serial", categoryId: "formulaScript", subTab: "serialize" },
  { code: "#257", label: "多事件触发点脚本", keywords: "脚本 事件 触发点 onrecord onpostprint", categoryId: "formulaScript", subTab: "scriptEvents" },
  { code: "#259", label: "脚本读写打印机属性与变量", keywords: "printer copies 打印机属性 脚本变量", categoryId: "formulaScript", subTab: "scriptEvents" },
  { code: "#261", label: "脚本错误处理分支", keywords: "错误分支 报错 skip abort #ERROR#", categoryId: "formulaScript", subTab: "scriptLib" },
  { code: "#262", label: "共享 VB 脚本库", keywords: "共享库 外部脚本 include bas", categoryId: "formulaScript", subTab: "scriptLib" },
  { code: "#263", label: "命名公式与函数库", keywords: "命名公式 函数库 nf 表达式", categoryId: "formulaScript", subTab: "namedFormula" },
  { code: "#267", label: "罗马数字与自定义字符进制", keywords: "罗马数字 进制 自定义字符 roman base", categoryId: "formulaScript", subTab: "customBase" },
  { code: "#268", label: "拼音首字母与简繁转换", keywords: "拼音 首字母 繁体 简体 多音字", categoryId: "formulaScript", subTab: "pinyinTrad" },
  { code: "#270", label: "条件控制对象属性", keywords: "条件 对象属性 字号 偏移 隐藏", categoryId: "formulaScript", subTab: "objRules" },
  { code: "#273", label: "数据库唯一性校验", keywords: "唯一性 重复 数据库 校验 unique", categoryId: "formulaScript", subTab: "uniqHighlight" },
  { code: "#274", label: "数据合法性红色虚线高亮", keywords: "高亮 红色虚线 合法性 画布", categoryId: "formulaScript", subTab: "uniqHighlight" },
];
