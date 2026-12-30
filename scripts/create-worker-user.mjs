import { randomBytes, scryptSync } from "node:crypto";

const [username, role] = process.argv.slice(2);
const password = process.env.WORKER_PASSWORD;
if (!username || !["worker", "admin"].includes(role) || !password || password.length < 16) {
  console.error("Set WORKER_PASSWORD (at least 16 characters), then run: node scripts/create-worker-user.mjs <username> <worker|admin>");
  process.exit(1);
}
const salt = randomBytes(24).toString("hex");
const hash = scryptSync(password, Buffer.from(salt, "hex"), 64).toString("hex");
console.log(JSON.stringify({ username, role, salt, hash }));
