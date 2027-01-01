-- D1 counts every row a query goes through (5 million a day on the free plan), so each list is read by an index:
-- the pages of a category, the newest ones for the admin page and the assistant, what the assistant puts on the web in a day.
CREATE INDEX articles_by_category ON articles (category, status, published_at DESC, id DESC);
CREATE INDEX articles_by_created ON articles (created_at DESC, id DESC);
CREATE INDEX articles_by_ai ON articles (ai, published_at);
