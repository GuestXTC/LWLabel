// 生成 Tauri 的更新清单 latest.json（只含 Windows x64 一份）。
//
// 用法：
//   node scripts/make-latest-json.mjs <version> <sig 文件> <exe 文件名> <notes 文件|-> <输出路径> [下载基址]
//
// 说明：signature 必须是安装包的 .sig 原文（minisign 格式整段，含 trusted comment）。
// 不传下载基址时 url 指向 GitHub 同一 Release 里的资产；传了则拼成 <基址>/<exe 文件名>，
// 用于生成国内镜像（https://lwlabel.cn/downloads）的 latest.json。
import { readFileSync, writeFileSync } from 'node:fs';

const [version, sigPath, exeName, notesPath, outPath, downloadBase] = process.argv.slice(2);

if (!version || !sigPath || !exeName || !outPath) {
  console.error(
    '用法：node scripts/make-latest-json.mjs <version> <sig 文件> <exe 文件名> <notes 文件|-> <输出路径> [下载基址]',
  );
  process.exit(1);
}

const repo = process.env.GITHUB_REPOSITORY ?? 'GuestXTC/LWLabel';
const signature = readFileSync(sigPath, 'utf8').trim();
if (!signature) {
  console.error(`${sigPath} 是空的：没有签名就不要发布，客户端会拒绝安装`);
  process.exit(1);
}

const notes =
  notesPath && notesPath !== '-' ? readFileSync(notesPath, 'utf8').trim() : `LWLabel ${version}`;

// Tauri 的时间戳只要秒级 ISO-8601（带 Z），毫秒可有可无，这里统一裁掉。
const pubDate = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

const base = downloadBase?.trim()
  ? downloadBase.trim().replace(/\/+$/, '')
  : `https://github.com/${repo}/releases/download/v${version}`;

const manifest = {
  version,
  notes,
  pub_date: pubDate,
  platforms: {
    'windows-x86_64': {
      signature,
      url: `${base}/${exeName}`,
    },
  },
};

writeFileSync(outPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`latest.json: ${version} → ${manifest.platforms['windows-x86_64'].url}`);
