import { execSync } from "node:child_process";
import { createHash } from "node:crypto";

export function deriveRoomId(explicit?: string): string {
  if (explicit) return explicit;

  try {
    const gitRoot = execSync("git rev-parse --show-toplevel", {
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
    return createHash("sha256").update(gitRoot).digest("hex").slice(0, 16);
  } catch {
    const cwd = process.cwd();
    return createHash("sha256").update(cwd).digest("hex").slice(0, 16);
  }
}
