CREATE TABLE IF NOT EXISTS feedback (
 id TEXT PRIMARY KEY,
 created_at TEXT NOT NULL,
 name TEXT NOT NULL,
 email TEXT NOT NULL,
 subject TEXT NOT NULL,
 message TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS feedback_created_at ON feedback(created_at);
CREATE TABLE IF NOT EXISTS feedback_notifications (id TEXT PRIMARY KEY, status TEXT NOT NULL, http_status INTEGER, error_code INTEGER, message_id TEXT);
