CREATE TABLE events (
    event_id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    event_timestamp TEXT NOT NULL,
    server_received_at TEXT NOT NULL,
    operator_id TEXT NOT NULL,
    device_id TEXT NOT NULL,
    site TEXT NOT NULL,
    line TEXT NOT NULL,
    workstation TEXT,
    work_order TEXT,
    product_sku TEXT,
    reason_code TEXT,
    start_timestamp TEXT,
    end_timestamp TEXT,
    duration_sec REAL,
    quantity REAL,
    unit TEXT,
    source TEXT DEFAULT 'ManualTablet',
    sync_status TEXT NOT NULL DEFAULT 'Synced',
    verification_status TEXT NOT NULL DEFAULT 'Recorded',
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
CREATE TABLE production_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    shift TEXT NOT NULL,
    line TEXT NOT NULL,
    work_order TEXT,
    product TEXT,
    planned_production_time REAL NOT NULL,
    run_time REAL NOT NULL,
    ideal_cycle_time REAL NOT NULL,
    total_output REAL NOT NULL,
    good_output REAL NOT NULL,
    rejects REAL NOT NULL,
    availability REAL NOT NULL,
    performance REAL NOT NULL,
    quality REAL NOT NULL,
    oee REAL NOT NULL,
    throughput REAL NOT NULL,
    event_id TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  , site TEXT, recorded_by TEXT, speed_available INTEGER DEFAULT 1, version_no INTEGER, late_entry INTEGER DEFAULT 0);
CREATE TABLE changeover_studies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    changeover_id TEXT NOT NULL,
    date TEXT NOT NULL,
    line_machine TEXT NOT NULL,
    from_product TEXT,
    to_product TEXT,
    activity TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    duration_min REAL NOT NULL,
    internal_external TEXT NOT NULL,
    waiting TEXT NOT NULL DEFAULT 'No',
    reason_observation TEXT,
    improvement_idea TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  , acknowledged INTEGER NOT NULL DEFAULT 0, acknowledged_by TEXT, acknowledged_at TEXT, site TEXT);
CREATE TABLE work_studies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    study_id TEXT NOT NULL,
    date TEXT NOT NULL,
    operator_team TEXT NOT NULL,
    workstation TEXT NOT NULL,
    job_product TEXT,
    work_element TEXT NOT NULL,
    observed_time_sec REAL NOT NULL,
    distance_m REAL NOT NULL DEFAULT 0,
    occurrences_cycle REAL NOT NULL DEFAULT 1,
    classification TEXT NOT NULL,
    reason_notes TEXT,
    total_time_per_cycle_sec REAL NOT NULL,
    potential_waste_flag TEXT NOT NULL DEFAULT 'No',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
CREATE TABLE downtime_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id TEXT UNIQUE,
    date TEXT NOT NULL,
    shift TEXT NOT NULL,
    line TEXT NOT NULL,
    workstation TEXT,
    work_order TEXT,
    event_type TEXT NOT NULL DEFAULT 'Downtime',
    reason_code TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    duration_min REAL NOT NULL,
    planned_unplanned TEXT NOT NULL DEFAULT 'Unplanned',
    waste_category TEXT NOT NULL DEFAULT 'Waiting',
    action_taken TEXT,
    verified_cause TEXT NOT NULL DEFAULT 'No',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  , site TEXT, product TEXT, logged_by TEXT, source TEXT DEFAULT 'manual', andon_id TEXT, is_open INTEGER DEFAULT 0, started_at TEXT, ended_at TEXT);
CREATE TABLE andons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    andon_id TEXT UNIQUE NOT NULL,
    site TEXT NOT NULL,
    line TEXT NOT NULL,
    workstation TEXT NOT NULL,
    category TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'P2-High',
    status TEXT NOT NULL DEFAULT 'Raised',
    raised_at TEXT NOT NULL,
    acknowledged_at TEXT,
    resolved_at TEXT,
    operator_id TEXT,
    assigned_tech TEXT,
    escalation_level INTEGER DEFAULT 1,
    notes TEXT,
    anomaly TEXT,
    reopened_count INTEGER DEFAULT 0,
    resolution_notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  , sla_minutes REAL, cause_code TEXT, first_acknowledged_at TEXT, closed_at TEXT, initial_priority TEXT, line_stopped INTEGER DEFAULT 0, no_tech_on_shift INTEGER DEFAULT 0, acknowledged_by TEXT, product TEXT);
CREATE TABLE tpm_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT UNIQUE NOT NULL,
    line_machine TEXT NOT NULL,
    order_type TEXT NOT NULL,
    step_name TEXT NOT NULL,
    standard TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Compliant',
    f_tag_number TEXT,
    technician TEXT,
    due_date TEXT,
    completed_at TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  , acknowledged INTEGER NOT NULL DEFAULT 0, acknowledged_by TEXT, acknowledged_at TEXT, sign_mode TEXT, site TEXT, assigned_operator TEXT, due_at TEXT, sign_closed_at TEXT, verified_by TEXT, verified_at TEXT, verify_notes TEXT);
CREATE TABLE quality_defects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    defect_id TEXT UNIQUE NOT NULL,
    date TEXT NOT NULL,
    shift TEXT NOT NULL,
    line TEXT NOT NULL,
    product TEXT NOT NULL,
    work_order TEXT,
    defect_type TEXT NOT NULL,
    defect_count REAL NOT NULL DEFAULT 1,
    unit_cost REAL NOT NULL DEFAULT 10,
    total_cost REAL NOT NULL DEFAULT 10,
    disposition TEXT NOT NULL DEFAULT 'Scrapped',
    first_pass_good_units REAL NOT NULL DEFAULT 0,
    total_units_inspected REAL NOT NULL DEFAULT 0,
    fpy REAL NOT NULL DEFAULT 0.98,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  , site TEXT, logged_by TEXT, reason_code TEXT, note TEXT, logged_at TEXT);
CREATE TABLE kaizen_and_5s (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_type TEXT NOT NULL,
    title TEXT NOT NULL,
    area_zone TEXT NOT NULL,
    submitter TEXT NOT NULL,
    score_sort REAL,
    score_set REAL,
    score_shine REAL,
    score_standardize REAL,
    score_sustain REAL,
    problem_statement TEXT,
    proposed_solution TEXT,
    estimated_annual_savings REAL DEFAULT 0,
    actual_annual_savings REAL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Submitted',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  , site TEXT, line TEXT, shift_no TEXT, status_by TEXT, status_at TEXT, reject_reason TEXT);
CREATE TABLE audit_trail (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    table_name TEXT NOT NULL,
    record_id TEXT NOT NULL,
    action TEXT NOT NULL,
    changed_by TEXT NOT NULL,
    previous_state TEXT,
    new_state TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  );
CREATE TABLE system_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    name TEXT NOT NULL,
    site TEXT NOT NULL,
    lines TEXT NOT NULL, -- JSON array of authorized lines
    plants TEXT DEFAULT '["All"]', -- JSON array of authorized plants/sites
    products TEXT DEFAULT '["All"]', -- JSON array of authorized product SKUs
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  , active INTEGER DEFAULT 1, can_access_live INTEGER NOT NULL DEFAULT 1, version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE standard_work_instructions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sop_id TEXT UNIQUE,
    process_type TEXT NOT NULL DEFAULT 'standard_work', -- 'autonomous_maintenance', 'changeover', 'handover', 'tpm', 'standard_work'
    line TEXT NOT NULL,
    product TEXT DEFAULT 'All Products',
    step INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    frequency_type TEXT DEFAULT 'interval_minutes', -- 'interval_minutes', 'once_per_shift', 'total_units_batch'
    frequency_value INTEGER DEFAULT 30,
    assigned_role TEXT DEFAULT 'Machine Operator', -- 'Machine Operator', 'Maintenance Technician', 'Supervisor'
    standard_sec REAL NOT NULL,
    critical_safety TEXT NOT NULL,
    active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  , title_ar TEXT, description_ar TEXT, i18n_hash TEXT, title_en TEXT, description_en TEXT, site TEXT DEFAULT 'Plant A - Detroit', duration_window_mins INTEGER DEFAULT 30, assigned_user TEXT, kaizen_project_id TEXT, kaizen_phase_id TEXT, kaizen_paused INTEGER DEFAULT 0, line_retired INTEGER NOT NULL DEFAULT 0);
CREATE TABLE sop_compliance_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    log_id TEXT UNIQUE NOT NULL,
    sop_id TEXT NOT NULL,
    line TEXT NOT NULL,
    product TEXT DEFAULT 'All Products',
    process_type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    assigned_role TEXT NOT NULL,
    operator_id TEXT NOT NULL,
    frequency_type TEXT DEFAULT 'interval_minutes',
    frequency_value INTEGER DEFAULT 30,
    window_start TEXT,
    window_end TEXT,
    status TEXT NOT NULL, -- 'COMMITTED_ON_TIME', 'MISSED_DEADLINE'
    checked_at TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  , site TEXT DEFAULT 'Plant A - Detroit', ack_comment TEXT);
CREATE TABLE andon_dropdown_configs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    config_type TEXT NOT NULL, -- 'plant', 'line', 'stage', 'category', 'anomaly'
    parent_value TEXT,
    value TEXT NOT NULL,
    display_order INTEGER DEFAULT 1,
    active INTEGER DEFAULT 1
  );
CREATE TABLE technician_roster (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    role_title TEXT NOT NULL DEFAULT 'Maintenance Technician',
    specialty TEXT NOT NULL,
    phone_radio TEXT,
    active INTEGER DEFAULT 1
  );
CREATE TABLE uploaded_files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT UNIQUE NOT NULL,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    zqfiles_file_id TEXT,
    zqfiles_path TEXT,
    uploaded_by TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
CREATE TABLE sbx_state (
    sandbox_id TEXT PRIMARY KEY,
    mode TEXT NOT NULL DEFAULT 'live',
    rev INTEGER NOT NULL DEFAULT 0
  );
CREATE TABLE sbx_overlay (
    sandbox_id TEXT NOT NULL,
    tbl TEXT NOT NULL,
    pk TEXT NOT NULL,
    kind TEXT NOT NULL,
    row_json TEXT,
    PRIMARY KEY (sandbox_id, tbl, pk)
  );
CREATE TABLE common_sandboxes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    description TEXT,
    created_by TEXT DEFAULT 'admin',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
CREATE TABLE user_sandbox_assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sandbox_id INTEGER NOT NULL REFERENCES common_sandboxes(id) ON DELETE CASCADE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, sandbox_id)
  );
CREATE TABLE master_sites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    code TEXT,
    active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
CREATE TABLE master_lines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    site_name TEXT NOT NULL,
    name TEXT NOT NULL,
    code TEXT,
    active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
CREATE TABLE master_products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    line_name TEXT NOT NULL,
    name TEXT NOT NULL,
    sku TEXT,
    active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  , ideal_cycle_time REAL, smed_target_min REAL, version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE help_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL DEFAULT 'link',
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_by TEXT,
    updated_at DATETIME
  );
CREATE TABLE nav_ring_seen (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    view_id INTEGER NOT NULL,
    seen_keys TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT,
    UNIQUE(username, view_id)
  );
CREATE TABLE andon_seen_receipts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    andon_id TEXT NOT NULL,
    username TEXT NOT NULL,
    cycle INTEGER NOT NULL DEFAULT 0,
    escalation_level INTEGER,
    seen_at TEXT NOT NULL,
    UNIQUE(andon_id, username, cycle)
  );
CREATE TABLE i18n_translations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lang TEXT NOT NULL DEFAULT 'ar',
    src_hash TEXT NOT NULL,
    src_text TEXT NOT NULL,
    text TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'ai',
    pub INTEGER NOT NULL DEFAULT 0,
    created_at TEXT,
    updated_at TEXT,
    updated_by TEXT,
    UNIQUE(lang, src_hash)
  );
CREATE TABLE user_prefs (
    username TEXT PRIMARY KEY,
    ui_lang TEXT NOT NULL DEFAULT 'en',
    updated_at TEXT
  );
CREATE TABLE nav_helper_cache (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL,
    phrase_hash TEXT NOT NULL,
    phrase TEXT NOT NULL,
    view_id TEXT,
    reason TEXT,
    alternatives TEXT NOT NULL DEFAULT '[]',
    unsure INTEGER NOT NULL DEFAULT 0,
    created_at TEXT,
    UNIQUE(role, phrase_hash)
  );
CREATE TABLE i18n_user_texts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    src_hash TEXT NOT NULL,
    src_lang TEXT NOT NULL,
    src_text TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT '',
    input TEXT,
    field TEXT,
    created_at TEXT,
    UNIQUE(src_hash, author)
  );
CREATE TABLE tech_shift_assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    site TEXT NOT NULL DEFAULT '',
    line TEXT NOT NULL DEFAULT '',
    shift_no INTEGER NOT NULL DEFAULT 0,
    created_by TEXT,
    created_at TEXT,
    UNIQUE(username, site, line, shift_no)
  );
CREATE TABLE andon_alert_deliveries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    andon_id TEXT NOT NULL,
    username TEXT NOT NULL,
    cycle INTEGER NOT NULL DEFAULT 0,
    kind TEXT NOT NULL DEFAULT 'raise',
    delivered_at TEXT NOT NULL,
    UNIQUE(andon_id, username, cycle, kind)
  );
CREATE TABLE andon_pm_seen (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    andon_id TEXT NOT NULL,
    username TEXT NOT NULL,
    cycle INTEGER NOT NULL DEFAULT 0,
    seen_at TEXT NOT NULL,
    UNIQUE(andon_id, username, cycle)
  );
CREATE TABLE production_calendar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    site TEXT NOT NULL DEFAULT '',
    line TEXT NOT NULL DEFAULT '',
    start_ms INTEGER,
    end_ms INTEGER,
    date_from TEXT,
    date_to TEXT,
    reason TEXT,
    created_by TEXT,
    created_at TEXT,
    deleted_at TEXT,
    deleted_by TEXT
  );
CREATE TABLE changeover_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    co_id TEXT UNIQUE,
    site TEXT NOT NULL DEFAULT '',
    line TEXT NOT NULL DEFAULT '',
    from_product TEXT,
    to_product TEXT,
    started_by TEXT,
    started_at TEXT,
    ended_by TEXT,
    ended_at TEXT,
    duration_min REAL,
    internal_min REAL,
    external_min REAL,
    target_min REAL,
    status TEXT NOT NULL DEFAULT 'InProgress',
    fp_note TEXT,
    fp_note_by TEXT,
    fp_note_at TEXT,
    fp_decision_by TEXT,
    fp_decision_at TEXT,
    fp_decision_note TEXT
  );
CREATE TABLE changeover_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    co_id TEXT NOT NULL,
    sop_id TEXT,
    title TEXT,
    description TEXT,
    done_by TEXT,
    done_at TEXT
  );
CREATE TABLE quality_thresholds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    site TEXT NOT NULL DEFAULT '',
    line TEXT NOT NULL DEFAULT '',
    product TEXT NOT NULL DEFAULT '',
    pct REAL NOT NULL,
    set_by TEXT,
    set_at TEXT,
    UNIQUE (site, line, product)
  );
CREATE TABLE quality_holds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    hold_id TEXT UNIQUE,
    status TEXT NOT NULL DEFAULT 'Open',
    site TEXT, line TEXT, product TEXT, work_order TEXT, lot TEXT,
    slot_start TEXT, username TEXT, total REAL, rejects REAL,
    defect_rate REAL, threshold REAL, created_at TEXT,
    released_by TEXT, released_at TEXT, disposition TEXT, release_note TEXT
  );
CREATE TABLE quality_hold_alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    hold_id TEXT NOT NULL, username TEXT NOT NULL, delivered_at TEXT,
    UNIQUE (hold_id, username)
  );
CREATE TABLE production_trace (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    site TEXT, line TEXT, product TEXT, work_order TEXT, lot TEXT,
    slot_start TEXT, username TEXT, total REAL, good REAL, rejects REAL,
    defect_rate REAL, hold_id TEXT,
    UNIQUE (site, line, product, slot_start)
  );
CREATE TABLE site_timezones (
    site TEXT PRIMARY KEY,
    tz TEXT NOT NULL,
    set_by TEXT,
    set_at TEXT
  );
CREATE TABLE ms_config (
    key TEXT PRIMARY KEY,
    value TEXT,
    updated_by TEXT,
    updated_at TEXT
  );
CREATE TABLE handover_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    site TEXT NOT NULL DEFAULT '',
    line TEXT NOT NULL DEFAULT '',
    product TEXT,
    text TEXT NOT NULL,
    qty REAL,
    status TEXT NOT NULL DEFAULT 'Open',
    created_by TEXT,
    created_at TEXT,
    closed_by TEXT,
    closed_at TEXT,
    close_note TEXT
  );
CREATE TABLE handover_packs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    site TEXT NOT NULL DEFAULT '',
    line TEXT NOT NULL,
    from_shift INTEGER,
    to_shift INTEGER,
    boundary_at TEXT NOT NULL,
    due_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Awaiting acknowledgement',
    content TEXT,
    ack_by TEXT,
    ack_at TEXT,
    ack_late INTEGER DEFAULT 0,
    escalated_at TEXT,
    UNIQUE(site, line, boundary_at)
  );
CREATE TABLE production_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slot_start TEXT,
    site TEXT,
    line TEXT,
    product TEXT,
    submitted_by TEXT,
    submitted_at TEXT NOT NULL,
    entry_id TEXT,
    planned REAL,
    run REAL,
    total REAL,
    good REAL,
    outcome TEXT NOT NULL,
    http_status INTEGER,
    reason TEXT
  , response TEXT, client_ts TEXT);
CREATE TABLE production_log_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    log_id INTEGER NOT NULL,
    version INTEGER NOT NULL,
    kind TEXT NOT NULL DEFAULT 'original',
    planned_production_time REAL, run_time REAL, total_output INTEGER, good_output INTEGER, rejects INTEGER,
    by_user TEXT, at TEXT, reason TEXT,
    UNIQUE(log_id, version)
  );
CREATE TABLE master_retire_periods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    table_name TEXT NOT NULL,
    row_id INTEGER NOT NULL,
    retired_at TEXT NOT NULL,
    reactivated_at TEXT
  );
CREATE TABLE five_s_places (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    place_id TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    site TEXT,
    line TEXT,
    optimum_photo TEXT,
    optimum_updated_at TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT,
    created_at TEXT,
    updated_at TEXT
  , optimum_photo_ref TEXT, optimum_photo_mime TEXT, optimum_photo_path TEXT, owner_sop_id TEXT);
CREATE TABLE sop_five_s_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sop_id TEXT NOT NULL,
    place_id TEXT NOT NULL,
    created_by TEXT,
    created_at TEXT,
    UNIQUE(sop_id, place_id)
  );
CREATE TABLE five_s_checks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    check_id TEXT UNIQUE NOT NULL,
    sop_id TEXT,
    sop_title TEXT,
    log_id TEXT,
    place_id TEXT,
    place_name TEXT,
    photo TEXT,
    submitted_by TEXT,
    submitted_role TEXT,
    site TEXT,
    line TEXT,
    submitted_at TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    matches INTEGER,
    differences TEXT,
    missing TEXT,
    summary TEXT,
    reason TEXT,
    ai_model TEXT,
    compared_at TEXT,
    compared_by TEXT
  , photo_ref TEXT, photo_mime TEXT, photo_path TEXT, optimum_ref TEXT, optimum_mime TEXT, auto_tries INTEGER DEFAULT 0, compare_started_at TEXT, superseded_by TEXT, extra TEXT, misplaced TEXT, other TEXT, accuracy REAL);
CREATE TABLE cost_rates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rate_id TEXT UNIQUE NOT NULL,
    kind TEXT NOT NULL,
    subject TEXT NOT NULL,
    value REAL NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    valid_from TEXT NOT NULL,
    created_by TEXT,
    created_at TEXT
  );
CREATE TABLE kaizen_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    goal TEXT,
    site TEXT,
    line TEXT,
    status TEXT NOT NULL DEFAULT 'Planned',
    start_date TEXT,
    end_date TEXT,
    budget_usd REAL,
    resources TEXT,
    dependencies TEXT,
    expected_savings_usd REAL,
    actual_savings_usd REAL,
    owner TEXT,
    created_by TEXT,
    created_at TEXT,
    updated_at TEXT
  , stage TEXT, stage_changed_at TEXT);
CREATE TABLE kaizen_phases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phase_id TEXT UNIQUE NOT NULL,
    project_id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    start_date TEXT,
    due_date TEXT,
    status TEXT NOT NULL DEFAULT 'Not started',
    assignees TEXT,
    started_at TEXT,
    done_at TEXT
  , stage TEXT, roles TEXT);
CREATE TABLE kaizen_milestones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    milestone_id TEXT UNIQUE NOT NULL,
    project_id TEXT NOT NULL,
    phase_id TEXT,
    name TEXT NOT NULL,
    due_date TEXT,
    owner TEXT,
    status TEXT NOT NULL DEFAULT 'Open',
    done_at TEXT,
    done_by TEXT
  );
CREATE TABLE concerns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    concern_id TEXT UNIQUE NOT NULL,
    kind TEXT NOT NULL,
    severity TEXT NOT NULL,
    site TEXT,
    line TEXT,
    product TEXT,
    workstation TEXT,
    title TEXT NOT NULL,
    description TEXT,
    immediate_action TEXT,
    reported_by TEXT,
    reporter_role TEXT,
    reported_at TEXT,
    shift_no TEXT,
    anonymous INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Open',
    owner TEXT,
    due_at TEXT,
    acknowledged_by TEXT,
    acknowledged_at TEXT,
    resolved_by TEXT,
    resolved_at TEXT,
    resolution TEXT,
    closed_by TEXT,
    closed_at TEXT,
    verified INTEGER,
    rejected_reason TEXT,
    escalated_level INTEGER NOT NULL DEFAULT 0,
    escalated_at TEXT,
    linked_andon_id TEXT,
    linked_kaizen_id TEXT,
    created_at TEXT,
    updated_at TEXT
  );
CREATE TABLE concern_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    concern_id TEXT NOT NULL,
    at TEXT,
    by_user TEXT,
    from_status TEXT,
    to_status TEXT,
    note TEXT
  );
CREATE TABLE concern_alert_deliveries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    concern_id TEXT NOT NULL,
    username TEXT NOT NULL,
    level INTEGER NOT NULL DEFAULT 0,
    delivered_at TEXT,
    seen_at TEXT,
    UNIQUE (concern_id, username, level)
  );
CREATE TABLE ai_agent_conversations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        owner TEXT NOT NULL,
        title TEXT NOT NULL,
        messages TEXT NOT NULL DEFAULT '[]',
        message_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );