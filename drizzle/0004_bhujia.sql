CREATE TABLE IF NOT EXISTS bhujia_players (
 id TEXT PRIMARY KEY NOT NULL,
 alias TEXT NOT NULL UNIQUE,
 google INTEGER NOT NULL CHECK (google IN (0,1))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS bhujia_sessions (
 digest TEXT PRIMARY KEY NOT NULL,
 player TEXT NOT NULL REFERENCES bhujia_players(id) ON DELETE CASCADE,
 expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS bhujia_session_player ON bhujia_sessions(player);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS bhujia_session_expiry ON bhujia_sessions(expires);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS bhujia_challenges (
 digest TEXT PRIMARY KEY NOT NULL,
 session_hash TEXT NOT NULL,
 expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS bhujia_challenge_expiry ON bhujia_challenges(expires);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS bhujia_runs (
 session_hash TEXT PRIMARY KEY NOT NULL REFERENCES bhujia_sessions(digest) ON DELETE CASCADE,
 digest TEXT NOT NULL,
 day TEXT NOT NULL,
 level INTEGER NOT NULL CHECK (level BETWEEN 1 AND 12),
 started INTEGER NOT NULL,
 expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS bhujia_run_expiry ON bhujia_runs(expires);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS bhujia_bests (
 day TEXT NOT NULL,
 player TEXT NOT NULL REFERENCES bhujia_players(id) ON DELETE CASCADE,
 level INTEGER NOT NULL CHECK (level BETWEEN 1 AND 12),
 points INTEGER NOT NULL CHECK (points BETWEEN 300 AND 750),
 earned INTEGER NOT NULL,
 PRIMARY KEY (day,player,level)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS bhujia_best_player ON bhujia_bests(player);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS bhujia_pairs (
 digest TEXT PRIMARY KEY NOT NULL,
 session_hash TEXT NOT NULL UNIQUE REFERENCES bhujia_sessions(digest) ON DELETE CASCADE,
 expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS bhujia_pair_expiry ON bhujia_pairs(expires);
