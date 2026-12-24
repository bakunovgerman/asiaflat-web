import { execFile } from "node:child_process"

const AST_INDEX_BIN = process.env.AST_INDEX_BIN ?? "/opt/homebrew/bin/ast-index"

type TextPart = { type: "text"; text: string }
type ContextEvent = { system: TextPart[] }
type PluginContext = {
  location: { directory: string }
  session: {
    hook(
      name: "context",
      callback: (event: ContextEvent) => Promise<void> | void,
    ): Promise<{ dispose(): Promise<void> | void }>
  }
}

function runUpdate(root: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      AST_INDEX_BIN,
      ["update"],
      { cwd: root, timeout: 60_000, maxBuffer: 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) reject(new Error(stderr.trim() || error.message))
        else resolve(stdout)
      },
    )
  })
}

const plugin = {
  id: "ast-index-freshness",
  async setup(ctx: PluginContext) {
    const root = process.env.AST_INDEX_ROOT || ctx.location.directory
    let inFlight: Promise<string> | null = null

    await ctx.session.hook("context", async (event) => {
      let output = ""
      try {
        inFlight ??= runUpdate(root).finally(() => {
          inFlight = null
        })
        output = await inFlight
      } catch {
        return
      }

      const changed = /Found (\d+) new\/changed files, (\d+) deleted files/.exec(output)
      if (!changed || (changed[1] === "0" && changed[2] === "0")) return

      event.system.push({
        type: "text",
        text: `ast-index was refreshed before this step (${changed[1]} changed, ${changed[2]} deleted files). The code index is current; no need to call update.`,
      })
    })
  },
}

export default plugin
