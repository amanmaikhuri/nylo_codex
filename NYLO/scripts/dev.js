import "dotenv/config";
import { spawn } from "node:child_process";
import { resolve } from "node:path";

const port = Number(process.env.PORT || 4000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error("Nylo development server could not start: PORT must be an integer from 1 to 65535.");
  process.exit(1);
}

const apiHealthUrl = `http://127.0.0.1:${port}/api/health`;
const delay = ms => new Promise(resolveDelay => setTimeout(resolveDelay, ms));
let stopping = false;
let apiProcess = null;
let viteProcess = null;

async function isApiReady() {
  try {
    const response = await fetch(apiHealthUrl, { signal: AbortSignal.timeout(800) });
    const body = await response.json();
    return response.ok && body.status === "ok";
  } catch {
    return false;
  }
}

function getVitePort(args) {
  const valueIndex = args.indexOf("--port");
  const inlineValue = args.find(value => value.startsWith("--port="));
  const configured = inlineValue ? inlineValue.slice("--port=".length) : valueIndex >= 0 ? args[valueIndex + 1] : "5173";
  const candidate = Number(configured);
  return Number.isInteger(candidate) && candidate > 0 && candidate <= 65535 ? candidate : 5173;
}

async function isViteAlreadyRunning(port) {
  for (const host of ["http://localhost", "http://127.0.0.1"]) {
    try {
      const response = await fetch(`${host}:${port}/`, { signal: AbortSignal.timeout(800) });
      const html = await response.text();
      if (response.ok && html.includes("/@vite/client")) return true;
    } catch { /* Try the other local address. */ }
  }
  return false;
}

function stopChildren(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  for (const child of [viteProcess, apiProcess]) {
    if (child && child.exitCode === null && !child.killed) child.kill();
  }
}

process.once("SIGINT", () => stopChildren(0));
process.once("SIGTERM", () => stopChildren(0));

if (await isApiReady()) {
  console.log(`Using the Nylo API already listening on port ${port}.`);
} else {
  console.log(`Starting the Nylo API and waiting for port ${port}…`);
  apiProcess = spawn(process.execPath, ["--watch", "server/local.js"], { stdio: "inherit" });
  apiProcess.once("error", error => {
    console.error("Nylo API process could not start:", error?.code || error?.name || "Error");
    stopChildren(1);
  });
  apiProcess.once("exit", (code, signal) => {
    if (stopping) return;
    console.error("Nylo API stopped before Vite was ready.", signal || code || "");
    stopChildren(code || 1);
  });

  const deadline = Date.now() + 60_000;
  let ready = false;
  while (!stopping && Date.now() < deadline) {
    if (await isApiReady()) { ready = true; break; }
    await delay(300);
  }
  if (!stopping && !ready) {
    console.error(`Nylo API did not become ready at ${apiHealthUrl}. Check the API startup output and PORT.`);
    stopChildren(1);
  }
}

if (!stopping) {
  const viteArgs = process.argv.slice(2);
  const vitePort = getVitePort(viteArgs);
  if (await isViteAlreadyRunning(vitePort)) {
    console.log(`Vite is already serving this project on port ${vitePort}; the API is ready for it.`);
  } else {
    viteProcess = spawn(process.execPath, [resolve("node_modules/vite/bin/vite.js"), ...viteArgs], { stdio: "inherit" });
    viteProcess.once("error", error => {
      console.error("Vite could not start:", error?.code || error?.name || "Error");
      stopChildren(1);
    });
    viteProcess.once("exit", (code, signal) => {
      if (!stopping) stopChildren(signal ? 1 : (code || 0));
    });
  }
}
