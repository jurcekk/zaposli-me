import { AlignmentType, Document, Packer, Paragraph, TextRun } from "docx";
import { letterFileName, splitParagraphs } from "@/lib/letters/text";
import { createClient } from "@/lib/supabase/server";

/** GET /<locale>/letters/<id>/export: the signed-in user's cover letter as DOCX. */
export async function GET(_request: Request, { params }: RouteContext<"/[locale]/letters/[id]/export">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const { data: letter } = await supabase
    .from("cover_letters")
    .select("content, company_name, resumes(data)")
    .eq("id", id)
    .maybeSingle(); // RLS: only the owner's letter
  if (!letter) return new Response("Not found", { status: 404 });

  const doc = new Document({
    styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
    sections: [
      {
        properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1418, bottom: 1418, left: 1418, right: 1418 } } },
        children: splitParagraphs(letter.content).map(
          (paragraph) =>
            new Paragraph({
              alignment: AlignmentType.LEFT,
              spacing: { after: 240, line: 300 },
              // Line breaks inside a paragraph (the sign-off and the name) stay
              children: paragraph.split("\n").map((line, i) => new TextRun({ text: line, break: i > 0 ? 1 : 0 })),
            }),
        ),
      },
    ],
  });
  const name = (letter.resumes?.data as { basics?: { name?: string | null } } | null)?.basics?.name ?? null;
  return new Response(new Uint8Array(await Packer.toBuffer(doc)), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${letterFileName(name, letter.company_name)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
