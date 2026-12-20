-- Mesumer Frauengilde: dauerhafte Sortierung der Galerie
-- Einmal im Supabase SQL Editor ausführen.

ALTER TABLE public.gallery
  ADD COLUMN IF NOT EXISTS sort_order integer,
  ADD COLUMN IF NOT EXISTS album_sort_order integer;

-- Bestehende Bilder erhalten eine stabile Reihenfolge innerhalb ihres Albums.
WITH ranked AS (
  SELECT id,
         row_number() OVER (
           PARTITION BY COALESCE(NULLIF(BTRIM(album_name), ''), 'Allgemein')
           ORDER BY created_at ASC NULLS LAST, id ASC
         ) - 1 AS position
  FROM public.gallery
)
UPDATE public.gallery AS g
SET sort_order = ranked.position
FROM ranked
WHERE g.id = ranked.id AND g.sort_order IS NULL;

-- Bestehende Alben nach dem ältesten Bild sortieren.
WITH album_dates AS (
  SELECT COALESCE(NULLIF(BTRIM(album_name), ''), 'Allgemein') AS album,
         MIN(created_at) AS first_created
  FROM public.gallery
  GROUP BY COALESCE(NULLIF(BTRIM(album_name), ''), 'Allgemein')
), ranked_albums AS (
  SELECT album,
         row_number() OVER (ORDER BY first_created ASC NULLS LAST, album ASC) - 1 AS position
  FROM album_dates
)
UPDATE public.gallery AS g
SET album_sort_order = ranked_albums.position
FROM ranked_albums
WHERE COALESCE(NULLIF(BTRIM(g.album_name), ''), 'Allgemein') = ranked_albums.album
  AND g.album_sort_order IS NULL;

CREATE INDEX IF NOT EXISTS gallery_published_album_sort_idx
  ON public.gallery (published, album_sort_order, sort_order);
