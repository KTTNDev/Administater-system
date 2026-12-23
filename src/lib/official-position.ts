export const ACTING_LINE_OPTIONS = ['ปฏิบัติราชการแทน', 'รักษาราชการแทน'] as const;
export const DEFAULT_ACTING_LINE = 'ปฏิบัติราชการแทน';

const ACTING_TARGET_TITLE_RE = /^(?:นายก|ปลัด|ผู้อำนวยการ|หัวหน้า|ผู้ว่าราชการ|นายอำเภอ|อธิบดี|เลขาธิการ|ประธาน)/;

/**
 * Formats Thai official acting/deputy positions consistently across the entire system:
 * "{ตำแหน่ง} ปฏิบัติราชการแทน\n{ตำแหน่งผู้ถูกแทน}"
 * "{ตำแหน่ง} รักษาราชการแทน\n{ตำแหน่งผู้ถูกแทน}"
 *
 * Also auto-defaults to "ปฏิบัติราชการแทน" when a 2-line position specifies both
 * an acting officer's title and a target office title without an explicit acting phrase.
 */
export function formatOfficialPosition(raw: string): string {
  if (!raw) return raw;
  const rawLines = raw
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  if (!raw.includes('ปฏิบัติราชการแทน') && !raw.includes('รักษาราชการแทน')) {
    if (rawLines.length === 2 && ACTING_TARGET_TITLE_RE.test(rawLines[1])) {
      return `${rawLines[0]} ${DEFAULT_ACTING_LINE}\n${rawLines[1]}`;
    }
    return raw;
  }

  // Pass 1: Merge a standalone acting line (or "ปฏิบัติราชการแทน..." line) onto the previous position line
  const merged: string[] = [];
  for (const line of rawLines) {
    const actingStart = line.match(/^(ปฏิบัติราชการแทน|รักษาราชการแทน)(?:\s*(.*))?$/);
    if (actingStart && merged.length > 0 && !/(?:ปฏิบัติราชการแทน|รักษาราชการแทน)/.test(merged[merged.length - 1])) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${actingStart[1]}`;
      const rest = (actingStart[2] || '').trim();
      if (rest) merged.push(rest);
    } else {
      merged.push(line);
    }
  }

  // Pass 2: If a line contains "{pos} ปฏิบัติราชการแทน {target}" on one line, break cleanly after the acting phrase
  const finalLines: string[] = [];
  for (const line of merged) {
    const m = line.match(/^(.*?(?:ปฏิบัติราชการแทน|รักษาราชการแทน))\s*(.+)$/);
    if (m && m[1].trim() && m[2].trim()) {
      finalLines.push(m[1].trim(), m[2].trim());
    } else {
      finalLines.push(line);
    }
  }

  return finalLines.join('\n');
}

export function formatPersonPosition(person: {
  position?: string;
  actingLine?: string;
  actingTarget?: string;
}): string {
  const pos = (person.position || '').trim();
  const target = (person.actingTarget || '').trim();
  let acting = (person.actingLine || '').trim();
  if (target && !acting && !/(?:ปฏิบัติราชการแทน|รักษาราชการแทน)/.test(pos)) {
    acting = DEFAULT_ACTING_LINE;
  }
  const firstLine = acting
    ? pos && acting.startsWith(pos)
      ? acting
      : [pos, acting].filter(Boolean).join(' ')
    : pos;
  return formatOfficialPosition([firstLine, target].filter(Boolean).join('\n'));
}
