import { AlignmentType, Document, Packer, Paragraph, TextRun } from "docx";
import { getDb } from "@/lib/db";
import type { Json } from "@/lib/db/types";
import { letterFileName, splitParagraphs } from "@/lib/letters/text";

/** GET /<locale>/letters/<id>/export: a cover letter as DOCX. */
export async function GET(_request: Request, { params }: RouteContext<"/[locale]/letters/[id]/export">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const letter = (await getDb()).get<{ content: string; company_name: string | null; data: Json }>(
    `select l.content, l.company_name, r.data
     from cover_letters l left join resumes r on r.id = l.resume_id
     where l.id = ?`,
    id,
  );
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
  const name = (letter.data as { basics?: { name?: string | null } } | null)?.basics?.name ?? null;
  return new Response(new Uint8Array(await Packer.toBuffer(doc)), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${letterFileName(name, letter.company_name)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
