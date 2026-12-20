-- v0.15 新版首页档案：每个账号一行，修订号防覆盖。
-- Railway 的 Node 服务启动时也会用 CREATE TABLE IF NOT EXISTS 幂等建表。
CREATE TABLE IF NOT EXISTS home_progress (
  user_id    INTEGER PRIMARY KEY,
  revision   INTEGER NOT NULL,
  data       TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
