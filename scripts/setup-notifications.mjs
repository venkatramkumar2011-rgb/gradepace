#!/usr/bin/env node
// Creates the secret keys GradePace needs (Canvas token encryption, the cron
// secret and the phone-notification keys) and writes
// them to notifications.env, ready to import into Vercel
// (Project → Settings → Environment Variables → Import .env).
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import webpush from "web-push";

const file = "notifications.env";
if (existsSync(file) && !process.argv.includes("--force")) {
  console.log(`${file} already exists. Keep using it, or run with --force to make new keys`);
  console.log("(new keys switch off notifications on every device until they turn them on again).");
  process.exit(0);
}

const { publicKey, privateKey } = webpush.generateVAPIDKeys();
const lines = [
  "# GradePace phone notifications. Keep this file private; don't share or commit it.",
  `VAPID_PUBLIC_KEY=${publicKey}`,
  `VAPID_PRIVATE_KEY=${privateKey}`,
  `TOKEN_ENCRYPTION_KEY=${randomBytes(32).toString("base64")}`,
  `CRON_SECRET=${randomBytes(24).toString("base64url")}`,
  "",
];
writeFileSync(file, lines.join("\n"), { mode: 0o600 });

const cron = lines.find((l) => l.startsWith("CRON_SECRET=")).split("=")[1];
console.log(`Created ${file}.`);
console.log("");
console.log("1. In Vercel: your project → Settings → Environment Variables → Import .env, choose this file.");
console.log("2. In cron-job.org, add this request header to the job:");
console.log(`   Authorization: Bearer ${cron}`);
