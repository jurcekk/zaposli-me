import { getDictionary } from "@/i18n";
import { isTemplate, exportFileName } from "@/lib/resume/document";
import { renderResumeDocx } from "@/lib/resume/docx";
import { renderResumePdf } from "@/lib/resume/pdf";
import { ResumeData } from "@/lib/resume/schema";
import { createClient } from "@/lib/supabase/server";
import { readVersion, tailoredData } from "@/lib/tailor/service";

const TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;

/**
 * GET /<locale>/cv/<id>/export?format=pdf|docx[&template=classic][&version=<tailored version id>]:
 * the signed-in user's own CV, or a version of it tailored to a job.
 */
export async function GET(request: Request, { params }: RouteContext<"/[locale]/cv/[id]/export">) {
  const { id } = await params;
  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "docx" ? "docx" : "pdf";
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });

  const supabase = await createClient();
  const versionId = url.searchParams.get("version");
  let resume: { data: ResumeData; template: string; language: string | null } | null = null;
  if (versionId) {
    const version = await readVersion(supabase, versionId); // RLS: only the owner's version loads
    if (version?.resumeId === id) resume = { data: tailoredData(version), template: version.template, language: version.language };
  } else {
    const { data: row } = await supabase.from("resumes").select("data, template, language").eq("id", id).maybeSingle();
    if (row) resume = { data: ResumeData.parse(row.data), template: row.template, language: row.language };
  }
  if (!resume) return new Response("Not found", { status: 404 }); // RLS: only the owner's CV loads

  const data = resume.data;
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
