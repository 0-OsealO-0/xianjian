/* 先见 · v0.15 新版同步的 D1 契约测试（不联网、不碰生产库）。
 * 通过 fake-d1-preload 把 Cloudflare D1 HTTP API 接到临时 SQLite，
 * 用真正的 server.mjs + store.mjs 的 usingD1 分支验证建表、原子写入、隔离与删号清理。
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SERVER = path.join(ROOT, "大报告", "服务", "server.mjs");
const PRELOAD = pathToFileURL(path.join(import.meta.dirname, "fake-d1-preload.mjs")).href;

let child = null;
let base = "";
let dir = "";
let d1File = "";
let cookie = "";

/* 读取临时 D1 的持久化结果；只用于确认服务端真的写入/清理。 */
function d1Check(sql, params = []) {
  const db = new DatabaseSync(d1File);
  try {
    return db.prepare(sql).all(...params);
  } finally {
    db.close();
  }
}

before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "xianjian-d1-test-"));
  d1File = path.join(dir, "fake-d1.sqlite");
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("D1 临时实例 20 秒内没起来")), 20_000);
    child = spawn(process.execPath, ["--import", PRELOAD, SERVER], {
      cwd: ROOT,
      env: {
        ...process.env,
        PORT: "0",
        HOST: "127.0.0.1",
        XJ_LOCAL_ONLY: "",
        XIANJIAN_DATA_DIR: path.join(dir, "local-unused"),
        CLOUDFLARE_API_TOKEN: "test-only-fake-token",
        CLOUDFLARE_ACCOUNT_ID: "test-account",
        D1_DATABASE_ID: "test-database",
        XJ_FAKE_D1_DB: d1File,
        BILI_COOKIE: "",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    const onData = (s) => {
      out += s;
      const m = /http:\/\/127\.0\.0\.1:(\d+)\//.exec(out);
      if (m && !base) {
        clearTimeout(timer);
        base = "http://127.0.0.1:" + m[1];
        resolve();
      }
    };
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", onData);
    child.stdout.on("data", onData);
    child.on("exit", (code) => {
      if (!base) {
        clearTimeout(timer);
        reject(new Error("D1 临时实例提前退出（" + code + "）：\n" + out));
      }
    });
  });
});

after(async () => {
  if (child && child.exitCode === null) {
    child.kill();
    await new Promise((resolve) => child.once("exit", resolve));
  }
  if (dir) await rm(dir, { recursive: true, force: true });
});

async function api(pathname, { method = "GET", body, owner } = {}) {
  const headers = {};
  if (owner) headers["x-home-owner"] = owner;
  if (cookie) headers.cookie = "xj_sid=" + cookie;
  if (body !== undefined) headers["content-type"] = "application/json";
  const r = await fetch(base + pathname, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
  for (const raw of r.headers.getSetCookie ? r.headers.getSetCookie() : []) {
    const m = /^xj_sid=([^;]*)/.exec(raw);
    if (m) cookie = m[1] ? decodeURIComponent(m[1]) : "";
  }
  const text = await r.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = text;
  }
  return { status: r.status, body: parsed, contentType: r.headers.get("content-type") || "" };
}

test("D1 模式启用新版同步：自动建表、原子写入、账号隔离与删号清理", async () => {
  const health = await api("/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.body.db, "d1", "测试应实际走 usingD1 分支");

  const pathname = "/api/home-progress";
  const password = "d1-sync-test-password";
  assert.equal((await api(pathname)).status, 401, "未登录应拒绝");
  const register = async (email) => {
    const r = await api("/api/register", { method: "POST", body: { email, password } });
    assert.equal(r.status, 200);
    return (await api("/api/me")).body.user.owner;
  };
  const emailA = "d1-sync-a@example.invalid";
  const ownerA = await register(emailA);
  const data = {
    profile: { major: "ee" },
    dir: null,
    keywords: "竞赛",
    units: {},
    goals: {},
    prep: { drafts: { private: "本机草稿" } },
    done: [],
    unresolved: [],
    secret: "排除",
  };
  const put = (owner, revision, patch = {}) =>
    api(pathname, { method: "PUT", owner, body: { data, revision, approved: true, ...patch } });

  assert.equal((await put(ownerA, 0)).status, 403, "未同意不应写入");
  await api("/api/consent", { method: "POST", body: { consented: true }, owner: ownerA });
  assert.equal((await put(ownerA, 0, { approved: false })).status, 400);
  assert.equal((await put(ownerA, 0, { data: { ...data, goals: { broken: {} } } })).status, 400);
  const first = await put(ownerA, 0);
  assert.equal(first.status, 200);
  assert.equal(first.body.revision, 1);
  assert.equal((await put(ownerA, 0)).status, 409, "过期修订号不能覆盖");

  const writes = await Promise.all([put(ownerA, 1), put(ownerA, 1)]);
  assert.deepEqual(writes.map((x) => x.status).sort(), [200, 409], "条件写入只能有一个成功");

  const remote = (await api(pathname, { owner: ownerA })).body;
  assert.equal(remote.revision, 2);
  assert.equal(remote.data.keywords, "竞赛");
  assert.equal(remote.data.secret, undefined);
  assert.equal(remote.data.prep.drafts, undefined);
  assert.equal(d1Check("SELECT COUNT(*) AS n FROM home_progress")[0].n, 1);
  const stored = d1Check("SELECT revision, data FROM home_progress")[0];
  assert.equal(stored.revision, 2);
  assert.equal(JSON.parse(stored.data).secret, undefined);

  await api("/api/progress", { method: "PUT", body: { data: { legacy: true } } });
  assert.equal((await api(pathname, { owner: ownerA })).body.revision, 2, "旧版进度不能覆盖新版档案");
  assert.deepEqual((await api("/api/progress")).body.data, { legacy: true });

  await api("/api/consent", { method: "POST", owner: ownerA, body: { consented: false } });
  assert.equal((await put(ownerA, 2)).status, 403, "撤回同意后立即停止新版写入");

  await api("/api/logout", { method: "POST", owner: ownerA });
  const ownerB = await register("d1-sync-b@example.invalid");
  assert.equal((await api(pathname, { owner: ownerA })).status, 409, "旧账号标识应被拒绝");
  assert.equal((await api(pathname, { owner: ownerB })).body.data, null);
  assert.equal((await put(ownerA, 2)).status, 409);

  await api("/api/login", { method: "POST", body: { email: emailA, password } });
  assert.equal((await api(pathname, { owner: ownerA })).body.revision, 2);
  assert.equal((await api("/api/me", { method: "DELETE" })).status, 200);
  assert.equal(d1Check("SELECT COUNT(*) AS n FROM home_progress")[0].n, 0, "删号应清理 D1 中的新版档案");
  assert.equal((await api("/api/login", { method: "POST", body: { email: emailA, password } })).status, 401);
  const again = await register(emailA);
  assert.equal((await api(pathname, { owner: again })).body.data, null, "重新注册不能看到旧数据");
});
