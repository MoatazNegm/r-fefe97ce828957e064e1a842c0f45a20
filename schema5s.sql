-- shared data contract (S7 implements it in schema5s.js). No foreign keys. New text ids, never AUTOINCREMENT.
-- Columns added to existing tables; an empty value in an old row means the first value (use COALESCE); never NOT NULL.
ALTER TABLE five_s_places ADD COLUMN area_kind TEXT DEFAULT 'place'; -- place|station|product
ALTER TABLE five_s_places ADD COLUMN mode TEXT DEFAULT 'classic'; -- classic|setup|trial|auto
ALTER TABLE five_s_places ADD COLUMN code TEXT;
ALTER TABLE five_s_places ADD COLUMN safety_note TEXT;
ALTER TABLE five_s_places ADD COLUMN product_change_action TEXT; -- none|ask_check
ALTER TABLE five_s_places ADD COLUMN product_change_delay_min INTEGER;
ALTER TABLE five_s_places ADD COLUMN settings_rev INTEGER DEFAULT 0;
ALTER TABLE five_s_places ADD COLUMN chain_source TEXT DEFAULT 'default'; -- default|own
ALTER TABLE five_s_places ADD COLUMN decision_limit_min INTEGER;
ALTER TABLE five_s_places ADD COLUMN trial_since TEXT;
ALTER TABLE five_s_checks ADD COLUMN engine TEXT DEFAULT 'classic'; -- classic|places
ALTER TABLE five_s_checks ADD COLUMN check_type TEXT;
ALTER TABLE five_s_checks ADD COLUMN media TEXT;
ALTER TABLE five_s_checks ADD COLUMN live INTEGER;
ALTER TABLE five_s_checks ADD COLUMN due_id TEXT;
ALTER TABLE five_s_checks ADD COLUMN case_id TEXT;
ALTER TABLE five_s_checks ADD COLUMN version_id TEXT;
ALTER TABLE five_s_checks ADD COLUMN product TEXT;
ALTER TABLE five_s_checks ADD COLUMN shift_no INTEGER;
ALTER TABLE five_s_checks ADD COLUMN result TEXT;
ALTER TABLE five_s_checks ADD COLUMN read_try INTEGER DEFAULT 0;
ALTER TABLE five_s_checks ADD COLUMN method TEXT;
ALTER TABLE five_s_checks ADD COLUMN quality_json TEXT;
ALTER TABLE five_s_checks ADD COLUMN passed_review_by TEXT;
ALTER TABLE five_s_checks ADD COLUMN passed_review_at TEXT;
CREATE TABLE IF NOT EXISTS five_s_readiness (place_id TEXT PRIMARY KEY, result_json TEXT, changed_at TEXT);
CREATE TABLE IF NOT EXISTS five_s_area_products (id TEXT PRIMARY KEY, place_id TEXT, product TEXT, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS five_s_ref_versions (id TEXT PRIMARY KEY, place_id TEXT, product TEXT DEFAULT '', version_no INTEGER, status TEXT, rev INTEGER DEFAULT 0, main_photo_id TEXT, ignore_zones_json TEXT, test_json TEXT, legacy INTEGER DEFAULT 0, created_by TEXT, editors_json TEXT, submitted_by TEXT, submitted_at TEXT, decided_by TEXT, decided_at TEXT, decision_note TEXT);
CREATE TABLE IF NOT EXISTS five_s_ref_photos (id TEXT PRIMARY KEY, version_id TEXT, kind TEXT, expected_json TEXT, use_for_ai INTEGER DEFAULT 0, light TEXT, ref TEXT, mime TEXT, path TEXT, sha256 TEXT, sort INTEGER, uploaded_by TEXT, uploaded_at TEXT, removed_at TEXT);
CREATE TABLE IF NOT EXISTS five_s_components (id TEXT PRIMARY KEY, version_id TEXT, comp_key TEXT, place_no INTEGER, name_en TEXT, name_ar TEXT, qty INTEGER, x REAL, y REAL, w REAL, h REAL, tolerance REAL, importance TEXT, may_be_in_use INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS five_s_schedule_rules (id TEXT PRIMARY KEY, place_id TEXT, "trigger" TEXT, shift_no INTEGER DEFAULT 0, days_json TEXT, at_time TEXT, window_min INTEGER, grace_min INTEGER, remind_min INTEGER, media TEXT, source TEXT, on_missed TEXT, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS five_s_duty_rules (id TEXT PRIMARY KEY, place_id TEXT, shift_no INTEGER DEFAULT 0, days_json TEXT, from_time TEXT, to_time TEXT, role TEXT, username TEXT, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS five_s_chain_steps (id TEXT PRIMARY KEY, place_id TEXT DEFAULT '', shift_no INTEGER DEFAULT 0, step_no INTEGER, after_min INTEGER, "condition" TEXT, role TEXT, username TEXT, action TEXT);
CREATE TABLE IF NOT EXISTS five_s_due (id TEXT PRIMARY KEY, place_id TEXT, rule_id TEXT, product TEXT, reason TEXT, opens_at TEXT, due_at TEXT, grace_until TEXT, state TEXT, check_id TEXT, slot_key TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS five_s_check_frames (id TEXT PRIMARY KEY, check_id TEXT, frame_no INTEGER, ref TEXT, mime TEXT, path TEXT, sha256 TEXT, phash TEXT, reading_a_json TEXT, reading_b_json TEXT);
CREATE TABLE IF NOT EXISTS five_s_cases (id TEXT PRIMARY KEY, label TEXT, place_id TEXT, version_id TEXT, product TEXT, site TEXT, line TEXT, state TEXT, level INTEGER, round INTEGER, failed_checks INTEGER DEFAULT 0, owner TEXT, first_check_id TEXT, chain_json TEXT, decider TEXT, closed_how TEXT, created_at TEXT, closed_at TEXT, rev INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS five_s_items (id TEXT PRIMARY KEY, case_id TEXT, kind TEXT, comp_key TEXT, expected_place INTEGER, found_place INTEGER, description TEXT, state TEXT, clock_ms INTEGER DEFAULT 0, clock_since TEXT, times_sent_back INTEGER DEFAULT 0, answer TEXT, decision TEXT, decided_by TEXT, waiting_until TEXT, from_item_id TEXT, source TEXT);
CREATE TABLE IF NOT EXISTS five_s_events (id TEXT PRIMARY KEY, case_id TEXT, item_id TEXT, at TEXT, by_user TEXT, by_role TEXT, from_state TEXT, to_state TEXT, comment_id TEXT);
CREATE TABLE IF NOT EXISTS five_s_alerts (id TEXT PRIMARY KEY, case_id TEXT, item_id TEXT, due_id TEXT, place_id TEXT, username TEXT, level INTEGER, kind TEXT, created_at TEXT, seen_at TEXT, dedupe_key TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS five_s_claims (claim_key TEXT PRIMARY KEY, id TEXT, at TEXT);
CREATE TABLE IF NOT EXISTS five_s_tick (id INTEGER PRIMARY KEY, last_at TEXT, last_result TEXT);
-- existing ms_config(key,value): keys five_s_chain_default, five_s_ai_test
