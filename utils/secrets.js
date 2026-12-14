// Encrypts per-server secrets (Roblox API keys) before they are saved to MongoDB.
// Set SECRETS_KEY (any long random string) to turn it on. Without it keys are stored as plain text.
const crypto = require("node:crypto");
const { SECRETS_KEY } = require("./botConfig");

const PREFIX = "enc:v1:";
const key = SECRETS_KEY ? crypto.createHash("sha256").update(String(SECRETS_KEY)).digest() : null;

function encrypt(plain) {
  if (!plain || !key) return plain;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

function decrypt(stored) {
  if (!stored || !String(stored).startsWith(PREFIX)) return stored;
  if (!key) throw new Error("A saved API key is encrypted but SECRETS_KEY is not set.");
  const raw = Buffer.from(String(stored).slice(PREFIX.length), "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}

module.exports = { encrypt, decrypt, enabled: Boolean(key) };
