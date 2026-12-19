import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

/** Styles for the posting's Markdown (headings, lists, bold, links and tables as the employer wrote them). */
const COMPONENTS: Components = {
  h1: ({ children }) => <h2 className="mt-6 text-xl font-black text-slate-800 first:mt-0">{children}</h2>,
  h2: ({ children }) => <h2 className="mt-6 text-xl font-black text-slate-800 first:mt-0">{children}</h2>,
  h3: ({ children }) => <h3 className="mt-5 text-lg font-extrabold text-slate-800 first:mt-0">{children}</h3>,
  h4: ({ children }) => <h4 className="mt-4 font-extrabold text-slate-800 first:mt-0">{children}</h4>,
  h5: ({ children }) => <h5 className="mt-4 font-bold text-slate-800 first:mt-0">{children}</h5>,
  h6: ({ children }) => <h6 className="mt-4 font-bold text-slate-700 first:mt-0">{children}</h6>,
  p: ({ children }) => <p className="mt-3 leading-relaxed first:mt-0">{children}</p>,
  ul: ({ children }) => <ul className="mt-3 list-disc space-y-1.5 pl-6 first:mt-0 marker:text-brand-500">{children}</ul>,
  ol: ({ children }) => <ol className="mt-3 list-decimal space-y-1.5 pl-6 first:mt-0 marker:font-bold marker:text-brand-500">{children}</ol>,
  li: ({ children }) => <li className="pl-1 leading-relaxed">{children}</li>,
  strong: ({ children }) => <strong className="font-extrabold text-slate-800">{children}</strong>,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="link break-words">
      {children}
    </a>
  ),
  blockquote: ({ children }) => <blockquote className="mt-3 border-l-4 border-brand-200 pl-4 italic text-slate-600">{children}</blockquote>,
  hr: () => <hr className="my-5 border-t-2 border-dashed border-slate-200" />,
  table: ({ children }) => (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border-2 border-slate-100 bg-slate-50 px-3 py-1.5 text-left font-extrabold">{children}</th>,
  td: ({ children }) => <td className="border-2 border-slate-100 px-3 py-1.5 align-top">{children}</td>,
  code: ({ children }) => <code className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[0.9em]">{children}</code>,
};

/** The posting's full text as it was published: Markdown when the crawler kept the formatting, else plain text. */
export function JobPosting({ content, isMarkdown }: { content: string; isMarkdown: boolean }) {
  return (
    <div className="posting text-[0.97rem] text-slate-700">
      {isMarkdown ? (
        <Markdown remarkPlugins={[remarkGfm]} components={COMPONENTS} disallowedElements={["img"]} unwrapDisallowed>
          {content}
        </Markdown>
      ) : (
        <PlainPosting content={content} />
      )}
    </div>
  );
}

const BULLET = /^\s*(?:[-–•*·▪●]|\d{1,2}[.)])\s+/;

type Block = { kind: "heading" | "paragraph"; text: string } | { kind: "list"; items: string[] };

/** Plain text keeps its structure: "- item" lines become lists, short lines ending in ":" headings. */
export function plainBlocks(content: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of content.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (BULLET.test(line)) {
      const item = line.replace(BULLET, "");
      const last = blocks.at(-1);
      if (last?.kind === "list") last.items.push(item);
      else blocks.push({ kind: "list", items: [item] });
    } else if (line.length <= 80 && line.endsWith(":")) {
      blocks.push({ kind: "heading", text: line });
    } else {
      blocks.push({ kind: "paragraph", text: line });
    }
  }
  return blocks;
}

function PlainPosting({ content }: { content: string }) {
  return (
    <>
      {plainBlocks(content).map((block, i) =>
        block.kind === "list" ? (
          <ul key={i} className="mt-3 list-disc space-y-1.5 pl-6 first:mt-0 marker:text-brand-500">
            {block.items.map((item, j) => (
              <li key={j} className="pl-1 leading-relaxed">
                {item}
              </li>
            ))}
          </ul>
        ) : block.kind === "heading" ? (
          <h3 key={i} className="mt-5 text-lg font-extrabold text-slate-800 first:mt-0">
            {block.text}
          </h3>
        ) : (
          <p key={i} className="mt-3 leading-relaxed first:mt-0">
            {block.text}
          </p>
        ),
      )}
    </>
  );
}
