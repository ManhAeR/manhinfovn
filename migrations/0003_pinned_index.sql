-- the home page looks for the pinned article on every visit: without this it goes through all of them when none is pinned
CREATE INDEX articles_pinned ON articles (pinned, status, published_at);
