/** Replace {placeholder} values in a translation (client-safe; Server Components can use t from @/i18n). */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? `{${key}}`));
}
