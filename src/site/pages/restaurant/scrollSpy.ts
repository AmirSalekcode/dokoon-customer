export interface SectionTop {
  id: string;
  /** Distance of the section's top from the page top, px. */
  top: number;
}

/** The category whose section is under the sticky bar: the last one whose top is at or above `line`. */
export function activeCategory(sections: SectionTop[], line: number): string | null {
  if (!sections.length) return null;
  let active = sections[0].id;
  for (const s of sections) if (s.top <= line) active = s.id;
  return active;
}
