import type { ProjectSnapshot } from '../types/models';
import { validateProjectSnapshot } from '../storage/backupValidation';
import { sha256Hex } from './aiProtocolExport';

export interface ZipInputEntry {
  path: string;
  data: Uint8Array | string;
}

export interface ProjectZipManifest {
  format: 'writing-studio-pc-zip';
  version: 1;
  protocol_version: '2.0';
  schema_version: 2;
  project_id: string;
  project_title: string;
  exported_at: string;
  counts: {
    chapters: number;
    entities: number;
    relations: number;
    changelog: number;
    aiExports: number;
    aiImports: number;
  };
  snapshot_sha256: string;
}

const ZIP_LOCAL_FILE_HEADER_SIG = 0x04034b50;
const ZIP_CENTRAL_DIR_HEADER_SIG = 0x02014b50;
const ZIP_EOCD_SIG = 0x06054b50;
const UTF8_FILENAME_FLAG = 0x0800;

/**
 * Precomputed IEEE 802.3 CRC-32 lookup table (polynomial 0xEDB88320).
 */
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function getDosDateTime(date = new Date()): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, Math.min(2107, date.getFullYear()));
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);

  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

function sanitizeZipEntryPath(rawPath: string): string {
  return rawPath
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .split('/')
    .filter((segment) => segment && segment !== '.' && segment !== '..')
    .join('/');
}

/**
 * Pure-TypeScript standard PKZIP writer using STORE (method 0),
 * UTF-8 filename flag (0x0800), and IEEE CRC-32.
 */
export function createZipBlob(entries: ZipInputEntry[]): Blob {
  const encoder = new TextEncoder();
  const { dosTime, dosDate } = getDosDateTime(new Date());

  interface PreparedEntry {
    pathBytes: Uint8Array;
    dataBytes: Uint8Array;
    crc32: number;
    localHeaderOffset: number;
  }

  const prepared: PreparedEntry[] = [];
  let localSectionSize = 0;
  let centralDirSize = 0;

  for (const entry of entries) {
    const cleanPath = sanitizeZipEntryPath(entry.path);
    if (!cleanPath) continue;
    const pathBytes = encoder.encode(cleanPath);
    const dataBytes =
      typeof entry.data === 'string' ? encoder.encode(entry.data) : entry.data;
    const crc32 = computeCrc32(dataBytes);

    prepared.push({
      pathBytes,
      dataBytes,
      crc32,
      localHeaderOffset: localSectionSize,
    });

    localSectionSize += 30 + pathBytes.length + dataBytes.length;
    centralDirSize += 46 + pathBytes.length;
  }

  const totalSize = localSectionSize + centralDirSize + 22;
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);

  let offset = 0;

  // 1. Write Local File Headers + File Data
  for (const item of prepared) {
    view.setUint32(offset, ZIP_LOCAL_FILE_HEADER_SIG, true);
    view.setUint16(offset + 4, 20, true); // Version needed to extract (2.0)
    view.setUint16(offset + 6, UTF8_FILENAME_FLAG, true); // General purpose bit flag (UTF-8)
    view.setUint16(offset + 8, 0, true); // Compression method: 0 (STORE)
    view.setUint16(offset + 10, dosTime, true);
    view.setUint16(offset + 12, dosDate, true);
    view.setUint32(offset + 14, item.crc32, true);
    view.setUint32(offset + 18, item.dataBytes.length, true); // Compressed size
    view.setUint32(offset + 22, item.dataBytes.length, true); // Uncompressed size
    view.setUint16(offset + 26, item.pathBytes.length, true); // File name length
    view.setUint16(offset + 28, 0, true); // Extra field length
    offset += 30;

    out.set(item.pathBytes, offset);
    offset += item.pathBytes.length;

    out.set(item.dataBytes, offset);
    offset += item.dataBytes.length;
  }

  const centralDirOffset = offset;

  // 2. Write Central Directory File Headers
  for (const item of prepared) {
    view.setUint32(offset, ZIP_CENTRAL_DIR_HEADER_SIG, true);
    view.setUint16(offset + 4, 20, true); // Version made by
    view.setUint16(offset + 6, 20, true); // Version needed to extract
    view.setUint16(offset + 8, UTF8_FILENAME_FLAG, true); // General purpose bit flag (UTF-8)
    view.setUint16(offset + 10, 0, true); // Compression method: 0 (STORE)
    view.setUint16(offset + 12, dosTime, true);
    view.setUint16(offset + 14, dosDate, true);
    view.setUint32(offset + 16, item.crc32, true);
    view.setUint32(offset + 20, item.dataBytes.length, true); // Compressed size
    view.setUint32(offset + 24, item.dataBytes.length, true); // Uncompressed size
    view.setUint16(offset + 28, item.pathBytes.length, true); // File name length
    view.setUint16(offset + 30, 0, true); // Extra field length
    view.setUint16(offset + 32, 0, true); // File comment length
    view.setUint16(offset + 34, 0, true); // Disk number start
    view.setUint16(offset + 36, 0, true); // Internal file attributes
    view.setUint32(offset + 38, 0, true); // External file attributes
    view.setUint32(offset + 42, item.localHeaderOffset, true); // Relative offset of local header
    offset += 46;

    out.set(item.pathBytes, offset);
    offset += item.pathBytes.length;
  }

  // 3. Write End of Central Directory (EOCD)
  view.setUint32(offset, ZIP_EOCD_SIG, true);
  view.setUint16(offset + 4, 0, true); // Number of this disk
  view.setUint16(offset + 6, 0, true); // Disk where central directory starts
  view.setUint16(offset + 8, prepared.length, true); // Number of central dir records on this disk
  view.setUint16(offset + 10, prepared.length, true); // Total number of central dir records
  view.setUint32(offset + 12, centralDirSize, true); // Size of central directory
  view.setUint32(offset + 16, centralDirOffset, true); // Offset of start of central directory
  view.setUint16(offset + 20, 0, true); // Comment length

  return new Blob([out], { type: 'application/zip' });
}

function safeFileSegment(id: string, fallback: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9_-]/g, '_').trim();
  return cleaned || fallback;
}

/**
 * Packs a complete ProjectSnapshot into a standards-compliant .zip archive
 * containing both the open human-readable folder hierarchy (.md / .json / .jsonl)
 * and the canonical snapshot.json + manifest.json with SHA-256 digest.
 */
export async function buildProjectZipBackup(
  snapshot: ProjectSnapshot
): Promise<{ blob: Blob; manifest: ProjectZipManifest }> {
  const snapshotJson = JSON.stringify(snapshot, null, 2);
  const snapshotSha256 = await sha256Hex(snapshotJson);
  const exportedAt = snapshot.exportedAt || new Date().toISOString();

  const manifest: ProjectZipManifest = {
    format: 'writing-studio-pc-zip',
    version: 1,
    protocol_version: '2.0',
    schema_version: 2,
    project_id: snapshot.project.id,
    project_title: snapshot.project.title,
    exported_at: exportedAt,
    counts: {
      chapters: snapshot.chaptersMeta.length,
      entities: (snapshot.worldEntities ?? []).length,
      relations: (snapshot.worldRelations ?? []).length,
      changelog: (snapshot.changelog ?? []).length,
      aiExports: (snapshot.aiExports ?? []).length,
      aiImports: (snapshot.aiImports ?? []).length,
    },
    snapshot_sha256: snapshotSha256,
  };

  const entries: ZipInputEntry[] = [];

  // 1. Root project metadata
  entries.push({
    path: 'project.json',
    data: JSON.stringify(snapshot.project, null, 2),
  });

  // 2. Manuscript structure + individual chapter .md files
  entries.push({
    path: 'manuscript/structure.json',
    data: JSON.stringify(
      {
        parts: snapshot.structure.parts,
        chaptersMeta: snapshot.chaptersMeta,
      },
      null,
      2
    ),
  });

  for (const chMeta of snapshot.chaptersMeta) {
    const safeId = safeFileSegment(chMeta.id, 'chapter');
    const body = snapshot.chaptersContent[chMeta.id] ?? '';
    entries.push({
      path: `manuscript/chapters/${safeId}.md`,
      data: body,
    });
  }

  // 3. World schema, individual entity .json files, and relations.json
  entries.push({
    path: 'world/schema.json',
    data: JSON.stringify(snapshot.worldSchema, null, 2),
  });

  for (const entity of snapshot.worldEntities ?? []) {
    const safeId = safeFileSegment(entity.id, 'entity');
    entries.push({
      path: `world/entities/${safeId}.json`,
      data: JSON.stringify(entity, null, 2),
    });
  }

  entries.push({
    path: 'world/relations.json',
    data: JSON.stringify(snapshot.worldRelations ?? [], null, 2),
  });

  // 4. Private chapter & fragment notes
  entries.push({
    path: 'notes/chapter-notes.json',
    data: JSON.stringify(snapshot.chapterNotes, null, 2),
  });

  entries.push({
    path: 'notes/fragment-notes.json',
    data: JSON.stringify(snapshot.fragmentNotes ?? [], null, 2),
  });

  // 5. Changelog JSONL
  const changelogLines = (snapshot.changelog ?? [])
    .map((entry) => JSON.stringify(entry))
    .join('\n');
  entries.push({
    path: 'history/changelog.jsonl',
    data: changelogLines ? `${changelogLines}\n` : '',
  });

  // 6. AI exports & imports
  for (const exp of snapshot.aiExports ?? []) {
    const safeId = safeFileSegment(exp.export_id, 'export');
    entries.push({
      path: `ai/exports/${safeId}.json`,
      data: JSON.stringify(exp, null, 2),
    });
  }

  for (const imp of snapshot.aiImports ?? []) {
    const safeId = safeFileSegment(imp.import_id, 'import');
    const sessionProposals = (snapshot.aiProposals ?? []).filter(
      (p) => p.importId === imp.import_id
    );
    entries.push({
      path: `ai/imports/${safeId}.json`,
      data: JSON.stringify(
        {
          session: imp,
          proposals: sessionProposals,
        },
        null,
        2
      ),
    });
  }

  // 7. Canonical snapshot.json & manifest.json
  entries.push({
    path: 'snapshot.json',
    data: snapshotJson,
  });

  entries.push({
    path: 'manifest.json',
    data: JSON.stringify(manifest, null, 2),
  });

  const blob = createZipBlob(entries);
  return { blob, manifest };
}

async function inflateRawBytes(
  compressed: Uint8Array,
  expectedUncompressedSize: number
): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') {
    return null;
  }
  try {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    await writer.write(new Uint8Array(compressed));
    await writer.close();

    const reader = ds.readable.getReader();
    const chunks: Uint8Array[] = [];
    let totalLen = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        totalLen += value.byteLength;
      }
    }

    const result = new Uint8Array(
      expectedUncompressedSize > 0 ? Math.max(totalLen, expectedUncompressedSize) : totalLen
    );
    let offset = 0;
    for (const chunk of chunks) {
      result.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return result.subarray(0, totalLen);
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Reads a .zip file, verifies ZIP headers and per-file IEEE CRC-32 checksums,
 * validates manifest.json and SHA-256 digest of snapshot.json, and validates
 * the full project snapshot via validateProjectSnapshot.
 */
export async function parseAndVerifyProjectZip(
  file: File
): Promise<
  | { ok: true; manifest: ProjectZipManifest; snapshot: ProjectSnapshot }
  | { ok: false; error: string }
> {
  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    return {
      ok: false,
      error: 'Не вдалося прочитати обраний ZIP-файл.',
    };
  }

  if (buffer.byteLength < 22) {
    return {
      ok: false,
      error: 'Обраний файл не є коректним ZIP-архівом (файл занадто малий або пошкоджений).',
    };
  }

  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  // Quick check for PK signature at start
  if (view.getUint32(0, true) !== ZIP_LOCAL_FILE_HEADER_SIG) {
    return {
      ok: false,
      error: 'Обраний файл не є ZIP-архівом (відсутня сигнатура PKZIP).',
    };
  }

  // Locate End of Central Directory (EOCD) scanning backwards
  const minEocdOffset = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let pos = bytes.length - 22; pos >= minEocdOffset; pos--) {
    if (view.getUint32(pos, true) === ZIP_EOCD_SIG) {
      const commentLen = view.getUint16(pos + 20, true);
      if (pos + 22 + commentLen === bytes.length) {
        eocdOffset = pos;
        break;
      }
    }
  }

  if (eocdOffset === -1) {
    return {
      ok: false,
      error: 'Архів пошкоджено або обрізано: не знайдено каталог ZIP (EOCD).',
    };
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const centralDirSize = view.getUint32(eocdOffset + 12, true);
  const centralDirOffset = view.getUint32(eocdOffset + 16, true);

  if (
    centralDirOffset + centralDirSize > eocdOffset ||
    totalEntries === 0
  ) {
    return {
      ok: false,
      error: 'Архів пошкоджено: некоректні межі центрального каталогу ZIP.',
    };
  }

  const decoder = new TextDecoder('utf-8');
  const extractedTextFiles = new Map<string, string>();
  let cdPos = centralDirOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (cdPos + 46 > eocdOffset) {
      return {
        ok: false,
        error: 'Архів пошкоджено: центральний каталог ZIP обірвано.',
      };
    }

    const sig = view.getUint32(cdPos, true);
    if (sig !== ZIP_CENTRAL_DIR_HEADER_SIG) {
      return {
        ok: false,
        error: 'Архів пошкоджено: некоректний заголовок запису в каталозі ZIP.',
      };
    }

    const compressionMethod = view.getUint16(cdPos + 10, true);
    const expectedCrc32 = view.getUint32(cdPos + 16, true);
    const compressedSize = view.getUint32(cdPos + 20, true);
    const uncompressedSize = view.getUint32(cdPos + 24, true);
    const fileNameLen = view.getUint16(cdPos + 28, true);
    const extraLen = view.getUint16(cdPos + 30, true);
    const commentLen = view.getUint16(cdPos + 32, true);
    const localHeaderOffset = view.getUint32(cdPos + 42, true);

    const nameStart = cdPos + 46;
    const nameEnd = nameStart + fileNameLen;
    if (nameEnd + extraLen + commentLen > eocdOffset) {
      return {
        ok: false,
        error: 'Архів пошкоджено: некоректна довжина імені файлу в каталозі ZIP.',
      };
    }

    const rawEntryName = decoder.decode(bytes.subarray(nameStart, nameEnd));
    const entryPath = sanitizeZipEntryPath(rawEntryName);
    cdPos = nameEnd + extraLen + commentLen;

    // Skip directory entries
    if (!entryPath || rawEntryName.endsWith('/')) {
      continue;
    }

    if (localHeaderOffset + 30 > centralDirOffset) {
      return {
        ok: false,
        error: `Архів пошкоджено: некоректне зміщення файлу «${entryPath}».`,
      };
    }

    const localSig = view.getUint32(localHeaderOffset, true);
    if (localSig !== ZIP_LOCAL_FILE_HEADER_SIG) {
      return {
        ok: false,
        error: `Архів пошкоджено: відсутній локальний заголовок файлу «${entryPath}».`,
      };
    }

    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;

    if (dataEnd > centralDirOffset) {
      return {
        ok: false,
        error: `Архів пошкоджено: вміст файлу «${entryPath}» виходить за межі архіву.`,
      };
    }

    const compressedBytes = bytes.subarray(dataStart, dataEnd);
    let fileBytes: Uint8Array;

    if (compressionMethod === 0) {
      fileBytes = compressedBytes;
    } else if (compressionMethod === 8) {
      const inflated = await inflateRawBytes(compressedBytes, uncompressedSize);
      if (!inflated) {
        return {
          ok: false,
          error: `Не вдалося розпакувати стиснений файл «${entryPath}» (DEFLATE).`,
        };
      }
      fileBytes = inflated;
    } else {
      return {
        ok: false,
        error: `Непідтримуваний метод стиснення ZIP (${compressionMethod}) у файлі «${entryPath}».`,
      };
    }

    if (fileBytes.byteLength !== uncompressedSize) {
      return {
        ok: false,
        error: `Архів пошкоджено: розмір файлу «${entryPath}» не збігається з заголовком ZIP.`,
      };
    }

    const actualCrc32 = computeCrc32(fileBytes);
    if (actualCrc32 !== expectedCrc32) {
      return {
        ok: false,
        error: `Архів пошкоджено: помилка контрольної суми CRC-32 у файлі «${entryPath}».`,
      };
    }

    if (entryPath === 'manifest.json' || entryPath === 'snapshot.json') {
      extractedTextFiles.set(entryPath, decoder.decode(fileBytes));
    }
  }

  const manifestText = extractedTextFiles.get('manifest.json');
  if (!manifestText) {
    return {
      ok: false,
      error:
        'У ZIP-архіві відсутній файл manifest.json. Це не резервна копія Writing Studio PC.',
    };
  }

  const snapshotText = extractedTextFiles.get('snapshot.json');
  if (!snapshotText) {
    return {
      ok: false,
      error:
        'У ZIP-архіві відсутній файл snapshot.json із даними проєкту.',
    };
  }

  let rawManifest: unknown;
  try {
    rawManifest = JSON.parse(manifestText);
  } catch {
    return {
      ok: false,
      error: 'Файл manifest.json у ZIP-архіві пошкоджено (некоректний JSON).',
    };
  }

  if (
    !isRecord(rawManifest) ||
    rawManifest.format !== 'writing-studio-pc-zip' ||
    typeof rawManifest.snapshot_sha256 !== 'string' ||
    !rawManifest.snapshot_sha256.trim()
  ) {
    return {
      ok: false,
      error:
        'Некоректний формат manifest.json: архів не є резервною копією Writing Studio PC.',
    };
  }

  // Recompute SHA-256 of snapshot.json and compare against manifest.snapshot_sha256
  const actualSha256 = await sha256Hex(snapshotText);
  const expectedSha256 = rawManifest.snapshot_sha256.trim().toLowerCase();
  if (actualSha256.toLowerCase() !== expectedSha256) {
    return {
      ok: false,
      error: 'Архів пошкоджено: контрольна сума SHA-256 не збігається.',
    };
  }

  let rawSnapshot: unknown;
  try {
    rawSnapshot = JSON.parse(snapshotText);
  } catch {
    return {
      ok: false,
      error: 'Файл snapshot.json у ZIP-архіві не є коректним JSON.',
    };
  }

  const validation = validateProjectSnapshot(rawSnapshot);
  if (!validation.ok) {
    return {
      ok: false,
      error: validation.error,
    };
  }

  const snap = validation.snapshot;
  const rawCounts = isRecord(rawManifest.counts) ? rawManifest.counts : {};
  const manifest: ProjectZipManifest = {
    format: 'writing-studio-pc-zip',
    version: 1,
    protocol_version: '2.0',
    schema_version: 2,
    project_id:
      typeof rawManifest.project_id === 'string' && rawManifest.project_id.trim()
        ? rawManifest.project_id.trim()
        : snap.project.id,
    project_title:
      typeof rawManifest.project_title === 'string' &&
      rawManifest.project_title.trim()
        ? rawManifest.project_title.trim()
        : snap.project.title,
    exported_at:
      typeof rawManifest.exported_at === 'string' && rawManifest.exported_at.trim()
        ? rawManifest.exported_at.trim()
        : snap.exportedAt,
    counts: {
      chapters:
        typeof rawCounts.chapters === 'number'
          ? Math.max(0, Math.floor(rawCounts.chapters))
          : snap.chaptersMeta.length,
      entities:
        typeof rawCounts.entities === 'number'
          ? Math.max(0, Math.floor(rawCounts.entities))
          : (snap.worldEntities ?? []).length,
      relations:
        typeof rawCounts.relations === 'number'
          ? Math.max(0, Math.floor(rawCounts.relations))
          : (snap.worldRelations ?? []).length,
      changelog:
        typeof rawCounts.changelog === 'number'
          ? Math.max(0, Math.floor(rawCounts.changelog))
          : (snap.changelog ?? []).length,
      aiExports:
        typeof rawCounts.aiExports === 'number'
          ? Math.max(0, Math.floor(rawCounts.aiExports))
          : (snap.aiExports ?? []).length,
      aiImports:
        typeof rawCounts.aiImports === 'number'
          ? Math.max(0, Math.floor(rawCounts.aiImports))
          : (snap.aiImports ?? []).length,
    },
    snapshot_sha256: expectedSha256,
  };

  return {
    ok: true,
    manifest,
    snapshot: snap,
  };
}
