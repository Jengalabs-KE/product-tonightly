-- pxrankreds: the two TikTok trend-count tables are reached like every other table in schema ranking.
--
-- Schema ranking is for the service key, and the service key has no direct right on any table in it:
-- it calls functions (b25_04, b46_01; checked by packages/ranking/sql-tests/b25_001_rights_test.sql).
-- pdttc (20261209116000) granted it select, insert, update and delete on its two tables. This takes
-- those back. What still works without them:
--   * takedown: ranking.tiktok_trend_takedown() is security definer and stays granted to the service key;
--   * removal, opt-out, takedown request and source purge: security-definer triggers;
--   * the staff source-quality view: private.source_quality_extra() is security definer;
--   * the trend-counts job (services/ingest) connects as the database owner.
--
-- Safe to run twice.

revoke all on ranking.tiktok_trend_counts, ranking.tiktok_trend_optouts from service_role;
