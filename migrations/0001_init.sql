CREATE TABLE circles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slack_channel_id TEXT NOT NULL UNIQUE,
  organizer_slack_ids TEXT NOT NULL,          -- JSON array of Slack user IDs
  cadence TEXT NOT NULL DEFAULT 'manual',      -- 'manual' | 'weekly' | 'biweekly'
  reminder_lead_days INTEGER NOT NULL DEFAULT 2,
  status TEXT NOT NULL DEFAULT 'active',        -- 'active' | 'paused'
  created_at TEXT NOT NULL
);

CREATE TABLE participants (
  id TEXT PRIMARY KEY,
  slack_user_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  circle_id TEXT NOT NULL REFERENCES circles(id),
  intro TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',        -- 'active' | 'paused'
  opt_out_next_round INTEGER NOT NULL DEFAULT 0,
  opted_in_at TEXT NOT NULL,
  UNIQUE (circle_id, slack_user_id)
);

CREATE TABLE rounds (
  id TEXT PRIMARY KEY,
  circle_id TEXT NOT NULL REFERENCES circles(id),
  status TEXT NOT NULL DEFAULT 'scheduled',     -- 'scheduled' | 'paired' | 'closed'
  created_at TEXT NOT NULL,
  paired_at TEXT
);

CREATE TABLE pairs (
  id TEXT PRIMARY KEY,
  round_id TEXT NOT NULL REFERENCES rounds(id),
  circle_id TEXT NOT NULL REFERENCES circles(id),
  member_a_id TEXT NOT NULL REFERENCES participants(id),
  member_b_id TEXT NOT NULL REFERENCES participants(id),
  member_c_id TEXT REFERENCES participants(id),  -- nullable; the odd-one-out trio
  status TEXT NOT NULL DEFAULT 'sent',          -- 'sent' | 'connected' | 'not_yet'
  value_rating INTEGER,                          -- 1..5, nullable (session feedback)
  created_at TEXT NOT NULL
);

CREATE TABLE conversation_starters (
  id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  category TEXT,
  source TEXT NOT NULL DEFAULT 'seed',           -- 'seed' | 'community'
  author_slack_id TEXT,                           -- set for community submissions
  circle_id TEXT REFERENCES circles(id),          -- set for community submissions
  score INTEGER NOT NULL DEFAULT 0,               -- aggregate of starter_votes
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE pair_starters (                       -- starters sent with a pair
  pair_id TEXT NOT NULL REFERENCES pairs(id),
  starter_id TEXT NOT NULL REFERENCES conversation_starters(id),
  PRIMARY KEY (pair_id, starter_id)
);

CREATE TABLE starter_votes (                       -- one vote per person per starter
  starter_id TEXT NOT NULL REFERENCES conversation_starters(id),
  slack_user_id TEXT NOT NULL,
  value INTEGER NOT NULL,                           -- +1 / -1
  PRIMARY KEY (starter_id, slack_user_id)
);

CREATE TABLE circle_wall (
  id TEXT PRIMARY KEY,
  circle_id TEXT NOT NULL REFERENCES circles(id),
  author_slack_id TEXT NOT NULL,
  type TEXT NOT NULL,                              -- 'photo' | 'highlight' | 'question'
  text TEXT,
  image_key TEXT,                                 -- R2 object key for 'photo'
  visible INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE feedback (
  id TEXT PRIMARY KEY,
  from_slack_id TEXT NOT NULL,
  kind TEXT NOT NULL,                             -- 'product_idea' | 'bug'
  text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',             -- 'new' | 'triaged'
  created_at TEXT NOT NULL
);

CREATE INDEX idx_participants_circle ON participants(circle_id, status);
CREATE INDEX idx_pairs_round ON pairs(round_id);
CREATE INDEX idx_pairs_members ON pairs(member_a_id, member_b_id);
CREATE INDEX idx_rounds_circle ON rounds(circle_id, created_at);
