export interface LegalSection {
  title: string;
  text: string;
}

/**
 * Splits a content body into sections: a line starting with «## » opens a section; text before the
 * first heading becomes an untitled lead.
 */
export function parseSections(body: string): { lead: string; sections: LegalSection[] } {
  const lead: string[] = [];
  const sections: LegalSection[] = [];
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('## ')) sections.push({ title: line.slice(3).trim(), text: '' });
    else if (sections.length) {
      const last = sections[sections.length - 1];
      last.text = last.text ? `${last.text}\n${line}` : line;
    } else lead.push(line);
  }
  return { lead: lead.join('\n'), sections };
}
