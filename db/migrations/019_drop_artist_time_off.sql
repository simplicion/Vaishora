-- Removes the artist_time_off table; artists control availability via their profile Live/Unlive toggle and weekly hours.
DROP INDEX IF EXISTS artist_time_off_idx;
DROP TABLE IF EXISTS artist_time_off CASCADE;
