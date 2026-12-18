import { LEGAL_UPDATED, type LegalDocument } from "@/lib/legal/content";

export function LegalPage({ document }: { document: LegalDocument }) {
  return (
    <article className="mx-auto max-w-3xl space-y-6 px-4 py-8 text-slate-800">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold text-slate-900">{document.title}</h1>
        <p className="text-sm text-slate-500">
          {document.updated}: {LEGAL_UPDATED}
        </p>
        <p>{document.intro}</p>
      </header>
      {document.sections.map((section) => (
        <section key={section.title} className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900">{section.title}</h2>
          {section.paragraphs?.map((paragraph) => (
            <p key={paragraph.slice(0, 40)} className="leading-relaxed">
              {paragraph}
            </p>
          ))}
          {section.list && (
            <ul className="list-disc space-y-1 pl-5 leading-relaxed">
              {section.list.map((item) => (
                <li key={item.slice(0, 40)}>{item}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </article>
  );
}
