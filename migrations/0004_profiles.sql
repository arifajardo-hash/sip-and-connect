-- One profile per Slack user (not per Circle): an optional photo, kept in R2 under profile/<slack id>/.
CREATE TABLE IF NOT EXISTS profiles (
  slack_user_id TEXT PRIMARY KEY,
  photo_key TEXT,
  updated_at TEXT NOT NULL
);
