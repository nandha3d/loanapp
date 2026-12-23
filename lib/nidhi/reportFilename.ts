/**
 * Pure filename builder for NidhiCore downloads (CSV, PDF, XML, TXT).
 * Guarantees unique, descriptive, filesystem-safe ASCII names with report
 * type, branch/scope code, optional account/member reference, and business date.
 */

export function sanitizeFilenameToken(raw: string | null | undefined, fallback = ''): string {
  const cleaned = (raw ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

export function buildNidhiReportFilename(parts: {
  reportKey: string;
  asOf?: string | null;
  branchCode?: string | null;
  entityRef?: string | null;
  memberRef?: string | null;
  ext: 'csv' | 'pdf' | 'xml' | 'txt' | 'html';
}): string {
  const tokens = [
    'nidhi',
    sanitizeFilenameToken(parts.reportKey, 'report'),
    sanitizeFilenameToken(parts.memberRef),
    sanitizeFilenameToken(parts.entityRef),
    sanitizeFilenameToken(parts.branchCode),
    parts.asOf && /^\d{4}-\d{2}-\d{2}$/.test(parts.asOf) ? parts.asOf : sanitizeFilenameToken(parts.asOf),
  ].filter((t): t is string => Boolean(t));
  return `${tokens.join('-')}.${parts.ext}`;
}

export function csvReportFilenameToPdf(csvFilename: string, branchCode?: string | null): string {
  const base = csvFilename.replace(/\.csv$/i, '');
  const branchToken = sanitizeFilenameToken(branchCode);
  if (branchToken && !base.includes(`-${branchToken}-`) && !base.endsWith(`-${branchToken}`)) {
    const dateMatch = base.match(/^(.*)-(\d{4}-\d{2}-\d{2})$/);
    if (dateMatch) {
      return `${dateMatch[1]}-${branchToken}-${dateMatch[2]}.pdf`;
    }
    return `${base}-${branchToken}.pdf`;
  }
  return `${base}.pdf`;
}

export function parseCsvToReportTable(csv: string): { headers: string[]; rows: string[][]; watermarkNote?: string } {
  const lines: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < csv.length; i += 1) {
    const ch = csv[i]!;
    if (ch === '"') {
      if (inQuotes && csv[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && csv[i + 1] === '\n') i += 1;
      lines.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.length > 0) lines.push(current);

  const parseLine = (line: string): string[] => {
    const cells: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i]!;
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = !quoted;
        }
      } else if (ch === ',' && !quoted) {
        cells.push(cell.trim());
        cell = '';
      } else {
        cell += ch;
      }
    }
    cells.push(cell.trim());
    return cells;
  };

  let watermarkNote: string | undefined;
  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  const dataLines: string[] = [];
  for (const line of nonEmpty) {
    if (line.startsWith('#') || line.toUpperCase().startsWith('SANDBOX') || line.toUpperCase().startsWith('"SANDBOX')) {
      const cleaned = line.replace(/^#+\s*/, '').replace(/^"|"$/g, '').trim();
      watermarkNote = watermarkNote ? `${watermarkNote} | ${cleaned}` : cleaned;
      continue;
    }
    dataLines.push(line);
  }
  if (dataLines.length === 0) return { headers: [], rows: [], watermarkNote };
  const headers = parseLine(dataLines[0]!);
  const rows = dataLines.slice(1).map(parseLine);
  return { headers, rows, watermarkNote };
}
