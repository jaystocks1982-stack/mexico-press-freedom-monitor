-- Article thumbnails: nullable image_url column on articles.
-- Safe to run multiple times. Run in the Supabase SQL Editor if the live
-- table predates this column:
ALTER TABLE public.articles ADD COLUMN IF NOT EXISTS image_url text;
