"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { Locale } from "@/i18n/config";
import { deleteThread } from "./actions";

export function DeleteThread({ threadId, locale, label, confirmText }: { threadId: string; locale: Locale; label: string; confirmText: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!confirm(confirmText)) return;
        startTransition(async () => {
          if ((await deleteThread({ threadId })).ok) router.push(`/${locale}/assistant`);
        });
      }}
      className="text-xs text-red-700 hover:underline disabled:opacity-60"
    >
      {label}
    </button>
  );
}
