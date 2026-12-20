import { MAX_FILE_BYTES, ResumeFileError } from "@/lib/resume/extract";
import { saveUpload } from "@/lib/resume/uploads";

/** POST /api/uploads with a PDF or DOCX file as the body: stores it and returns { name }. */
export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_FILE_BYTES) {
    return Response.json({ error: "too_large" }, { status: 413 });
  }
  try {
    const name = await saveUpload(new Uint8Array(await request.arrayBuffer()));
    return Response.json({ name });
  } catch (error) {
    if (error instanceof ResumeFileError) return Response.json({ error: error.code }, { status: 400 });
    console.error("Saving the upload failed", error);
    return Response.json({ error: "upload" }, { status: 500 });
  }
}
