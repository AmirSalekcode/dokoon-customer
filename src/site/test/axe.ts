import axe from 'axe-core';

/**
 * Accessibility violations of a rendered fragment. Off in jsdom: colour contrast (no layout; the tokens
 * have their own contrast test) and the "content inside landmarks" page rule.
 */
export async function axeViolations(node: Element): Promise<string[]> {
  const result = await axe.run(node, {
    rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
  });
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`);
}
