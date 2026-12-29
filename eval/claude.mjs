import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";

/** Uses CLAUDE_CLI, then the copy inside the VS Code extension, then `claude` on the PATH. */
function findCli() {
  if (process.env.CLAUDE_CLI) return process.env.CLAUDE_CLI;
  const dir = path.join(homedir(), ".vscode/extensions");
  const newest = (existsSync(dir) ? readdirSync(dir) : [])
    .filter((d) => d.startsWith("anthropic.claude-code-"))
    .sort((a, b) => b.localeCompare(a, "en", { numeric: true }))
    .map((d) => path.join(dir, d, "resources/native-binary/claude"))
    .find(existsSync);
  return newest ?? "claude";
}

/** One question to Claude through Claude Code: no tools, no project files, no saved session. */
export function askClaude({ model, system, prompt, schema, timeout }) {
  const args = [
    "-p", "--model", model, "--system-prompt", system, "--json-schema", JSON.stringify(schema), "--output-format", "json",
    "--tools", "", "--safe-mode", "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence",
  ];
  const { OPENROUTER_API_KEY, OPENROUTER_JUDGE_API_KEY, ...env } = process.env;
  return new Promise((resolve, reject) => {
    const child = spawn(findCli(), args, { cwd: tmpdir(), env, timeout });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => reject(new Error(`Claude Code couldn't start: ${e.message}`)));
    child.on("close", (code) => {
      let answer;
      try {
        answer = JSON.parse(out);
      } catch {
        return reject(new Error(`Claude Code gave no answer (exit ${code}). ${(err || out).trim().slice(0, 200)}`));
      }
      if (answer.is_error || !answer.structured_output) return reject(new Error(`Claude Code: ${String(answer.result ?? answer.subtype).slice(0, 200)}`));
      if (!answer.modelUsage?.[model]) return reject(new Error(`Claude Code didn't use ${model}.`));
      resolve(answer.structured_output);
    });
    child.stdin.end(prompt);
  });
}
