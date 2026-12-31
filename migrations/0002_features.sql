-- pinned: 1 for the one article that leads the home page. edited_at: the last change of the words while on the web.
-- views: readers counted by js/tin.js, a rough number. reason: why the owner turned a draft down, for the assistant to read.
-- An article with status "published" and a published_at still to come is a planned one: it shows by itself from that time.
ALTER TABLE articles ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
ALTER TABLE articles ADD COLUMN edited_at TEXT;
ALTER TABLE articles ADD COLUMN views INTEGER NOT NULL DEFAULT 0;
ALTER TABLE articles ADD COLUMN reason TEXT NOT NULL DEFAULT '';
-- what the owner would like the assistant to write about
CREATE TABLE topics (id INTEGER PRIMARY KEY, text TEXT NOT NULL, created_at TEXT NOT NULL);
