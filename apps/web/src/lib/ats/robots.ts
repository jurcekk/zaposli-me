/** Minimal robots.txt matching (groups by user agent, Allow/Disallow with * and $, longest rule wins). */

type Rule = { allow: boolean; pattern: string };

function groups(robots: string): { agents: string[]; rules: Rule[] }[] {
  const result: { agents: string[]; rules: Rule[] }[] = [];
  let current: { agents: string[]; rules: Rule[] } | null = null;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const match = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!match) continue;
    const field = match[1].toLowerCase();
    const value = match[2].trim();
    if (field === "user-agent") {
      if (!current || current.rules.length) {
        current = { agents: [], rules: [] };
        result.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if ((field === "allow" || field === "disallow") && current) {
      // An empty Disallow allows everything
      if (value) current.rules.push({ allow: field === "allow", pattern: value });
    }
  }
  return result;
}

function matches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern).replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`).test(path);
}

export function robotsAllows(robots: string, path: string, agent: string): boolean {
  const all = groups(robots);
  const name = agent.toLowerCase();
  const specific = all.filter((group) => group.agents.some((a) => a !== "*" && name.includes(a)));
  const chosen = specific.length ? specific : all.filter((group) => group.agents.includes("*"));
  const rules = chosen.flatMap((group) => group.rules).filter((rule) => matches(rule.pattern, path));
  if (!rules.length) return true;
  // Longest pattern wins; on a tie, Allow wins
  rules.sort((a, b) => b.pattern.length - a.pattern.length || Number(b.allow) - Number(a.allow));
  return rules[0].allow;
}
