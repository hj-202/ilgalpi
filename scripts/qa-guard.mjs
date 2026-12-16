/**
 * 운영 QA 표준 하니스(Chrome DevTools Protocol). 사용법은 docs/QA_PROCEDURE.md 참고.
 * 이중 안전장치: ① URL에 ?qa=1(앱이 Mixpanel 수집을 끈다) ② Mixpanel 요청 네트워크 차단 + sendBeacon 무력화.
 * 반드시 `qaUrl()`로 만든 주소로 처음 접속하고, 끝나면 `mpRequests`(시도된 Mixpanel 요청)가 0건인지 확인한다.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** QA 주소: 어떤 주소든 ?qa=1을 붙인다 */
export function qaUrl(url) {
  const u = new URL(url);
  u.searchParams.set("qa", "1");
  return u.toString();
}
export async function launch(port) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ilgalpi-qa-"));
  const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, "--no-first-run", "--window-size=393,900", "about:blank"], { stdio: "ignore" });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let ver; for (let i = 0; i < 50; i++) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (ver.length) break; } catch {} await sleep(200); }
  const ws = new WebSocket(ver.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = new Map(); const mpRequests = [];
  ws.onmessage = async (m) => { const d = JSON.parse(m.data);
    if (d.id) { pending.get(d.id)?.(d); pending.delete(d.id); }
    if (d.method === "Network.requestWillBeSent" && /mixpanel\.com/.test(d.params.request.url)) mpRequests.push(d.params.request.url);
    if (d.method === "Fetch.requestPaused") { send("Fetch.failRequest", { requestId: d.params.requestId, errorReason: "BlockedByClient" }).catch(() => {}); } };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, (d) => (d.error ? rej(new Error(d.error.message)) : res(d.result))); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (e) => { const r = await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
  await send("Fetch.enable", { patterns: [{ urlPattern: "*mixpanel.com*" }] });
  await send("Network.setBlockedURLs", { urls: ["*mixpanel.com*"] });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "navigator.sendBeacon = () => false;" });
  return { send, ev, sleep, mpRequests, close: () => { chrome.kill(); } };
}
