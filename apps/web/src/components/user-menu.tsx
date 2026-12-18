import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import type { Locale } from "@/i18n/config";

export async function UserMenu({
  locale,
  loginLabel,
  logoutLabel,
  adminLabel,
  settingsLabel,
}: {
  locale: Locale;
  loginLabel: string;
  logoutLabel: string;
  adminLabel: string;
  settingsLabel: string;
}) {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Link
        href={`/${locale}/login`}
        className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500"
      >
        {loginLabel}
      </Link>
    );
  }
  return (
    <form action="/auth/signout" method="post" className="flex items-center gap-3 text-sm">
      {user.isAdmin && (
        <Link href={`/${locale}/admin`} className="font-medium text-slate-600 hover:text-slate-900">
          {adminLabel}
        </Link>
      )}
      <Link href={`/${locale}/settings`} title={settingsLabel} className="text-slate-600 hover:text-slate-900">
        <span className="sm:hidden">{settingsLabel}</span>
        <span className="hidden sm:inline">{user.name ?? user.email}</span>
      </Link>
      <input type="hidden" name="next" value={`/${locale}`} />
      <button type="submit" className="text-slate-500 hover:text-slate-900">
        {logoutLabel}
      </button>
    </form>
  );
}
