import { exportUserData } from "@/lib/account/service";
import { getCurrentUser } from "@/lib/auth";

/** GET /api/account/export: the signed-in person's data as a JSON download. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const data = await exportUserData(user.id, user.email);
  const date = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="rezime-podaci-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
