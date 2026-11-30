import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.platform === 'win32') {
  const dir = dirname(fileURLToPath(import.meta.url));
  const scriptPath = join(dir, 'build.ps1');
  if (existsSync(scriptPath)) {
    execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}"`, {
      stdio: 'inherit',
    });
  }
} else {
  process.stdout.write(`[print-service] Skipping Windows C# compilation on ${process.platform}.\n`);
}
