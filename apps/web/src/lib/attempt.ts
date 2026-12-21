/**
 * Calls a server action from a client component; null when it didn't answer (the app was stopped, or the
 * action crashed). Left uncaught, such an error would replace the whole page, with everything typed in it.
 * Not for actions that redirect: they work by throwing.
 */
export async function attempt<T>(action: () => Promise<T>): Promise<T | null> {
  try {
    return await action();
  } catch (error) {
    console.error(error);
    return null;
  }
}
