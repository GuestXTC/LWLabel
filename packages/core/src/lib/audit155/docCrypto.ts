/** 文档口令加密工具（SHA-256 计数器密钥流 + 密钥分离 MAC 认证，兼容浏览器/Tauri/纯 Node 同步调用）。用于 #240 数据库密码加密嵌入与 #406 文档级打开密码。 */
import { sha256Hex, randomSaltHex } from "./sha256";

const PREFIX = "LWENC1";

function deriveKey(password: string, salt: string): string {
  return sha256Hex(`lwlabel-kdf-v1:${salt}:${password}`);
}

function keystreamBlock(keyHex: string, counter: number): Uint8Array {
  const h = sha256Hex(`${keyHex}:ctr:${counter}`);
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function xorCipher(data: Uint8Array, keyHex: string): Uint8Array {
  const out = new Uint8Array(data.length);
  let ctr = 0;
  for (let off = 0; off < data.length; off += 32) {
    const ks = keystreamBlock(keyHex, ctr++);
    const n = Math.min(32, data.length - off);
    for (let i = 0; i < n; i++) out[off + i] = (data[off + i] ?? 0) ^ (ks[i] ?? 0);
  }
  return out;
}

function toHex(arr: Uint8Array): string {
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}
function fromHex(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}
function macOf(keyHex: string, ivHex: string, cipherHex: string): string {
  return sha256Hex(`lwlabel-mac-v1:${keyHex}:${ivHex}:${cipherHex}`);
}

export function encryptTextWithPassword(plainText: string, password: string): string {
  if (!password) throw new Error("加密密码不能为空");
  const salt = randomSaltHex(16);
  const keyHex = deriveKey(password, salt);
  const iv = randomSaltHex(16); // 每消息随机 IV 混入流起点，避免同密钥流重用
  const keyWithIv = sha256Hex(`${keyHex}:${iv}`);
  const cipher = toHex(xorCipher(new TextEncoder().encode(plainText), keyWithIv));
  return [PREFIX, salt, iv, cipher, macOf(keyHex, iv, cipher)].join("$");
}

export function decryptTextWithPassword(blob: string, password: string): { ok: boolean; text?: string; error?: string } {
  const parts = blob.trim().split("$");
  if (parts.length !== 5 || parts[0] !== PREFIX) return { ok: false, error: "加密串格式无效（非 LWLabel 加密格式）" };
  const [, salt = "", iv = "", cipher = "", mac = ""] = parts;
  if (!password) return { ok: false, error: "请输入密码" };
  const keyHex = deriveKey(password, salt);
  if (macOf(keyHex, iv, cipher) !== mac) return { ok: false, error: "密码错误或密文已被篡改（完整性校验失败）" };
  try {
    const bytes = xorCipher(fromHex(cipher), sha256Hex(`${keyHex}:${iv}`));
    return { ok: true, text: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
  } catch {
    return { ok: false, error: "解密失败：密文损坏或编码非法" };
  }
}

/** 判断文本是否为 LWENC1 密文块（便于界面展示脱敏提示，不在 UI 明文展示密码）。 */
export function isEncryptedBlob(value: string): boolean {
  return value.trim().startsWith(`${PREFIX}$`);
}
