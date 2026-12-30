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
];
