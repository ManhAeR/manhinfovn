-- the picture that stands for the article: at its top, in the lists, and when its link is shared; /tep/… or '' for none
ALTER TABLE articles ADD COLUMN image TEXT NOT NULL DEFAULT '';
