"use client"; // Error boundaries must be Client Components

import { ErrorCard } from "@/components/error-card";

/** Inside the crawler's layout, so its tabs stay. */
export default function CrawlerError(props: { error: unknown; retry: () => void }) {
  return <ErrorCard {...props} />;
}
