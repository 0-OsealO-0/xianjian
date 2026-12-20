/* 测试专用预加载：把 store.mjs 的 Cloudflare D1 HTTP 请求转给本机临时 SQLite。
 * 只在 `node --import tools/test/fake-d1-preload.mjs ...` 时生效，生产代码不会引用它。
 * 不联网、不使用任何真实令牌；Cloudflare URL、POST 形状与返回结构保持与 D1 一致。
 */
import { DatabaseSync } from "node:sqlite";

const realFetch = globalThis.fetch;
const dbPath = process.env.XJ_FAKE_D1_DB;
const endpoint = "https://api.cloudflare.com/client/v4/accounts/";
if (dbPath) {
  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith(endpoint) || init.method !== "POST") return realFetch(input, init);
    try {
      const body = JSON.parse(init.body);
      if (!/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|PRAGMA|WITH)\b/i.test(body.sql)) {
        throw new Error("unexpected test SQL");
      }
      const db = new DatabaseSync(dbPath);
      let rows = [];
      let changes = 0;
      let lastRowId = 0;
      try {
        const stmt = db.prepare(body.sql);
        if (/^\s*(SELECT|PRAGMA|WITH)\b/i.test(body.sql)) {
          rows = stmt.all(...(body.params || []));
        } else {
          const info = stmt.run(...(body.params || []));
          changes = Number(info.changes) || 0;
          lastRowId = Number(info.lastInsertRowid) || 0;
        }
      } finally {
        db.close();
      }
      return new Response(
        JSON.stringify({
          success: true,
          result: [{ results: rows, success: true, meta: { changes, last_row_id: lastRowId, served_by: "test-d1" } }],
          errors: [],
          messages: [],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    } catch (e) {
      return new Response(JSON.stringify({ success: false, errors: [{ message: String(e.message) }] }), {
        status: 400,
        headers: { "content-type": "application/json" },
      });
    }
  };
}
