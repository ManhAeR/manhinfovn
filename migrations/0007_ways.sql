-- how many of the views came from where, by kind (WAYS in src/news/api.js): {"facebook": 3, "search": 1}. Views from before this column have no kind
ALTER TABLE articles ADD COLUMN ways TEXT NOT NULL DEFAULT '{}';
