CREATE TABLE IF NOT EXISTS fb(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT UNIQUE NOT NULL,
  at INTEGER NOT NULL,
  topic TEXT, text TEXT NOT NULL, email TEXT,
  region TEXT, lang TEXT, ver TEXT, ctx TEXT, iph TEXT,
  reply TEXT, reply_at INTEGER, done INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS fb_iph_at ON fb(iph, at);
-- 1.3 "Rode here today": short rider reports (preset choices only, no free text), kept 7 days.
CREATE TABLE IF NOT EXISTS rr(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT UNIQUE NOT NULL,
  spot TEXT NOT NULL, at INTEGER NOT NULL,
  surf TEXT NOT NULL, vote INTEGER NOT NULL,
  lang TEXT, iph TEXT, flags INTEGER DEFAULT 0, hidden INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS rr_spot_at ON rr(spot, at);
CREATE INDEX IF NOT EXISTS rr_iph_at ON rr(iph, at);
CREATE TABLE IF NOT EXISTS rrflag(rid INTEGER NOT NULL, iph TEXT NOT NULL, PRIMARY KEY(rid, iph));
