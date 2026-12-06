// Turns the app's answers JSON into a standardized record by running data_layer's own converter
// (answers_to_record.py), so intake records go through exactly the same standardization as built records.
// Needs python3 with pandas on the server machine.
import { spawn } from "node:child_process";
import path from "node:path";

import { DATA_LAYER } from "../data.ts";
import type { CaseRecord } from "./load.ts";

export type Converter = (answers: unknown) => Promise<CaseRecord>;

/** The answers were rejected by the converter (unknown question, bad option...): the caller's fault. */
export class ConvertError extends Error {}
/** The converter couldn't run (no python3, missing pandas, timeout): the server's fault. */
export class ConverterUnavailable extends Error {}

const SCRIPT = path.join(DATA_LAYER, "intake", "answers_to_record.py");
const TIMEOUT_MS = 10_000;

export function pythonConverter(python = process.env.PYTHON ?? "python3", script = SCRIPT): Converter {
  return (answers) =>
    new Promise((resolve, reject) => {
      const child = spawn(python, [script, "-"], { stdio: ["pipe", "pipe", "pipe"] });
      let out = "";
      let err = "";
      const timer = setTimeout(() => {
        child.kill();
        reject(new ConverterUnavailable("The intake converter took too long"));
      }, TIMEOUT_MS);
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (err += d));
      child.on("error", (e: NodeJS.ErrnoException) => {
        clearTimeout(timer);
        reject(new ConverterUnavailable(e.code === "ENOENT" ? `${python} was not found on the server` : e.message));
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        if (code === 0) {
          try { return resolve(JSON.parse(out)); } catch { return reject(new ConverterUnavailable("The converter returned invalid JSON")); }
        }
        // The converter's own message is the last line of the traceback, e.g. "ValueError: unknown question 'x'".
        const last = err.trim().split("\n").at(-1) ?? "";
        if (/ModuleNotFoundError|ImportError/.test(last)) return reject(new ConverterUnavailable(`The converter can't run: ${last}`));
        reject(new ConvertError(last.replace(/^\w+(?:Error|Exception): /, "") || `converter exited with code ${code}`));
      });
      child.stdin.end(JSON.stringify(answers));
    });
}
