-- Marks a pair once its feedback DM went out, so a double-fired workflow never asks twice.
ALTER TABLE pairs ADD COLUMN feedback_sent_at TEXT;
