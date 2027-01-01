-- The owner's machine that runs the writing assistant (src/heartbeat.js): one row. seen_at: its last signal, ISO time in UTC.
-- state: 'on' is being watched, 'told' went quiet and the message was sent, 'off' was closed by the owner.
-- chat: the Telegram group to tell, '' while the bot of this site cannot write there.
CREATE TABLE heartbeat (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  seen_at TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('on', 'told', 'off')),
  chat TEXT NOT NULL DEFAULT ''
);
