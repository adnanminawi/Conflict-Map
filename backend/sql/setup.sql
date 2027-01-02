-- Builds a NEW, EMPTY local database: the baseline, then every other file in this folder, in order.
--   psql -U postgres -d conflict_map -f backend/sql/setup.sql
-- Never run it on the live database. Adding a new .sql file to this folder? Add it at the end of this list too.
-- (\ir = run the file next to this one. It stops at the first error.)

\set ON_ERROR_STOP on
\encoding UTF8

\ir baseline.sql
\ir baseline-types.sql

\ir articles.sql
\ir images.sql
\ir history.sql
\ir event-cards.sql
\ir ads.sql
\ir timeline.sql
\ir orbat.sql
\ir users.sql
\ir community.sql
\ir land-fires.sql
\ir layer-versions.sql
\ir layer-side-optional.sql
\ir email-settings.sql
\ir civilian-sites.sql
\ir wars.sql
