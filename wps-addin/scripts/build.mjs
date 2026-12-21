// 构建：把加载项源文件拷进 dist/<name>_<version>/ 并做一次完整性自检
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cfg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const folder = `${cfg.name}_${cfg.version}`;
const outDir = path.join(root, "dist", folder);
const ENTRIES = ["manifest.xml", "ribbon.xml", "index.html", "main.js", "js", "ui", "images"];

fs.rmSync(path.join(root, "dist"), { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
for (const entry of ENTRIES) {
  const from = path.join(root, entry);
  if (!fs.existsSync(from)) {
    console.error(`缺少入口文件：${entry}`);
    process.exit(1);
  }
  fs.cpSync(from, path.join(outDir, entry), { recursive: true });
}

// 自检：manifest 的 Name、ribbon 引用的图片与页面脚本必须齐全
const manifest = fs.readFileSync(path.join(outDir, "manifest.xml"), "utf8");
if (!/<Name>[^<]+<\/Name>/.test(manifest)) {
  console.error("manifest.xml 缺少 <Name>");
  process.exit(1);
}
const ribbon = fs.readFileSync(path.join(outDir, "ribbon.xml"), "utf8");
const icons = [...ribbon.matchAll(/return\s+"(images\/[^"]+)"/g)].map((m) => m[1]);
const ribbonJs = fs.readFileSync(path.join(outDir, "js", "ribbon.js"), "utf8");
for (const icon of icons) {
  if (!ribbonJs.includes(icon)) continue;
  if (!fs.existsSync(path.join(outDir, icon))) {
    console.error(`ribbon.js 引用的图标不存在：${icon}`);
    process.exit(1);
  }
}
const taskpane = fs.readFileSync(path.join(outDir, "ui", "taskpane.html"), "utf8");
for (const m of taskpane.matchAll(/(?:src|href)="([^"]+)"/g)) {
  const ref = m[1];
  if (/^(https?:|data:)/.test(ref)) continue;
  const target = path.resolve(outDir, "ui", ref);
  if (!fs.existsSync(target)) {
    console.error(`taskpane.html 引用的资源不存在：${ref}`);
    process.exit(1);
  }
}

const size = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).reduce((sum, d) => {
    const full = path.join(dir, d.name);
    return sum + (d.isDirectory() ? size(full) : fs.statSync(full).size);
  }, 0);
console.log(`已构建：${outDir}`);
console.log(`加载项：${cfg.name} ${cfg.version} · 适用组件：${cfg.addonType} · ${(size(outDir) / 1024).toFixed(1)} KB`);