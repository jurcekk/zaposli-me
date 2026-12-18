import { getDictionary } from "@/i18n";
import { isTemplate, exportFileName } from "@/lib/resume/document";
import { renderResumeDocx } from "@/lib/resume/docx";
import { renderResumePdf } from "@/lib/resume/pdf";
import { ResumeData } from "@/lib/resume/schema";
import { createClient } from "@/lib/supabase/server";

const TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;

/** GET /<locale>/cv/<id>/export?format=pdf|docx[&template=classic] — the signed-in user's own CV. */
export async function GET(request: Request, { params }: RouteContext<"/[locale]/cv/[id]/export">) {
  const { id } = await params;
  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "docx" ? "docx" : "pdf";
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });

  const supabase = await createClient();
  const { data: resume } = await supabase.from("resumes").select("data, template, language").eq("id", id).maybeSingle();
  if (!resume) return new Response("Not found", { status: 404 }); // RLS: only the owner's CV loads

  const data = ResumeData.parse(resume.data);
  const requested = url.searchParams.get("template");
  const template = isTemplate(requested) ? requested : isTemplate(resume.template) ? resume.template : "classic";
  // Headings follow the CV's language, not the interface language
  const labels = (await getDictionary(resume.language === "en" ? "en" : "sr")).cvDocument;

  const body = format === "pdf" ? await renderResumePdf(data, template, labels) : await renderResumeDocx(data, template, labels);
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": TYPES[format],
      "Content-Disposition": `attachment; filename="${exportFileName(data, format)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
