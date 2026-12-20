import { DatabaseSync, type StatementSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "cigatas.db");

let db: DatabaseSync | null = null;

// `node:sqlite` mengembalikan baris ber-prototype null. React Server Components
// menolak objek seperti itu saat dikirim ke Client Component ("Only plain objects…").
// Salin setiap baris jadi objek biasa agar halaman panitia tidak error di preview.
function plainStatement(stmt: StatementSync): StatementSync {
  const get = stmt.get.bind(stmt);
  const all = stmt.all.bind(stmt);
  stmt.get = ((...args: Parameters<StatementSync["get"]>) => {
    const row = get(...args);
    return row ? { ...row } : row;
  }) as StatementSync["get"];
  stmt.all = ((...args: Parameters<StatementSync["all"]>) =>
    all(...args).map((row) => ({ ...row }))) as StatementSync["all"];
  return stmt;
}

export function getDb(): DatabaseSync {
  if (db) return db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const raw = new DatabaseSync(DB_PATH);
  raw.exec("PRAGMA journal_mode = WAL;");
  raw.exec("PRAGMA foreign_keys = ON;");
  migrate(raw);
  const prepare = raw.prepare.bind(raw);
  raw.prepare = ((sql: string) => plainStatement(prepare(sql))) as DatabaseSync["prepare"];
  db = raw;
  return db;
}

const SCHEMA_VERSION = 20;

function eventsDDL(name: string): string {
  return `CREATE TABLE IF NOT EXISTS ${name} (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    event_type TEXT NOT NULL DEFAULT 'lainnya' CHECK (event_type IN ('pengajian','sosial','pembangunan','gotong_royong','lainnya')),
    event_date TEXT,
    event_time TEXT,
    end_date TEXT,
    auto_thanks INTEGER NOT NULL DEFAULT 1 CHECK (auto_thanks IN (0,1)),
    location TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','completed','archived','cancelled')),
    cover_image TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    completed_at TEXT
  );`;
}

function submissionsDDL(name: string): string {
  return `CREATE TABLE IF NOT EXISTS ${name} (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    nickname TEXT NOT NULL,
    qty REAL,
    qty_label TEXT NOT NULL DEFAULT '',
    unit TEXT NOT NULL DEFAULT '',
    availability TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    contact TEXT NOT NULL DEFAULT '',
    public_name TEXT NOT NULL DEFAULT '',
    show_public INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','needs_confirmation','rejected','done')),
    track_code TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    decided_at TEXT,
    decision_note TEXT NOT NULL DEFAULT ''
  );`;
}

function surplusDDL(name: string): string {
  return `CREATE TABLE IF NOT EXISTS ${name} (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    item_id INTEGER REFERENCES items(id) ON DELETE SET NULL,
    item_name TEXT NOT NULL,
    qty REAL,
    qty_label TEXT NOT NULL DEFAULT '',
    condition TEXT NOT NULL DEFAULT 'sisa' CHECK (condition IN ('sisa','berlebih')),
    decision TEXT NOT NULL DEFAULT 'disimpan' CHECK (decision IN ('disimpan','kegiatan_berikutnya','ditukar','dijual','disalurkan','didonasikan','lainnya')),
    decision_note TEXT NOT NULL DEFAULT '',
    pic_name TEXT NOT NULL DEFAULT '',
    outcome TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    resolved_at TEXT
  );`;
}

function statusLogsDDL(name: string): string {
  return `CREATE TABLE IF NOT EXISTS ${name} (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type TEXT NOT NULL CHECK (entity_type IN ('submission','proposal','fulfillment')),
    entity_id INTEGER NOT NULL,
    status TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    actor TEXT NOT NULL DEFAULT 'sistem' CHECK (actor IN ('anggota','panitia','sistem')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );`;
}

function eventOverdueRemindersDDL(name: string): string {
  return `CREATE TABLE IF NOT EXISTS ${name} (
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL,
    reminder_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'sending' CHECK (status IN ('sending','sent','failed','gone')),
    attempted_at TEXT NOT NULL DEFAULT (datetime('now')),
    sent_at TEXT,
    last_error TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (event_id, endpoint, reminder_date)
  );
  CREATE INDEX IF NOT EXISTS idx_event_overdue_reminders_date ON ${name}(reminder_date);`;
}

function cashAllocationsDDL(name: string): string {
  return `CREATE TABLE IF NOT EXISTS ${name} (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER REFERENCES events(id) ON DELETE RESTRICT,
    amount INTEGER NOT NULL CHECK (amount > 0),
    allocated_on TEXT NOT NULL,
    spent_on TEXT,
    purpose TEXT NOT NULL DEFAULT '',
    recipient TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'allocated' CHECK (status IN ('allocated','spent','void')),
    void_reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );`;
}

function cashReallocationsDDL(name: string): string {
  return `CREATE TABLE IF NOT EXISTS ${name} (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_event_id INTEGER REFERENCES events(id) ON DELETE RESTRICT,
    to_event_id INTEGER REFERENCES events(id) ON DELETE RESTRICT,
    amount INTEGER NOT NULL CHECK (amount > 0),
    reallocated_on TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    recorded_by TEXT NOT NULL DEFAULT '',
    approved_by TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','void')),
    void_reason TEXT NOT NULL DEFAULT '',
    voided_by TEXT NOT NULL DEFAULT '',
    voided_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK (
      (from_event_id IS NULL AND to_event_id IS NOT NULL)
      OR (from_event_id IS NOT NULL AND to_event_id IS NULL)
    )
  );`;
}

function tableColumns(db: DatabaseSync, table: string): Set<string> {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as unknown as Array<{ name: string }>;
  return new Set(rows.map((r) => r.name));
}

function addColumn(db: DatabaseSync, table: string, name: string, ddl: string) {
  if (!tableColumns(db, table).has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${ddl}`);
}

/** Bangun ulang tabel lama agar CHECK status/decision yang baru ikut berlaku. */
function rebuild(db: DatabaseSync, table: string, ddl: (n: string) => string, marker: string) {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name=?").get(table) as
    | { sql: string }
    | undefined;
  if (!row || row.sql.includes(marker)) return;
  const cols = [...tableColumns(db, table)].join(", ");
  db.exec("PRAGMA foreign_keys=OFF");
  db.exec(ddl(`${table}_new`));
  db.exec(`INSERT INTO ${table}_new (${cols}) SELECT ${cols} FROM ${table}`);
  db.exec(`DROP TABLE ${table}`);
  db.exec(`ALTER TABLE ${table}_new RENAME TO ${table}`);
  db.exec("PRAGMA foreign_keys=ON");
}

/** Migrasi berkas SQLite lama (preview lokal) ke skema barang/tenaga + status baru. */
function upgrade(db: DatabaseSync) {
  const v = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
  if (v >= SCHEMA_VERSION) return;
  addColumn(db, "events", "event_type", "TEXT NOT NULL DEFAULT 'lainnya' CHECK (event_type IN ('pengajian','sosial','pembangunan','gotong_royong','lainnya'))");
  addColumn(db, "events", "end_date", "TEXT");
  addColumn(db, "events", "auto_thanks", "INTEGER NOT NULL DEFAULT 1 CHECK (auto_thanks IN (0,1))");
  rebuild(db, "events", eventsDDL, "'cancelled'");
  addColumn(db, "announcements", "image_path", "TEXT NOT NULL DEFAULT ''");
  addColumn(db, "events", "event_time", "TEXT");
  addColumn(db, "items", "kind", "TEXT NOT NULL DEFAULT 'barang'");
  addColumn(db, "items", "category", "TEXT NOT NULL DEFAULT 'barang'");
  addColumn(db, "submissions", "unit", "TEXT NOT NULL DEFAULT ''");
  addColumn(db, "submissions", "availability", "TEXT NOT NULL DEFAULT ''");
  addColumn(db, "submissions", "public_name", "TEXT NOT NULL DEFAULT ''");
  addColumn(db, "submissions", "show_public", "INTEGER NOT NULL DEFAULT 1");
  addColumn(db, "fulfillments", "received_at", "TEXT");
  addColumn(db, "fulfillments", "public_name", "TEXT NOT NULL DEFAULT ''");
  addColumn(db, "fulfillments", "show_public", "INTEGER NOT NULL DEFAULT 1");
  addColumn(db, "fulfillments", "cash_allocation_id", "INTEGER REFERENCES cash_allocations(id) ON DELETE SET NULL");
  db.exec(cashAllocationsDDL("cash_allocations"));
  db.exec(cashReallocationsDDL("cash_reallocations"));
  addColumn(db, "cash_reallocations", "approved_by", "TEXT NOT NULL DEFAULT ''");
  addColumn(db, "cash_donations", "payment_method", "TEXT NOT NULL DEFAULT 'transfer' CHECK (payment_method IN ('cash','transfer'))");
  // Data lama tetap tampil seperti sebelumnya: nama yang sudah dikenal publik.
  db.exec("UPDATE submissions SET public_name = nickname WHERE show_public = 1 AND public_name = ''");
  db.exec("UPDATE fulfillments SET public_name = person_name WHERE show_public = 1 AND public_name = ''");
  // Pilihan nama ikut saat pengajuan disetujui menjadi catatan pemenuhan.
  db.exec(`CREATE TRIGGER IF NOT EXISTS trg_fulfillments_public_from_submission
    AFTER INSERT ON fulfillments
    FOR EACH ROW WHEN NEW.submission_id IS NOT NULL
    BEGIN
      UPDATE fulfillments SET
        public_name = COALESCE((SELECT public_name FROM submissions WHERE id = NEW.submission_id), ''),
        show_public = COALESCE((SELECT show_public FROM submissions WHERE id = NEW.submission_id), 1)
      WHERE id = NEW.id;
    END`);
  db.exec(`CREATE TRIGGER IF NOT EXISTS trg_submissions_public_sync
    AFTER UPDATE OF public_name, show_public ON submissions
    FOR EACH ROW
    BEGIN
      UPDATE fulfillments SET public_name = NEW.public_name, show_public = NEW.show_public
      WHERE submission_id = NEW.id;
    END`);
  // Jangan biarkan kegiatan dengan catatan uang hilang lalu dananya berpindah
  // menjadi "infaq umum". Koreksi dilakukan lewat pembatalan ber-alasan.
  db.exec(`CREATE TRIGGER IF NOT EXISTS trg_events_keep_cash_donations
    BEFORE DELETE ON events
    FOR EACH ROW WHEN EXISTS (SELECT 1 FROM cash_donations WHERE event_id = OLD.id)
    BEGIN
      SELECT RAISE(ABORT, 'Kegiatan memiliki catatan Infaq Dana; arsipkan, jangan hapus.');
    END`);
  db.exec(`CREATE TRIGGER IF NOT EXISTS trg_events_keep_cash_allocations
    BEFORE DELETE ON events
    FOR EACH ROW WHEN EXISTS (SELECT 1 FROM cash_allocations WHERE event_id = OLD.id)
    BEGIN
      SELECT RAISE(ABORT, 'Kegiatan memiliki catatan penggunaan dana; arsipkan, jangan hapus.');
    END`);
  // v9: peran perangkat push + riwayat pengiriman notifikasi aktivitas.
  addColumn(db, "push_subscriptions", "role", "TEXT NOT NULL DEFAULT 'anggota'");
  addColumn(db, "notify_log", "tag", "TEXT NOT NULL DEFAULT ''");
  db.exec(`CREATE TABLE IF NOT EXISTS notify_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    tag TEXT NOT NULL DEFAULT '',

    title TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    panitia INTEGER NOT NULL DEFAULT 0,
    anggota INTEGER NOT NULL DEFAULT 0,
    sent INTEGER NOT NULL DEFAULT 0,
    failed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  rebuild(db, "submissions", submissionsDDL, "needs_confirmation");
  rebuild(db, "surplus", surplusDDL, "disalurkan");
  rebuild(db, "status_logs", statusLogsDDL, "'fulfillment'");
  db.exec("CREATE INDEX IF NOT EXISTS idx_submissions_event ON submissions(event_id)");
  db.exec("CREATE INDEX IF NOT EXISTS idx_submissions_item ON submissions(item_id)");
  db.exec("CREATE INDEX IF NOT EXISTS idx_surplus_event ON surplus(event_id)");
  db.exec("CREATE INDEX IF NOT EXISTS idx_status_logs_entity ON status_logs(entity_type, entity_id)");
  db.exec("UPDATE fulfillments SET received_at = created_at WHERE received = 1 AND received_at IS NULL");
  // Kategori awal untuk data lama: tenaga, sembako (bahan pokok), lainnya, sisanya barang.
  db.exec("UPDATE items SET category = 'tenaga' WHERE kind = 'tenaga'");
  db.exec(`UPDATE items SET category = 'sembako' WHERE kind = 'barang' AND (
    name LIKE '%eras%' OR name LIKE '%ula%' OR name LIKE '%opi%' OR name LIKE '%ie %'
    OR name LIKE '%Air%' OR name LIKE '%nack%' OR name LIKE '%inyak%' OR name LIKE '%eh%' OR name LIKE '%ue%')`);
  db.exec("UPDATE items SET category = 'lainnya' WHERE kind = 'barang' AND name LIKE '%ainnya%'");

  // v5: satu catatan pemenuhan per pengajuan + konsistensi status diterima fisik.
  // Dedupe: pertahankan yang sudah diterima, lalu received_at terbaru, lalu id terkecil.
  db.exec(`DELETE FROM fulfillments WHERE id IN (
    SELECT id FROM (
      SELECT id, ROW_NUMBER() OVER (PARTITION BY submission_id ORDER BY received DESC, received_at DESC, id ASC) AS rn
      FROM fulfillments WHERE submission_id IS NOT NULL
    ) WHERE rn > 1
  )`);
  // Pengajuan yang catatan pemenuhannya sudah diterima harus berstatus selesai (done).
  db.exec(`UPDATE submissions SET status='done' WHERE status IN ('pending','needs_confirmation','approved','rejected')
    AND EXISTS (SELECT 1 FROM fulfillments f WHERE f.submission_id=submissions.id AND f.received=1)`);
  // Pengajuan selesai harus punya catatan diterima; jika belum, tandai diterima (pakai decided_at bila ada).
  db.exec(`UPDATE fulfillments SET received=1, received_at=COALESCE(received_at, (SELECT COALESCE(s.decided_at, datetime('now')) FROM submissions s WHERE s.id=fulfillments.submission_id))
    WHERE submission_id IN (SELECT id FROM submissions WHERE status='done') AND received=0`);
  // Pengajuan disetujui/selesai tanpa catatan pemenuhan → buat catatan (received sesuai status).
  db.exec(`INSERT INTO fulfillments (item_id,submission_id,person_name,qty,qty_label,received,received_at)
    SELECT s.item_id, s.id, s.nickname, s.qty, s.qty_label,
      CASE WHEN s.status='done' THEN 1 ELSE 0 END,
      CASE WHEN s.status='done' THEN COALESCE(s.decided_at, datetime('now')) ELSE NULL END
    FROM submissions s WHERE s.status IN ('approved','done')
      AND NOT EXISTS (SELECT 1 FROM fulfillments f WHERE f.submission_id=s.id)`);
  // Status non-approved/done tidak boleh punya catatan pemenuhan belum diterima.
  db.exec(`DELETE FROM fulfillments WHERE received=0 AND submission_id IN (SELECT id FROM submissions WHERE status IN ('pending','needs_confirmation','rejected'))`);
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS uq_fulfillments_submission ON fulfillments(submission_id) WHERE submission_id IS NOT NULL");
  db.exec(`CREATE TABLE IF NOT EXISTS online_visitors (
    visitor_id TEXT PRIMARY KEY,
    last_seen TEXT NOT NULL
  )`);
  db.exec("CREATE INDEX IF NOT EXISTS idx_online_visitors_last_seen ON online_visitors(last_seen)");
  db.exec(eventOverdueRemindersDDL("event_overdue_reminders"));

  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
}

/** Penjaga lintas tabel dipasang setelah upgrade kolom/tabel tersedia. */
function createIntegrityTriggers(db: DatabaseSync) {
  db.exec(`
  DROP TRIGGER IF EXISTS trg_cash_allocations_event_lock;
  DROP TRIGGER IF EXISTS trg_cash_reallocations_immutable;
  CREATE TRIGGER IF NOT EXISTS trg_fulfillments_cash_allocation_insert
  BEFORE INSERT ON fulfillments
  FOR EACH ROW WHEN NEW.cash_allocation_id IS NOT NULL
  BEGIN
    SELECT CASE WHEN NOT EXISTS (
      SELECT 1 FROM cash_allocations a
      JOIN items i ON i.id = NEW.item_id
      WHERE a.id = NEW.cash_allocation_id
        AND a.event_id = i.event_id
        AND a.status = 'spent'
    ) THEN RAISE(ABORT, 'Alokasi harus sudah digunakan dan berasal dari kegiatan yang sama.') END;
  END;
  CREATE TRIGGER IF NOT EXISTS trg_fulfillments_cash_allocation_update
  BEFORE UPDATE OF item_id, cash_allocation_id ON fulfillments
  FOR EACH ROW WHEN NEW.cash_allocation_id IS NOT NULL
  BEGIN
    SELECT CASE WHEN NOT EXISTS (
      SELECT 1 FROM cash_allocations a
      JOIN items i ON i.id = NEW.item_id
      WHERE a.id = NEW.cash_allocation_id
        AND a.event_id = i.event_id
        AND a.status = 'spent'
    ) THEN RAISE(ABORT, 'Alokasi harus sudah digunakan dan berasal dari kegiatan yang sama.') END;
  END;
  -- Jangan biarkan DELETE langsung atau cascade item menghapus bukti penerimaan
  -- dan membuka status alokasi tanpa alasan; gunakan aksi unlink terlebih dahulu.
  CREATE TRIGGER IF NOT EXISTS trg_fulfillments_linked_no_delete
  BEFORE DELETE ON fulfillments
  FOR EACH ROW WHEN OLD.cash_allocation_id IS NOT NULL
  BEGIN
    SELECT RAISE(ABORT, 'Penerimaan barang tertaut ke Infaq Dana; lepas tautan dengan alasan sebelum menghapus catatan atau kebutuhan.');
  END;
  -- Cakupan uang tidak boleh dipindah manual. Koreksi lewat catatan baru
  -- ber-alasan; infaq umum ke acara wajib memakai realokasi resmi.
  CREATE TRIGGER IF NOT EXISTS trg_cash_donations_event_lock
  BEFORE UPDATE OF event_id ON cash_donations
  FOR EACH ROW WHEN NEW.event_id IS NOT OLD.event_id
  BEGIN
    SELECT RAISE(ABORT, 'Cakupan donasi tidak dipindah manual. Batalkan lalu buat catatan baru; gunakan realokasi untuk infaq umum.');
  END;
  CREATE TRIGGER IF NOT EXISTS trg_cash_allocations_event_lock
  BEFORE UPDATE OF event_id ON cash_allocations
  FOR EACH ROW WHEN NEW.event_id IS NOT OLD.event_id
  BEGIN
    SELECT RAISE(ABORT, 'Cakupan penggunaan tidak dipindah manual. Batalkan lalu buat catatan baru; gunakan realokasi untuk infaq umum.');
  END;
  CREATE TRIGGER IF NOT EXISTS trg_cash_allocations_status_lock
  BEFORE UPDATE OF status ON cash_allocations
  FOR EACH ROW WHEN NEW.status <> 'spent'
    AND EXISTS (SELECT 1 FROM fulfillments WHERE cash_allocation_id = OLD.id)
  BEGIN
    SELECT RAISE(ABORT, 'Alokasi bertautan penerimaan barang harus tetap sudah digunakan. Lepas tautan lebih dulu.');
  END;
  CREATE TRIGGER IF NOT EXISTS trg_cash_donations_no_delete
  BEFORE DELETE ON cash_donations
  BEGIN
    SELECT RAISE(ABORT, 'Catatan infaq tidak dihapus. Batalkan dengan alasan agar jejak tetap ada.');
  END;
  CREATE TRIGGER IF NOT EXISTS trg_cash_allocations_no_delete
  BEFORE DELETE ON cash_allocations
  BEGIN
    SELECT RAISE(ABORT, 'Catatan penggunaan tidak dihapus. Batalkan dengan alasan agar jejak tetap ada.');
  END;
  CREATE TRIGGER IF NOT EXISTS trg_cash_reallocations_immutable
  BEFORE UPDATE OF from_event_id, to_event_id, amount, reallocated_on, reason, recorded_by, approved_by
  ON cash_reallocations
  BEGIN
    SELECT RAISE(ABORT, 'Realokasi tidak diedit. Batalkan lalu buat catatan baru.');
  END;
  CREATE TRIGGER IF NOT EXISTS trg_cash_reallocations_no_delete
  BEFORE DELETE ON cash_reallocations
  BEGIN
    SELECT RAISE(ABORT, 'Realokasi tidak dihapus. Batalkan dengan alasan agar jejak tetap ada.');
  END;
  -- Realokasi yang sudah dibatalkan tidak boleh dihidupkan lagi diam-diam.
  CREATE TRIGGER IF NOT EXISTS trg_cash_reallocations_no_repost
  BEFORE UPDATE OF status ON cash_reallocations
  FOR EACH ROW WHEN OLD.status = 'void' AND NEW.status = 'posted'
  BEGIN
    SELECT RAISE(ABORT, 'Realokasi yang dibatalkan tidak diaktifkan kembali. Buat catatan baru.');
  END;
  -- Infaq umum -> acara tidak boleh melebihi saldo umum yang benar-benar ada.
  CREATE TRIGGER IF NOT EXISTS trg_cash_reallocations_general_source_guard
  BEFORE INSERT ON cash_reallocations
  FOR EACH ROW WHEN NEW.status = 'posted' AND NEW.from_event_id IS NULL
  BEGIN
    SELECT CASE WHEN NEW.amount > (
      COALESCE((SELECT SUM(amount) FROM cash_donations
                WHERE event_id IS NULL AND status = 'verified'), 0)
      + COALESCE((SELECT SUM(CASE WHEN to_event_id IS NULL THEN amount ELSE -amount END)
                  FROM cash_reallocations
                  WHERE status = 'posted'
                    AND (from_event_id IS NULL OR to_event_id IS NULL)), 0)
      - COALESCE((SELECT SUM(amount) FROM cash_allocations
                  WHERE event_id IS NULL AND status IN ('allocated','spent')), 0)
    ) THEN RAISE(ABORT, 'Dana Infaq umum yang belum dialokasikan tidak cukup untuk realokasi ini.') END;
  END;
  -- Acara -> infaq umum hanya boleh mengembalikan bantuan umum yang belum
  -- terpakai. Donasi khusus acara tidak boleh ikut pindah lewat realokasi.
  CREATE TRIGGER IF NOT EXISTS trg_cash_reallocations_general_return_guard
  BEFORE INSERT ON cash_reallocations
  FOR EACH ROW WHEN NEW.status = 'posted' AND NEW.to_event_id IS NULL
  BEGIN
    SELECT CASE WHEN NEW.amount > MAX(0,
      COALESCE((SELECT SUM(CASE WHEN from_event_id IS NULL THEN amount ELSE -amount END)
                FROM cash_reallocations
                WHERE status = 'posted'
                  AND (from_event_id = NEW.from_event_id OR to_event_id = NEW.from_event_id)), 0)
      - COALESCE((SELECT SUM(amount) FROM cash_allocations
                  WHERE event_id = NEW.from_event_id AND status IN ('allocated','spent')), 0)
    ) THEN RAISE(ABORT, 'Hanya bantuan Infaq umum yang belum terpakai yang dapat dikembalikan; donasi khusus acara tidak ikut pindah.') END;
  END;
  `);
}

function migrate(db: DatabaseSync) {
  db.exec(`
  ${eventsDDL("events")}

  CREATE TABLE IF NOT EXISTS items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'barang' CHECK (kind IN ('barang','tenaga')),
    category TEXT NOT NULL DEFAULT 'barang' CHECK (category IN ('sembako','barang','tenaga','lainnya')),
    name TEXT NOT NULL,
    target_qty REAL,
    target_label TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_open INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  ${submissionsDDL("submissions")}

  CREATE TABLE IF NOT EXISTS fulfillments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    submission_id INTEGER REFERENCES submissions(id) ON DELETE SET NULL,
    person_name TEXT NOT NULL,
    public_name TEXT NOT NULL DEFAULT '',
    show_public INTEGER NOT NULL DEFAULT 1,
    cash_allocation_id INTEGER REFERENCES cash_allocations(id) ON DELETE SET NULL,
    qty REAL,
    qty_label TEXT NOT NULL DEFAULT '',
    is_pic INTEGER NOT NULL DEFAULT 0,
    received INTEGER NOT NULL DEFAULT 0,
    received_at TEXT,
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  ${surplusDDL("surplus")}

  CREATE TABLE IF NOT EXISTS photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    file_path TEXT NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS push_subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    nickname TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'anggota' CHECK (role IN ('anggota','panitia')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_seen TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS notify_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    tag TEXT NOT NULL DEFAULT '',

    title TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    panitia INTEGER NOT NULL DEFAULT 0,
    anggota INTEGER NOT NULL DEFAULT 0,
    sent INTEGER NOT NULL DEFAULT 0,
    failed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS event_rsvps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL DEFAULT '',
    nickname TEXT NOT NULL DEFAULT '',
    answer TEXT NOT NULL CHECK (answer IN ('hadir','tidak')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (event_id, endpoint)
  );

  CREATE TABLE IF NOT EXISTS push_reminders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL,
    sent_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (event_id, endpoint)
  );

  ${eventOverdueRemindersDDL("event_overdue_reminders")}

  CREATE TABLE IF NOT EXISTS event_thank_jobs (
    event_id INTEGER PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
    scheduled_for TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','disabled')),
    attempts INTEGER NOT NULL DEFAULT 0,
    sent_count INTEGER NOT NULL DEFAULT 0,
    failed_count INTEGER NOT NULL DEFAULT 0,
    last_attempt_at TEXT,
    completed_at TEXT,
    last_error TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS event_thank_deliveries (
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sending','sent','gone')),
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_attempt_at TEXT,
    lease_until TEXT,
    sent_at TEXT,
    last_error TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (event_id, endpoint)
  );

  CREATE INDEX IF NOT EXISTS idx_event_thank_deliveries_retry
    ON event_thank_deliveries (event_id, status, next_attempt_at);

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    image_path TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS item_proposals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    qty REAL,
    qty_label TEXT NOT NULL DEFAULT '',
    unit TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'barang' CHECK (category IN ('sembako','barang','tenaga','lainnya')),
    nickname TEXT NOT NULL,
    contact TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
    track_code TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    decided_at TEXT,
    decision_note TEXT NOT NULL DEFAULT '',
    approved_item_id INTEGER REFERENCES items(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS status_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type TEXT NOT NULL CHECK (entity_type IN ('submission','proposal','fulfillment')),
    entity_id INTEGER NOT NULL,
    status TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    actor TEXT NOT NULL DEFAULT 'sistem' CHECK (actor IN ('anggota','panitia','sistem')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Infaq Dana manual: buku penerimaan terpisah dari lelang barang/tenaga.
  -- amount & donor_name hanya untuk panitia. Tidak ada relasi ke submissions /
  -- fulfillments sehingga tidak mungkin ikut mengubah progres pemenuhan.
  CREATE TABLE IF NOT EXISTS cash_donations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER REFERENCES events(id) ON DELETE RESTRICT,
    donor_name TEXT NOT NULL,
    public_name TEXT NOT NULL DEFAULT '',
    show_public INTEGER NOT NULL DEFAULT 1,
    amount INTEGER NOT NULL CHECK (amount > 0),
    donated_on TEXT NOT NULL,
    payment_method TEXT NOT NULL DEFAULT 'transfer' CHECK (payment_method IN ('cash','transfer')),
    bank TEXT NOT NULL DEFAULT 'BCA',
    reference TEXT NOT NULL DEFAULT '',
    purpose TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'verified' CHECK (status IN ('verified','void')),
    void_reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS cash_allocations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER REFERENCES events(id) ON DELETE RESTRICT,
    amount INTEGER NOT NULL CHECK (amount > 0),
    allocated_on TEXT NOT NULL,
    spent_on TEXT,
    purpose TEXT NOT NULL DEFAULT '',
    recipient TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'allocated' CHECK (status IN ('allocated','spent','void')),
    void_reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  ${cashReallocationsDDL("cash_reallocations")}

  CREATE TABLE IF NOT EXISTS rate_limits (
    key TEXT PRIMARY KEY,
    window_start TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS online_visitors (
    visitor_id TEXT PRIMARY KEY,
    last_seen TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_online_visitors_last_seen ON online_visitors(last_seen);
  CREATE INDEX IF NOT EXISTS idx_items_event ON items(event_id);
  CREATE INDEX IF NOT EXISTS idx_submissions_event ON submissions(event_id);
  CREATE INDEX IF NOT EXISTS idx_submissions_item ON submissions(item_id);
  CREATE INDEX IF NOT EXISTS idx_fulfillments_item ON fulfillments(item_id);
  CREATE INDEX IF NOT EXISTS idx_surplus_event ON surplus(event_id);
  CREATE INDEX IF NOT EXISTS idx_photos_event ON photos(event_id);
  CREATE INDEX IF NOT EXISTS idx_proposals_event ON item_proposals(event_id);
  CREATE INDEX IF NOT EXISTS idx_status_logs_entity ON status_logs(entity_type, entity_id);
  CREATE INDEX IF NOT EXISTS idx_cash_donations_event ON cash_donations(event_id);
  CREATE INDEX IF NOT EXISTS idx_cash_donations_public ON cash_donations(status, show_public, donated_on);
  CREATE INDEX IF NOT EXISTS idx_cash_allocations_event ON cash_allocations(event_id);
  CREATE INDEX IF NOT EXISTS idx_cash_allocations_status ON cash_allocations(status, allocated_on);
  CREATE INDEX IF NOT EXISTS idx_cash_reallocations_from ON cash_reallocations(from_event_id, reallocated_on);
  CREATE INDEX IF NOT EXISTS idx_cash_reallocations_to ON cash_reallocations(to_event_id, reallocated_on);
  CREATE INDEX IF NOT EXISTS idx_cash_reallocations_status ON cash_reallocations(status, reallocated_on);
  CREATE INDEX IF NOT EXISTS idx_fulfillments_cash_allocation ON fulfillments(cash_allocation_id);
  CREATE TRIGGER IF NOT EXISTS trg_cash_donations_updated
  AFTER UPDATE ON cash_donations
  FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at
  BEGIN
    UPDATE cash_donations SET updated_at = datetime('now') WHERE id = NEW.id;
  END;
  CREATE TRIGGER IF NOT EXISTS trg_cash_allocations_updated
  AFTER UPDATE ON cash_allocations
  FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at
  BEGIN
    UPDATE cash_allocations SET updated_at = datetime('now') WHERE id = NEW.id;
  END;
  CREATE TRIGGER IF NOT EXISTS trg_cash_reallocations_updated
  AFTER UPDATE ON cash_reallocations
  FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at
  BEGIN
    UPDATE cash_reallocations SET updated_at = datetime('now') WHERE id = NEW.id;
  END;
  `);

  upgrade(db);
  createIntegrityTriggers(db);

  const count = db.prepare("SELECT COUNT(*) AS c FROM events").get() as { c: number };
  if (count.c === 0) seed(db);
}

function seed(db: DatabaseSync) {
  const insEvent = db.prepare(
    `INSERT INTO events (slug,title,description,event_date,location,status,cover_image,completed_at,event_time)
     VALUES (?,?,?,?,?,?,?,?,?)`
  );
  const insItem = db.prepare(
    `INSERT INTO items (event_id,name,target_qty,target_label,unit,note,sort_order,is_open,kind,category) VALUES (?,?,?,?,?,?,?,?,?,?)`
  );
  const insSub = db.prepare(
    `INSERT INTO submissions (event_id,item_id,nickname,qty,qty_label,message,contact,status,track_code,decided_at,decision_note)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  );
  const insFul = db.prepare(
    `INSERT INTO fulfillments (item_id,submission_id,person_name,qty,qty_label,is_pic,received,note) VALUES (?,?,?,?,?,?,?,?)`
  );
  const insSurplus = db.prepare(
    `INSERT INTO surplus (event_id,item_id,item_name,qty,qty_label,condition,decision,decision_note,pic_name,outcome,resolved_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  );
  const insPhoto = db.prepare(
    `INSERT INTO photos (event_id,file_path,caption) VALUES (?,?,?)`
  );

  // ---- Kegiatan aktif: Persiapan Acara Cigatas ----
  const active = insEvent.run(
    "persiapan-acara-cigatas",
    "Persiapan Acara Cigatas",
    "Bersama kita penuhi kebutuhan acara komunitas Cigatas. Pilih item yang ingin kamu bantu — sekecil apa pun, sangat berarti.",
    nextSunday(),
    "Balai Warga Cigatas",
    "active",
    null,
    null,
    "19:30"
  );
  const eid = Number(active.lastInsertRowid);

  const items: Array<[string, number | null, string, string, string, number, string]> = [
    ["Beras", 40, "40 Kg", "Kg", "Untuk konsumsi bersama saat acara.", 0, "sembako"],
    ["Kopi Campur", 8, "8 Dus", "Dus", "Sajian hangat untuk warga yang hadir.", 1, "sembako"],
    ["Air Mineral", null, "Secukupnya", "", "Botol atau gelas, sesuai kesediaan.", 2, "sembako"],
    ["Gula Pasir", 6, "6 Kg", "Kg", "Pendamping kopi dan teh.", 3, "sembako"],
    ["Mie Instan", 5, "5 Dus", "Dus", "Cadangan konsumsi panitia.", 4, "sembako"],
    ["Snack Anak", 60, "60 Bungkus", "Bungkus", "Untuk adik-adik yang ikut hadir.", 5, "sembako"],
    ["Kantong Plastik", null, "Secukupnya", "", "Membantu pembagian barang.", 6, "barang"],
    ["Tikar / Karpet", 6, "6 Lembar", "Lembar", "Alas duduk jamaah saat acara.", 7, "barang"],
    ["Sound System & Mic", 1, "1 Set", "Set", "Pengeras suara dan mikrofon acara.", 8, "barang"],
    ["Kebutuhan Lainnya", null, "Sesuai arahan panitia", "", "Terbuka untuk bantuan lain yang bermanfaat.", 9, "lainnya"],
  ];
  const itemIds: number[] = [];
  for (const [name, qty, label, unit, note, order, category] of items) {
    itemIds.push(Number(insItem.run(eid, name, qty, label, unit, note, order, 1, "barang", category).lastInsertRowid));
  }

  // Kebutuhan tenaga (bantuan non-barang) untuk kegiatan aktif.
  const tenaga: Array<[string, number | null, string, string, string, number]> = [
    ["Juru Parkir", 4, "4 Orang", "Orang", "Mengatur parkir kendaraan jamaah dengan ramah.", 90],
    ["Tenaga Masak (Dapur Umum)", 6, "6 Orang", "Orang", "Membantu memasak konsumsi untuk tamu.", 91],
    ["Tenaga Bongkar & Angkut", 4, "4 Orang", "Orang", "Menyiapkan dan menata barang di lokasi.", 92],
    ["Tenaga Kebersihan", 3, "3 Orang", "Orang", "Merapikan lokasi sebelum dan sesudah acara.", 93],
    ["Penerima Tamu", 3, "3 Orang", "Orang", "Menyambut dan mengarahkan tamu ke tempat duduk.", 94],
  ];
  const tenagaIds: number[] = [];
  for (const [name, qty, label, unit, note, order] of tenaga) {
    tenagaIds.push(Number(insItem.run(eid, name, qty, label, unit, note, order, 1, "tenaga", "tenaga").lastInsertRowid));
  }
  db.prepare(
    `INSERT INTO submissions (event_id,item_id,nickname,qty,qty_label,unit,availability,message,contact,status,track_code)
     VALUES (?,?,?,?,?,?,?,?,?,'pending',?)`
  ).run(eid, tenagaIds[0], "Mas Ridwan", 1, "1 Orang", "Orang", "Sabtu, 16.00–20.00 WIB", "Siap bantu mengatur parkir jamaah.", "", "CGT-TENAGA-01");

  // Beras & Kopi sudah terpenuhi
  const s1 = insSub.run(eid, itemIds[0], "Kang Asep", 40, "40 Kg", "Beras dari rumah, siap diantar Sabtu.", "", "approved", "CGT-BERAS-01", now(), "Silakan antar ke balai warga, terima kasih!").lastInsertRowid;
  insFul.run(itemIds[0], Number(s1), "Kang Asep", 40, "40 Kg", 1, 1, "Diterima penuh, dititipkan di gudang balai.");
  const s2 = insSub.run(eid, itemIds[1], "Teh Nisa", 8, "8 Dus", "Kopi campur dari warung saya.", "", "approved", "CGT-KOPI-01", now(), "Ditunggu di balai warga ya.").lastInsertRowid;
  insFul.run(itemIds[1], Number(s2), "Teh Nisa", 8, "8 Dus", 1, 1, "Diterima penuh.");

  // Air mineral dalam proses
  const s3 = insSub.run(eid, itemIds[2], "Mang Ujang", 2, "2 Dus", "Saya sanggup 2 dus air mineral.", "", "approved", "CGT-AIR-01", now(), "Terima kasih, sisanya kita cari bersama.").lastInsertRowid;
  insFul.run(itemIds[2], Number(s3), "Mang Ujang", 2, "2 Dus", 1, 0, "Belum diantar, dijadwalkan Jumat.");
  insSub.run(eid, itemIds[2], "Bu Ratna", 1, "1 Dus", "Menyusul 1 dus kalau masih kurang.", "", "pending", "CGT-AIR-02", null, "");

  // Gula & Mie terpenuhi
  const s4 = insSub.run(eid, itemIds[3], "Pak Haji Dedi", 6, "6 Kg", "Gula pasir 6 kg dari saya.", "", "approved", "CGT-GULA-01", now(), "Matur nuwun.").lastInsertRowid;
  insFul.run(itemIds[3], Number(s4), "Pak Haji Dedi", 6, "6 Kg", 1, 1, "Diterima.");
  const s5 = insSub.run(eid, itemIds[4], "Mas Budi", 5, "5 Dus", "Mie instan 5 dus, siap.", "", "approved", "CGT-MIE-01", now(), "Siap, ditunggu.").lastInsertRowid;
  insFul.run(itemIds[4], Number(s5), "Mas Budi", 5, "5 Dus", 1, 1, "Diterima.");

  // Snack & lainnya masih dibuka
  insSub.run(eid, itemIds[5], "Teh Sari", 20, "20 Bungkus", "Snack untuk 20 anak dari saya.", "", "pending", "CGT-SNACK-01", null, "");

  // ---- Kegiatan selesai (arsip): Halal Bihalal Cigatas ----
  const past = insEvent.run(
    "halal-bihalal-cigatas-2025",
    "Halal Bihalal Cigatas",
    "Silaturahmi warga Cigatas setelah Idulfitri. Alhamdulillah berjalan lancar berkat gotong royong semua anggota.",
    "2025-04-13",
    "Halaman Masjid Cigatas",
    "archived",
    null,
    "2025-04-14 10:00:00",
    "09:00"
  );
  const pid = Number(past.lastInsertRowid);
  const pItems: Array<[string, number | null, string, string]> = [
    ["Beras", 30, "30 Kg", "Kg"],
    ["Kopi", 6, "6 Dus", "Dus"],
    ["Air Mineral", 10, "10 Dus", "Dus"],
    ["Kue Kering", 25, "25 Toples", "Toples"],
  ];
  const pItemIds: number[] = [];
  for (let i = 0; i < pItems.length; i++) {
    const [name, qty, label, unit] = pItems[i];
    pItemIds.push(Number(insItem.run(pid, name, qty, label, unit, "", i, 0, "barang", "sembako").lastInsertRowid));
  }
  const ps1 = insSub.run(pid, pItemIds[0], "Kang Asep", 32, "32 Kg", "Beras lebih dari target, tidak apa-apa.", "", "approved", "CGT-HB-BERAS", "2025-04-10 09:00:00", "Alhamdulillah, terima kasih.").lastInsertRowid;
  insFul.run(pItemIds[0], Number(ps1), "Kang Asep", 32, "32 Kg", 1, 1, "Diterima penuh.");
  const ps2 = insSub.run(pid, pItemIds[1], "Teh Nisa", 7, "7 Dus", "Kopi 7 dus.", "", "approved", "CGT-HB-KOPI", "2025-04-10 09:10:00", "Terima kasih.").lastInsertRowid;
  insFul.run(pItemIds[1], Number(ps2), "Teh Nisa", 7, "7 Dus", 1, 1, "Diterima.");
  const ps3 = insSub.run(pid, pItemIds[2], "Mang Ujang", 10, "10 Dus", "Air mineral 10 dus.", "", "approved", "CGT-HB-AIR", "2025-04-11 08:00:00", "Siap.").lastInsertRowid;
  insFul.run(pItemIds[2], Number(ps3), "Mang Ujang", 10, "10 Dus", 1, 1, "Diterima.");
  const ps4 = insSub.run(pid, pItemIds[3], "Bu Ratna", 25, "25 Toples", "Kue kering buatan sendiri.", "", "approved", "CGT-HB-KUE", "2025-04-11 10:00:00", "Masyaallah, terima kasih.").lastInsertRowid;
  insFul.run(pItemIds[3], Number(ps4), "Bu Ratna", 25, "25 Toples", 1, 1, "Diterima.");

  insSurplus.run(pid, pItemIds[0], "Beras", 2, "2 Kg", "sisa", "disimpan", "Sisa konsumsi, masih layak.", "Panitia Gudang", "Disimpan di gudang balai warga untuk kegiatan berikutnya.", "2025-04-14 10:00:00");
  insSurplus.run(pid, pItemIds[1], "Kopi", 1, "1 Dus", "sisa", "kegiatan_berikutnya", "Masih tersegel.", "Teh Nisa", "Dialokasikan untuk pengajian bulan depan.", "2025-04-14 10:00:00");
  insSurplus.run(pid, pItemIds[2], "Air Mineral", 2, "2 Dus", "sisa", "ditukar", "Ditukar dengan gula pasir di warung.", "Mang Ujang", "Ditukar 2 dus air dengan 3 kg gula pasir.", "2025-04-14 10:00:00");
  insSurplus.run(pid, pItemIds[3], "Kue Kering", 3, "3 Toples", "berlebih", "didonasikan", "Masih layak konsumsi.", "Bu Ratna", "Didonasikan ke panti asuhan Al-Ikhlas.", "2025-04-14 10:00:00");

  // Tanggal penerimaan diisi untuk barang yang sudah diterima.
  db.exec("UPDATE fulfillments SET received_at = created_at WHERE received = 1 AND received_at IS NULL");

  insPhoto.run(pid, "/images/arsip-1.webp", "Silaturahmi warga saat halal bihalal.");
  insPhoto.run(pid, "/images/arsip-2.webp", "Hasil gotong royong kebutuhan acara.");
}

function nextSunday(): string {
  const d = new Date();
  const day = d.getDay();
  const diff = (7 - day) % 7 || 7;
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}
function now(): string {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

export function resetDb() {
  if (db) {
    db.close();
    db = null;
  }
  if (fs.existsSync(DB_PATH)) fs.unlinkSync(DB_PATH);
  for (const suffix of ["-wal", "-shm"]) {
    const p = DB_PATH + suffix;
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
}
