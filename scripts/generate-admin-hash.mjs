// Utility script: generates a scrypt hash from a plaintext password.
// Usage: node scripts/generate-admin-hash.mjs <your-password>
// Copy the output hash into your .env as ADMIN_SECRET_HASH=<hash>

import crypto from "node:crypto";

const password = process.argv[2];
if (!password) {
  console.error("Uso: node scripts/generate-admin-hash.mjs <tu-clave-secreta>");
  console.error("Ejemplo: node scripts/generate-admin-hash.mjs MiClaveSegura123");
  process.exit(1);
}

const N = 32768;
const r = 8;
const p = 1;
const keyLength = 64;

const salt = crypto.randomBytes(32);
const derived = crypto.scryptSync(password, salt, keyLength, { N, r, p, maxmem: 64 * 1024 * 1024 });

const hash = `scrypt$${N}$${r}$${p}$${salt.toString("base64")}$${derived.toString("base64")}`;

console.log("");
console.log("┌─────────────────────────────────────────────────────┐");
console.log("│  Hash scrypt generado para ADMIN_SECRET_HASH       │");
console.log("└─────────────────────────────────────────────────────┘");
console.log("");
console.log(hash);
console.log("");
console.log("Copia la línea anterior en tu archivo .env como:");
console.log(`ADMIN_SECRET_HASH=${hash}`);
console.log("");
