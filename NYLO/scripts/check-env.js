import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envPath = path.join(projectRoot, ".env");
const failures = [];

if (!fs.existsSync(envPath)) {
  failures.push("Missing .env file. Copy .env.example to .env.");
} else {
  const config = dotenv.parse(fs.readFileSync(envPath));
  const required = ["MONGODB_URI", "JWT_SECRET", "ADMIN_EMAIL", "ADMIN_PASSWORD"];
  for (const key of required) if (!String(config[key] || "").trim()) failures.push(`Missing ${key}.`);

  const port = Number(config.PORT || 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) failures.push("PORT must be an integer from 1 to 65535.");

  const mongoUri = String(config.MONGODB_URI || "").trim();
  if (mongoUri && !/^mongodb(?:\+srv)?:\/\//i.test(mongoUri)) failures.push("MONGODB_URI must use mongodb:// or mongodb+srv://.");

  const jwtSecret = String(config.JWT_SECRET || "");
  if (jwtSecret && Buffer.byteLength(jwtSecret, "utf8") < 32) failures.push("JWT_SECRET must be at least 32 bytes.");

  const email = String(config.ADMIN_EMAIL || "").trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) failures.push("ADMIN_EMAIL must be a valid email address.");

  const adminPassword = String(config.ADMIN_PASSWORD || "");
  const passwordBytes = Buffer.byteLength(adminPassword, "utf8");
  if (adminPassword && passwordBytes < 12) failures.push("ADMIN_PASSWORD must be at least 12 bytes.");
  if (adminPassword && passwordBytes > 72) failures.push("ADMIN_PASSWORD must be no more than 72 bytes.");
  if (adminPassword && jwtSecret && adminPassword === jwtSecret) failures.push("ADMIN_PASSWORD and JWT_SECRET must be different.");
}

if (failures.length) {
  console.error("Nylo configuration check failed:");
  for (const failure of failures) console.error("- " + failure);
  console.error("Credential values are not displayed.");
  process.exitCode = 1;
} else {
  console.log("Nylo configuration is complete and passed the local checks. Credential values are not displayed.");
}
