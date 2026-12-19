import { t, type Dictionary } from "@/i18n";
import type { CheckResult, CheckStatus } from "@/lib/resume/checks";

const STATUS_ICON: Record<CheckStatus, { icon: string; className: string }> = {
  pass: { icon: "✓", className: "text-emerald-600" },
  warn: { icon: "!", className: "text-amber-600" },
  fail: { icon: "✕", className: "text-red-600" },
};

export function CheckItem({ check, dict }: { check: CheckResult; dict: Dictionary }) {
  const messages = dict.cv.checks[check.key];
  const value = Array.isArray(check.value)
    ? check.value
        .map((item) => (dict.cv.sections as Record<string, string>)[item] ?? (dict.cv.personalData as Record<string, string>)[item] ?? item)
        .join(", ")
    : (check.value ?? "");
  const message = messages[check.status] || messages.pass;
  const icon = STATUS_ICON[check.status];
  return (
    <li className="flex gap-2">
      <span className={`w-4 shrink-0 text-center font-extrabold ${icon.className}`} aria-hidden>
        {icon.icon}
      </span>
      <span>
        <span className="font-semibold">{messages.label}:</span> {t(message, { value })}
      </span>
    </li>
  );
}
