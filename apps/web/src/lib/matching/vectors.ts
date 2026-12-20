/**
 * Vector search for job matching, done in the app: a person's database holds a few thousand jobs at
 * most, and comparing one vector with each of them takes milliseconds.
 */

/** Cosine similarity of two vectors (0 when their lengths differ, e.g. after changing the embedding model). */
export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length || !a.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return normA && normB ? dot / Math.sqrt(normA * normB) : 0;
}

/** The `limit` items most similar to `query`, best first. */
export function mostSimilar<T extends { embedding: Float32Array }>(
  query: Float32Array,
  items: T[],
  limit: number,
): (Omit<T, "embedding"> & { similarity: number })[] {
  return items
    .filter((item) => item.embedding.length === query.length)
    .map(({ embedding, ...rest }) => ({ ...rest, similarity: cosineSimilarity(query, embedding) }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit);
}
