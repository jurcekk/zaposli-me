import { streamTask } from "@/lib/ai/reporter";
import { AI_TASKS, isAiTask, taskErrorCode } from "@/lib/ai/tasks";
import { getCurrentUser } from "@/lib/auth";

/** Runs one AI task and streams its progress as NDJSON (see lib/ai/events.ts). */
export async function POST(request: Request, context: RouteContext<"/api/ai/[task]">) {
  const { task } = await context.params;
  if (!isAiTask(task)) return Response.json({ error: "failed" }, { status: 404 });
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "auth" }, { status: 401 });

  const definition = AI_TASKS[task];
  const run = definition.prepare(await request.json().catch(() => null), user);
  if (!run) return Response.json({ error: "failed" }, { status: 400 });
  return streamTask(definition.plan, run, (error) => taskErrorCode(task, error));
}
