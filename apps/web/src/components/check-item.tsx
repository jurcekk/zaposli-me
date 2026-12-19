import { CircleAlert, CircleCheck, CircleX, type LucideIcon } from "lucide-react";
import { t, type Dictionary } from "@/i18n";
import type { CheckResult, CheckStatus } from "@/lib/resume/checks";

const STATUS_ICON: Record<CheckStatus, { icon: LucideIcon; className: string }> = {
  pass: { icon: CircleCheck, className: "text-emerald-400" },
  warn: { icon: CircleAlert, className: "text-amber-400" },
  fail: { icon: CircleX, className: "text-rose-400" },
};

export function CheckItem({ check, dict }: { check: CheckResult; dict: Dictionary }) {
  const messages = dict.cv.checks[check.key];
  const value = Array.isArray(check.value)
    ? check.value
        .map((item) => (dict.cv.sections as Record<string, string>)[item] ?? (dict.cv.personalData as Record<string, string>)[item] ?? item)
        .join(", ")
    : (check.value ?? "");
  const message = messages[check.status] || messages.pass;
  const { icon: Icon, className } = STATUS_ICON[check.status];
  return (
    <li className="flex gap-2">
      <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${className}`} />
      <span>
        <span className="font-medium text-fg">{messages.label}:</span> {t(message, { value })}
      </span>
    </li>
  );
}
