// @vitest-environment node
import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

function walk(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(full));
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !entry.name.endsWith(".test.ts") &&
      !entry.name.endsWith(".test.tsx")
    ) {
      files.push(full);
    }
  }
  return files;
}

describe("DeepSeek isolation", () => {
  it("серверный модуль DeepSeek помечен server-only", () => {
    const content = fs.readFileSync(
      path.resolve("src/lib/ai/deepseek.ts"),
      "utf8",
    );
    expect(content).toContain('import "server-only"');
    expect(content).toContain("/chat/completions");
  });

  it("клиентские модули не вызывают DeepSeek напрямую", () => {
    const roots = ["src/components", "src/app", "src/lib/analytics"];
    const offenders: string[] = [];
    for (const root of roots) {
      for (const file of walk(root)) {
        const content = fs.readFileSync(file, "utf8");
        const isClient =
          content.trimStart().startsWith('"use client"') ||
          content.trimStart().startsWith("'use client'");
        if (!isClient) continue;
        if (/deepseek|chat\/completions|api\.deepseek/i.test(content)) {
          offenders.push(file);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("только серверный роут импортирует deepseek-модуль", () => {
    const all = walk("src");
    const importers = all.filter((file) => {
      const content = fs.readFileSync(file, "utf8");
      return (
        file !== path.resolve("src/lib/ai/deepseek.ts") &&
        /@\/lib\/ai\/deepseek|\.\/deepseek/.test(content)
      );
    });
    expect(importers.map((file) => path.relative(process.cwd(), file))).toEqual(
      [path.join("src", "app", "api", "ai", "search", "route.ts")],
    );
  });
});
