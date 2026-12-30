/** 文档口令加密工具：真正的 AES-256-GCM + PBKDF2-SHA256 密钥派生（@noble/ciphers，同步调用，兼容浏览器 / Tauri / Node）。
 *  用于 #240 数据库密码加密嵌入与 #406 文档级打开密码。
 *  密文格式：LWGCM1$<iterations>$<saltHex>$<nonceHex>$<cipherHex>，GCM 认证标签随密文一起保存。 */
import { gcm } from "@noble/ciphers/aes.js";
import { pbkdf2 } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { randomBytes } from "@noble/hashes/utils.js";

const PREFIX = "LWGCM1";
export const DOC_CRYPTO_MIN_PASSWORD_LENGTH = 8;
const KDF_ITERATIONS = 210_000;
const MIN_KDF_ITERATIONS = 10_000;
const MAX_KDF_ITERATIONS = 2_000_000;
const SALT_BYTES = 16;
const NONCE_BYTES = 12;
const KEY_BYTES = 32;
const AAD = new TextEncoder().encode("lwlabel-doc-aes-256-gcm-v1");

function toHex(arr: Uint8Array): string {
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHexStrict(hex: string): Uint8Array | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function deriveKey(password: string, salt: Uint8Array, iterations: number): Uint8Array {
  return pbkdf2(sha256, new TextEncoder().encode(password), salt, { c: iterations, dkLen: KEY_BYTES });
}

export function encryptTextWithPassword(plainText: string, password: string): string {
  if (password.length < DOC_CRYPTO_MIN_PASSWORD_LENGTH) {
    throw new Error(`加密密码长度至少 ${DOC_CRYPTO_MIN_PASSWORD_LENGTH} 位`);
  }
  const salt = randomBytes(SALT_BYTES);
  const nonce = randomBytes(NONCE_BYTES);
  const key = deriveKey(password, salt, KDF_ITERATIONS);
  const cipher = gcm(key, nonce, AAD).encrypt(new TextEncoder().encode(plainText));
  return [PREFIX, String(KDF_ITERATIONS), toHex(salt), toHex(nonce), toHex(cipher)].join("$");
}

export function decryptTextWithPassword(blob: string, password: string): { ok: boolean; text?: string; error?: string } {
  const parts = blob.trim().split("$");
  if (parts.length !== 5 || parts[0] !== PREFIX) {
    return { ok: false, error: "加密串格式无效（非 LWLabel LWGCM1 加密格式）" };
  }
  if (!password) return { ok: false, error: "请输入密码" };
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < MIN_KDF_ITERATIONS || iterations > MAX_KDF_ITERATIONS) {
    return { ok: false, error: "加密串参数无效（KDF 迭代次数超出允许范围）" };
  }
  const salt = fromHexStrict(parts[2] ?? "");
  const nonce = fromHexStrict(parts[3] ?? "");
  const cipher = fromHexStrict(parts[4] ?? "");
  if (!salt || salt.length !== SALT_BYTES || !nonce || nonce.length !== NONCE_BYTES || !cipher || cipher.length < 16) {
    return { ok: false, error: "加密串格式损坏（盐值 / 随机数 / 密文长度不正确）" };
  }
  try {
    const key = deriveKey(password, salt, iterations);
    const plain = gcm(key, nonce, AAD).decrypt(cipher);
    return { ok: true, text: new TextDecoder("utf-8", { fatal: true }).decode(plain) };
  } catch {
    return { ok: false, error: "密码错误或密文已被篡改（AES-GCM 认证失败）" };
  }
}

/** 判断文本是否为 LWGCM1 密文块（便于界面展示脱敏提示，不在 UI 明文展示密码）。 */
export function isEncryptedBlob(value: string): boolean {
  return value.trim().startsWith(`${PREFIX}$`);
}
