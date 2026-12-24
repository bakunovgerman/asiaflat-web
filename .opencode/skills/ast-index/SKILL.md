---
name: ast-index
description: Use for any code search or navigation in this repository - find a symbol, class, function, file, usages, references, callers, implementations, class hierarchy, module dependencies, project structure, or understand how code works. Runs the ast-index CLI before grep or bulk file reads.
---

# ast-index CLI — code search in ThaiNest Web

Use the installed `ast-index` CLI through the shell as the PRIMARY code search
tool. Do not use `grep`, `glob`, or whole-file reads first for TypeScript/TSX,
JavaScript, CSS, or other indexed source files.

## Core rules

1. **Use `ast-index` first** for every code search or navigation task.
2. **Do NOT run grep "for completeness"** after `ast-index` already returned
   results.
3. **Do NOT re-read whole files** returned by `--with-content`; use `read` only
   for slices that were not returned or files outside the index (Markdown,
   JSON, configs, lock files).
4. **Fallback to `grep`/`glob`/`read` only when:**
   - searching Markdown, docs, configs, fixtures, logs, or other plain text;
   - searching regex patterns, string literals inside code, or comments;
   - `ast-index` returns nothing or errors.
5. The `.opencode/plugins/ast-index-freshness.ts` plugin runs
   `ast-index update` automatically before model steps, so the index is kept
   fresh. Do not call `update` yourself unless the plugin failed. If the index
   is missing, run `ast-index rebuild` once.

Run commands from the project root (`/Users/germanbakunov/Desktop/Projects/thainest-web`).

## Pick the command by what you know

- **Intent / question / unfamiliar area** → `ast-index explore "<query>"`.
  Ranks symbols, prints source and outline with line ranges; use `--rwr` to
  re-rank with call/inheritance graph, `--max-files N` to limit output.
  ```sh
  ast-index explore "AI search request validation"
  ast-index explore "catalog filters merge" --rwr
  ```
- **Exact identifier or partial name** →
  `ast-index search "<name>" --with-content` for files + symbols, or
  `ast-index symbol "<name>" --with-content` / `ast-index class "<name>"`.
  Add `--fuzzy` if the exact name is unknown, `--in-file <path>` or
  `--module <path>` to scope.
  ```sh
  ast-index search "searchWithDeepSeek" --with-content
  ast-index symbol "normalizeAiResponse"
  ast-index class "CatalogShell"
  ```
- **File structure before reading a large file** →
  `ast-index outline "<path>"` (shows symbols with line ranges), then
  `ast-index imports "<path>"` if needed.
- **Who uses / calls / implements a symbol** →
  `ast-index usages "<Symbol>"`, `ast-index refs "<Symbol>"`,
  `ast-index callers "<function>"`, `ast-index call-tree "<function>"`,
  `ast-index implementations "<Parent>"`, `ast-index hierarchy "<Class>"`.
- **Dependencies / architecture / changes** →
  `ast-index module <pattern>`, `ast-index deps <module>`,
  `ast-index dependents <module>`, `ast-index map`, `ast-index conventions`,
  `ast-index changed`, `ast-index todo`, `ast-index deprecated`.
- **Symbol graph** (if built) → `ast-index graph dependents <Symbol>`,
  `ast-index graph impact <Symbol>`, `ast-index graph dependencies <Symbol>`.

## Output

Default output is plain text tailored for reading. Add `--format json` only
when piping into `jq` or processing programmatically. Respect result limits:
use `--limit N` when a query is broad, and narrow with `--module`, `--in-file`,
or `--type` instead of dumping huge results.

## Typical workflow

1. `ast-index explore "<what I need>"` to understand the area.
2. `ast-index symbol`/`search` with `--with-content` for the exact definition.
3. `ast-index usages`/`refs`/`callers` before changing a shared symbol.
4. `ast-index outline` before reading any file longer than 500 lines.
5. Read only the remaining lines not covered by ast-index output.
