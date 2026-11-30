/**
 * Generate a bcrypt password hash for ADMIN_PASSWORD_HASH.
 *
 * Usage:
 *   npm run admin:hash -- "your-strong-password"
 *   or run `npm run admin:hash` and enter password when prompted.
 */

import readline from "node:readline";
import bcrypt from "bcryptjs";

const COST_ROUNDS = 12;

function promptPassword() {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question("Enter admin password to hash: ", (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

async function main() {
  const argPassword = process.argv[2];
  const password = argPassword ?? (await promptPassword());

  if (!password || String(password).length < 8) {
    console.error("Error: Password must be at least 8 characters.");
    process.exit(1);
  }

  const hash = await bcrypt.hash(String(password), COST_ROUNDS);
  const escapedForNextEnv = hash.replace(/\$/g, "\\$");
  console.log("\nAdd this to your server-side .env (never NEXT_PUBLIC_):");
  console.log(`ADMIN_PASSWORD_HASH=${escapedForNextEnv}\n`);
}

main().catch((err) => {
  console.error("Failed to generate hash:", err);
  process.exit(1);
});
