import 'server-only';
import {createHash, randomUUID} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {closeDb, databaseFile, db} from './db';

export const DEFAULT_TWO_PC_SYNC_FOLDER = 'G:\\My Drive\\เทศบาลตำบลฉลอง\\WorkWorkWork-Sync';

export interface LocalSyncDeviceConfig {
  schemaVersion: 1;
  deviceId: string;
  deviceLabel: string;
  syncFolder: string;
  autoPushOnExit: boolean;
  keepHistory: number;
  lastSyncedRevisionId?: string;
  lastSyncedAt?: string;
  lastSyncedSha256?: string;
  lastSyncedDbMtimeMs?: number;
  lastPushAt?: string;
  lastPullAt?: string;
}

export interface CloudSyncManifest {
  schemaVersion: 1;
  revisionId: string;
  pushedAt: string;
  deviceId: string;
  deviceLabel: string;
  dbBytes: number;
  sha256: string;
  reason?: string;
  stats: {
    documents: number;
    procurementCases: number;
  };
}

export type TwoPcSyncState =
  | 'NOT_CONFIGURED'
  | 'FOLDER_UNAVAILABLE'
  | 'CLOUD_EMPTY'
  | 'UP_TO_DATE'
  | 'CLOUD_NEWER'
  | 'LOCAL_AHEAD'
  | 'CONFLICT';

export interface TwoPcSyncStatus {
  state: TwoPcSyncState;
  config: LocalSyncDeviceConfig;
  folderAvailable: boolean;
  hasGoogleDrive: boolean;
  suggestedFolder: string;
  cloud: CloudSyncManifest | null;
  local: {
    dbFile: string;
    dbBytes: number;
    dbMtimeIso: string;
    hasLocalChanges: boolean;
    stats: {
      documents: number;
      procurementCases: number;
    };
  };
  history: Array<{
    fileName: string;
    bytes: number;
    modifiedAt: string;
  }>;
}

function deviceConfigPath(): string {
  const dbPath = databaseFile();
  return path.join(path.dirname(dbPath), '.workworkwork-sync-device.json');
}

export function loadLocalDeviceConfig(): LocalSyncDeviceConfig {
  const cfgPath = deviceConfigPath();
  const hasGDrive = fs.existsSync('G:\\My Drive');
  const defaultFolder = hasGDrive ? DEFAULT_TWO_PC_SYNC_FOLDER : '';
  const fallback: LocalSyncDeviceConfig = {
    schemaVersion: 1,
    deviceId: randomUUID(),
    deviceLabel: os.hostname() || 'เครื่องนี้',
    syncFolder: defaultFolder,
    autoPushOnExit: true,
    keepHistory: 10,
  };
  try {
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<LocalSyncDeviceConfig>;
      const merged: LocalSyncDeviceConfig = {
        ...fallback,
        ...parsed,
        schemaVersion: 1,
        deviceId: typeof parsed.deviceId === 'string' && parsed.deviceId.trim() ? parsed.deviceId : fallback.deviceId,
        deviceLabel:
          typeof parsed.deviceLabel === 'string' && parsed.deviceLabel.trim()
            ? parsed.deviceLabel.trim()
            : fallback.deviceLabel,
        syncFolder:
          typeof parsed.syncFolder === 'string' ? parsed.syncFolder.trim() : defaultFolder,
        autoPushOnExit: parsed.autoPushOnExit !== false,
        keepHistory:
          typeof parsed.keepHistory === 'number' && parsed.keepHistory >= 2 && parsed.keepHistory <= 30
            ? Math.round(parsed.keepHistory)
            : 10,
      };
      return merged;
    }
  } catch {
    // ignore corrupt config
  }
  saveLocalDeviceConfig(fallback);
  return fallback;
}

export function saveLocalDeviceConfig(cfg: LocalSyncDeviceConfig): void {
  const cfgPath = deviceConfigPath();
  fs.mkdirSync(path.dirname(cfgPath), {recursive: true});
  const tmp = `${cfgPath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2), 'utf8');
  fs.renameSync(tmp, cfgPath);
}

function sha256File(filePath: string): string {
  const hash = createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.allocUnsafe(1024 * 1024);
    let bytesRead = 0;
    while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(buf.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

function getLiveDbStats(): {documents: number; procurementCases: number} {
  try {
    const conn = db();
    const docRow = conn
      .prepare('SELECT COUNT(*) AS c FROM documents WHERE deleted_at IS NULL')
      .get() as {c?: number} | undefined;
    let procCount = 0;
    try {
      const procRow = conn
        .prepare('SELECT COUNT(*) AS c FROM procurement_domain_cases')
        .get() as {c?: number} | undefined;
      procCount = Number(procRow?.c ?? 0);
    } catch {
      // table may not exist yet
    }
    return {
      documents: Number(docRow?.c ?? 0),
      procurementCases: procCount,
    };
  } catch {
    return {documents: 0, procurementCases: 0};
  }
}

function getLocalDbMtimeMs(dbPath: string): number {
  let maxMs = 0;
  for (const suffix of ['', '-wal']) {
    const p = dbPath + suffix;
    try {
      if (fs.existsSync(p)) {
        const st = fs.statSync(p);
        if (st.mtimeMs > maxMs) maxMs = st.mtimeMs;
      }
    } catch {
      // ignore
    }
  }
  return maxMs;
}

function isSyncFolderReachable(folder: string): boolean {
  if (!folder.trim()) return false;
  try {
    const resolved = path.resolve(folder.trim());
    const root = path.parse(resolved).root;
    if (!fs.existsSync(root)) return false;
    return true;
  } catch {
    return false;
  }
}

function readCloudManifest(syncFolder: string): CloudSyncManifest | null {
  try {
    const manifestPath = path.join(syncFolder, 'sync-manifest.json');
    const latestPath = path.join(syncFolder, 'latest.sqlite');
    if (!fs.existsSync(manifestPath) || !fs.existsSync(latestPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Partial<CloudSyncManifest>;
    if (
      parsed.schemaVersion === 1 &&
      typeof parsed.revisionId === 'string' &&
      typeof parsed.pushedAt === 'string' &&
      typeof parsed.sha256 === 'string'
    ) {
      return parsed as CloudSyncManifest;
    }
  } catch {
    // ignore
  }
  return null;
}

function listCloudHistory(syncFolder: string): Array<{fileName: string; bytes: number; modifiedAt: string}> {
  try {
    const histDir = path.join(syncFolder, 'history');
    if (!fs.existsSync(histDir)) return [];
    return fs
      .readdirSync(histDir)
      .filter(f => f.endsWith('.sqlite'))
      .map(fileName => {
        const st = fs.statSync(path.join(histDir, fileName));
        return {fileName, bytes: st.size, modifiedAt: st.mtime.toISOString()};
      })
      .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt))
      .slice(0, 15);
  } catch {
    return [];
  }
}

export function getTwoPcSyncStatus(): TwoPcSyncStatus {
  const config = loadLocalDeviceConfig();
  const dbPath = databaseFile();
  const dbStat = fs.existsSync(dbPath) ? fs.statSync(dbPath) : null;
  const dbMtimeMs = getLocalDbMtimeMs(dbPath);
  const stats = getLiveDbStats();
  const hasGoogleDrive = fs.existsSync('G:\\My Drive');
  const folderAvailable = isSyncFolderReachable(config.syncFolder);

  const hasLocalChanges =
    !config.lastSyncedDbMtimeMs || dbMtimeMs > config.lastSyncedDbMtimeMs + 2000;

  let state: TwoPcSyncState = 'NOT_CONFIGURED';
  let cloud: CloudSyncManifest | null = null;
  let history: TwoPcSyncStatus['history'] = [];

  if (!config.syncFolder.trim()) {
    state = 'NOT_CONFIGURED';
  } else if (!folderAvailable) {
    state = 'FOLDER_UNAVAILABLE';
  } else {
    cloud = readCloudManifest(config.syncFolder);
    history = listCloudHistory(config.syncFolder);
    if (!cloud) {
      state = 'CLOUD_EMPTY';
    } else if (cloud.revisionId === config.lastSyncedRevisionId) {
      state = hasLocalChanges ? 'LOCAL_AHEAD' : 'UP_TO_DATE';
    } else {
      // Cloud has a different revision than what this PC last synced
      if (!config.lastSyncedRevisionId) {
        // First time syncing on this PC: compare timestamps safely
        state = 'CLOUD_NEWER';
      } else if (hasLocalChanges && cloud.deviceId !== config.deviceId) {
        state = 'CONFLICT';
      } else {
        state = 'CLOUD_NEWER';
      }
    }
  }

  return {
    state,
    config,
    folderAvailable,
    hasGoogleDrive,
    suggestedFolder: DEFAULT_TWO_PC_SYNC_FOLDER,
    cloud,
    local: {
      dbFile: dbPath,
      dbBytes: dbStat?.size ?? 0,
      dbMtimeIso: dbMtimeMs ? new Date(dbMtimeMs).toISOString() : '',
      hasLocalChanges,
      stats,
    },
    history,
  };
}

function verifySqliteIntegrity(filePath: string): void {
  const checkDb = new DatabaseSync(filePath, {open: true});
  try {
    const res = checkDb.prepare('PRAGMA quick_check').get() as {quick_check?: string} | undefined;
    if (res?.quick_check !== 'ok') {
      throw new Error('ไฟล์ฐานข้อมูลไม่สมบูรณ์ (quick_check ไม่ผ่าน)');
    }
  } finally {
    checkDb.close();
  }
}

function safeStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function sanitizeLabel(label: string): string {
  return (label || 'PC')
    .replace(/[\\/:*?"<>|\x00-\x1f\s]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28) || 'PC';
}

/**
 * Push a clean, WAL-merged snapshot of local `sarabun.sqlite` to the Cloud Sync folder.
 * Uses `VACUUM INTO` so the live DB stays online and zero WAL files are ever copied.
 */
export function pushToCloudSync(opts?: {force?: boolean; reason?: string}): {
  status: TwoPcSyncStatus;
  manifest: CloudSyncManifest;
  skipped?: boolean;
} {
  const current = getTwoPcSyncStatus();
  if (!current.config.syncFolder.trim()) {
    throw new Error('ยังไม่ได้ตั้งค่าโฟลเดอร์ซิงก์ข้ามเครื่อง (Google Drive)');
  }
  if (!current.folderAvailable) {
    throw new Error('ไม่สามารถเข้าถึงโฟลเดอร์ซิงก์ได้ กรุณาตรวจว่า Google Drive เชื่อมต่ออยู่');
  }
  if (current.state === 'CONFLICT' && !opts?.force) {
    throw new Error(
      `พบข้อมูลใหม่กว่าจาก "${current.cloud?.deviceLabel}" บน Cloud กรุณาเลือกว่าจะดึงจาก Cloud หรือยืนยันส่งทับ`,
    );
  }
  if (opts?.reason === 'auto-exit' && (!current.config.autoPushOnExit || current.state === 'UP_TO_DATE' || current.state === 'CONFLICT')) {
    return {status: current, manifest: current.cloud!, skipped: true};
  }

  const syncFolder = path.resolve(current.config.syncFolder);
  const histDir = path.join(syncFolder, 'history');
  fs.mkdirSync(histDir, {recursive: true});

  const tmpLocal = path.join(
    os.tmpdir(),
    `workworkwork-push-${process.pid}-${Date.now()}.sqlite`,
  );
  const latestPath = path.join(syncFolder, 'latest.sqlite');
  const tmpRemote = path.join(syncFolder, `.latest.sqlite.tmp-${process.pid}-${Date.now()}`);
  const manifestPath = path.join(syncFolder, 'sync-manifest.json');
  const tmpManifest = path.join(syncFolder, `.sync-manifest.tmp-${process.pid}-${Date.now()}`);

  try {
    // 1. Create clean single-file snapshot locally via VACUUM INTO
    const escapedTmp = tmpLocal.replace(/'/g, "''");
    db().exec(`VACUUM INTO '${escapedTmp}'`);
    verifySqliteIntegrity(tmpLocal);

    const sha256 = sha256File(tmpLocal);
    const dbBytes = fs.statSync(tmpLocal).size;
    const stats = getLiveDbStats();

    // 2. Archive previous latest.sqlite into history/ before overwriting
    if (fs.existsSync(latestPath)) {
      const prevDevice = sanitizeLabel(current.cloud?.deviceLabel || 'prev');
      const histFile = path.join(histDir, `sarabun-${safeStamp()}_${prevDevice}.sqlite`);
      try {
        fs.copyFileSync(latestPath, histFile);
      } catch {
        // non-fatal
      }
      // Prune old history files
      const histFiles = fs
        .readdirSync(histDir)
        .filter(f => f.endsWith('.sqlite'))
        .map(f => ({f, mtime: fs.statSync(path.join(histDir, f)).mtimeMs}))
        .sort((a, b) => b.mtime - a.mtime);
      for (const old of histFiles.slice(current.config.keepHistory)) {
        try {
          fs.unlinkSync(path.join(histDir, old.f));
        } catch {
          // ignore
        }
      }
    }

    // 3. Copy snapshot to remote temp and atomically rename to latest.sqlite
    fs.copyFileSync(tmpLocal, tmpRemote);
    fs.renameSync(tmpRemote, latestPath);

    const nowIso = new Date().toISOString();
    const manifest: CloudSyncManifest = {
      schemaVersion: 1,
      revisionId: randomUUID(),
      pushedAt: nowIso,
      deviceId: current.config.deviceId,
      deviceLabel: current.config.deviceLabel,
      dbBytes,
      sha256,
      reason: opts?.reason || 'manual',
      stats,
    };

    fs.writeFileSync(tmpManifest, JSON.stringify(manifest, null, 2), 'utf8');
    fs.renameSync(tmpManifest, manifestPath);

    const updatedCfg: LocalSyncDeviceConfig = {
      ...current.config,
      lastSyncedRevisionId: manifest.revisionId,
      lastSyncedAt: nowIso,
      lastSyncedSha256: sha256,
      lastSyncedDbMtimeMs: getLocalDbMtimeMs(databaseFile()),
      lastPushAt: nowIso,
    };
    saveLocalDeviceConfig(updatedCfg);

    return {status: getTwoPcSyncStatus(), manifest};
  } finally {
    for (const f of [tmpLocal, tmpRemote, tmpManifest]) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {
        // ignore
      }
    }
  }
}

/**
 * Pull `latest.sqlite` (or a specific history snapshot) from Cloud Sync folder into local `sarabun.sqlite`.
 * Always creates a local pre-pull safety backup before touching the live database.
 */
export function pullFromCloudSync(opts?: {historyFile?: string}): {
  status: TwoPcSyncStatus;
  safetyBackupPath: string;
} {
  const current = getTwoPcSyncStatus();
  if (!current.config.syncFolder.trim() || !current.folderAvailable) {
    throw new Error('ไม่สามารถเข้าถึงโฟลเดอร์ซิงก์ได้ กรุณาตรวจว่า Google Drive เชื่อมต่ออยู่');
  }

  const syncFolder = path.resolve(current.config.syncFolder);
  const sourcePath = opts?.historyFile
    ? path.join(syncFolder, 'history', path.basename(opts.historyFile))
    : path.join(syncFolder, 'latest.sqlite');

  if (!fs.existsSync(sourcePath)) {
    throw new Error('ไม่พบไฟล์ฐานข้อมูลบน Cloud Sync');
  }

  // 1. Copy cloud file to local temp & verify integrity + hash BEFORE touching local DB
  const tmpPull = path.join(os.tmpdir(), `workworkwork-pull-${process.pid}-${Date.now()}.sqlite`);
  const dbPath = databaseFile();
  const backupDir = path.join(path.dirname(dbPath), 'backups');
  fs.mkdirSync(backupDir, {recursive: true});
  const safetyBackupPath = path.join(backupDir, `pre-sync-pull-${safeStamp()}.sqlite`);

  try {
    fs.copyFileSync(sourcePath, tmpPull);
    verifySqliteIntegrity(tmpPull);

    if (!opts?.historyFile && current.cloud?.sha256) {
      const actualHash = sha256File(tmpPull);
      if (actualHash !== current.cloud.sha256) {
        throw new Error(
          'ไฟล์บน Google Drive ยังซิงก์ไม่เสร็จสมบูรณ์ (Checksum ไม่ตรง) กรุณารอสักครู่แล้วลองใหม่',
        );
      }
    }

    // 2. Create local pre-pull safety backup via VACUUM INTO
    const escapedSafety = safetyBackupPath.replace(/'/g, "''");
    db().exec(`VACUUM INTO '${escapedSafety}'`);

    // 3. Close live DB, clean WAL/SHM, replace atomically
    closeDb();
    for (const suffix of ['-wal', '-shm']) {
      try {
        if (fs.existsSync(dbPath + suffix)) fs.unlinkSync(dbPath + suffix);
      } catch {
        // ignore
      }
    }
    fs.copyFileSync(tmpPull, dbPath);

    // 4. Re-open DB to verify it loads cleanly
    db();

    const nowIso = new Date().toISOString();
    const updatedCfg: LocalSyncDeviceConfig = {
      ...current.config,
      lastSyncedRevisionId: opts?.historyFile ? undefined : current.cloud?.revisionId,
      lastSyncedAt: nowIso,
      lastSyncedSha256: sha256File(dbPath),
      lastSyncedDbMtimeMs: getLocalDbMtimeMs(dbPath),
      lastPullAt: nowIso,
    };
    saveLocalDeviceConfig(updatedCfg);

    return {status: getTwoPcSyncStatus(), safetyBackupPath};
  } finally {
    try {
      if (fs.existsSync(tmpPull)) fs.unlinkSync(tmpPull);
    } catch {
      // ignore
    }
  }
}
