"use client"; // Error boundaries must be Client Components

import { ErrorCard } from "@/components/error-card";

/** Any page that fails: the menu stays, the page's place gets a short message. */
export default function PageError(props: { error: unknown; retry: () => void }) {
  return (
    <div className="px-4 py-16 sm:px-6">
      <ErrorCard {...props} />
    </div>
  );
}
