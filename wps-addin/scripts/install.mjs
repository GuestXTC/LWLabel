// 安装 / 卸载：把 LWLabel WPS 加载项部署到 WPS 的 jsaddons 目录并登记 publish.xml
// 用法：node scripts/install.mjs                    安装（覆盖旧版本，旧 publish.xml 会先备份）
//       node scripts/install.mjs --uninstall        卸载
//       node scripts/install.mjs --jsaddons <dir>   指定 jsaddons 目录（默认 %APPDATA%\kingsoft\wps\jsaddons）
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cfg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const args = process.argv.slice(2);
const flagValue = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : "";
};
const APPDATA = process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
const JSADDONS = flagValue("--jsaddons") || process.env.LWLABEL_WPS_JSADDONS || path.join(APPDATA, "kingsoft", "wps", "jsaddons");
const PUBLISH_XML = path.join(JSADDONS, "publish.xml");
const FOLDER = `${cfg.name}_${cfg.version}`;
const TARGET = path.join(JSADDONS, FOLDER);
// 只登记表格（et）：加载项读取选区与调用 LWLabel 打印都发生在 WPS 表格里
const TYPES = [cfg.addonType || "et"];
const uninstall = args.includes("--uninstall");

fs.mkdirSync(JSADDONS, { recursive: true });

function readEntries() {
  const map = new Map();
  if (!fs.existsSync(PUBLISH_XML)) return map;
  const xml = fs.readFileSync(PUBLISH_XML, "utf8").replace(/^\uFEFF/, "");
  const re = /<(jsplugin|jspluginonline)\b([^>]*?)\/?>/g;
  let m;
  while ((m = re.exec(xml))) {
    const attrs = m[2];
    const get = (k) => (attrs.match(new RegExp(`${k}="([^"]*)"`)) || [])[1] ?? "";
    const name = get("name");
    const key = `${m[1]}|${name}|${get("type")}`;
    map.set(key, { tag: m[1], attrs, name, type: get("type") });
  }
  return map;
}

function writeEntries(map) {
  // 保留别人的登记，只替换/删除本加载项（name = cfg.name）的条目
  const lines = [];
  for (const e of map.values()) lines.push(`  <${e.tag}${e.attrs}/>`);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<jsplugins>\n${lines.join("\n")}\n</jsplugins>\n`;
  fs.writeFileSync(PUBLISH_XML, xml, "utf8");
  // WPS 读的是无 BOM 的 UTF-8；带 BOM 时部分版本会忽略配置
  const buf = fs.readFileSync(PUBLISH_XML);
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) fs.writeFileSync(PUBLISH_XML, buf.subarray(3));
}

if (!uninstall) {
  // 1. 构建
  const r = spawnSync(process.execPath, [path.join(root, "scripts", "build.mjs")], { stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status || 1);

  // 2. 备份旧 publish.xml
  if (fs.existsSync(PUBLISH_XML) && !fs.existsSync(PUBLISH_XML + ".lwlabel.bak")) {
    fs.copyFileSync(PUBLISH_XML, PUBLISH_XML + ".lwlabel.bak");
  }

  // 3. 清理同名的旧版本目录（不动其它加载项，例如 wpsai_1.0.0）
  for (const name of fs.readdirSync(JSADDONS)) {
    if (name.startsWith(cfg.name + "_") && name !== FOLDER) {
      fs.rmSync(path.join(JSADDONS, name), { recursive: true, force: true });
    }
  }

  // 4. 拷贝新版本
  fs.rmSync(TARGET, { recursive: true, force: true });
  fs.cpSync(path.join(root, "dist", FOLDER), TARGET, { recursive: true });

  // 5. 登记 publish.xml
  const entries = readEntries();
  for (const t of TYPES) {
    entries.set(`jsplugin|${cfg.name}|${t}`, {
      tag: "jsplugin",
      name: cfg.name,
      type: t,
      attrs: ` name="${cfg.name}" type="${t}" url="${FOLDER}" version="${cfg.version}" enable="enable_dev" install="null" customDomain=""`,
    });
  }
  writeEntries(entries);
  console.log(`\n已安装到：${TARGET}`);
  console.log(`已登记：${PUBLISH_XML}（${TYPES.join(" / ")}）`);
  console.log("重启 WPS 表格后，顶部功能区会出现「LWLabel」选项卡（打印标签 / 刷新选区）。");
} else {
  const entries = readEntries();
  for (const t of TYPES) entries.delete(`jsplugin|${cfg.name}|${t}`);
  writeEntries(entries);
  for (const name of fs.readdirSync(JSADDONS)) {
    if (name.startsWith(cfg.name + "_")) fs.rmSync(path.join(JSADDONS, name), { recursive: true, force: true });
  }
  console.log("已卸载 LWLabel 加载项，重启 WPS 生效。");
}