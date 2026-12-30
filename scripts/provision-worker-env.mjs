import { randomBytes, scryptSync } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const directory = process.argv[2];
if (!directory) {
  console.error("Usage: node scripts/provision-worker-env.mjs <private-directory>");
  process.exit(1);
}
const password = () => randomBytes(24).toString("base64url");
const makeUser = (username, role) => {
  const plain = password();
  const salt = randomBytes(24).toString("hex");
  const hash = scryptSync(plain, Buffer.from(salt, "hex"), 64).toString("hex");
  return { plain, entry: { username, role, salt, hash } };
};
const admin = makeUser("shivam", "admin");
const worker = makeUser("field-worker", "worker");
const env = {
  WORKER_USERS_JSON: JSON.stringify([admin.entry, worker.entry]),
  WORKER_SESSION_SECRET: randomBytes(48).toString("base64url"),
  CRON_SECRET: randomBytes(32).toString("base64url"),
  METRICS_TOKEN: randomBytes(32).toString("base64url"),
};
mkdirSync(directory, { recursive: true });
if (existsSync(join(directory, "worker-access.txt")) || existsSync(join(directory, "vercel-env.json"))) throw new Error("Provisioning files already exist. Move them before generating new credentials.");
writeFileSync(join(directory, "vercel-env.json"), JSON.stringify(env));
writeFileSync(join(directory, "worker-access.txt"), `Civic Signal production worker access\nAdmin username: ${admin.entry.username}\nAdmin password: ${admin.plain}\nWorker username: ${worker.entry.username}\nWorker password: ${worker.plain}\n\nKeep these passwords private. Rotate them if this file is shared.\n`);
console.log(`Wrote private worker access and deployment values to ${directory}`);
