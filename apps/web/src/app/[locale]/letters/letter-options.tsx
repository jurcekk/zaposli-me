import type { Locale } from "@/i18n/config";
import { LENGTHS, TONES } from "@/lib/letters/text";

export type LetterOptionLabels = {
  tone: string;
  tones: Record<(typeof TONES)[number], string>;
  length: string;
  lengths: Record<(typeof LENGTHS)[number], string>;
  language: string;
  languages: Record<Locale, string>;
  languageAuto: string;
};

/** Tone, length and language of a new letter: fields for the form around them. */
export function LetterOptions({ language, labels }: {
  /** The posting's language; null when it isn't known yet, which offers to follow the posting */
  language: Locale | null;
  labels: LetterOptionLabels;
}) {
  const select = "field text-sm";
  return (
    <div className="grid grid-cols-2 gap-2 text-xs font-medium text-fg-subtle">
      <label className="col-span-2 space-y-1.5">
        <span className="block">{labels.tone}</span>
        <select name="tone" defaultValue="formal" className={select}>
          {TONES.map((tone) => (
            <option key={tone} value={tone}>
              {labels.tones[tone]}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1.5">
        <span className="block">{labels.length}</span>
        <select name="length" defaultValue="standard" className={select}>
          {LENGTHS.map((length) => (
            <option key={length} value={length}>
              {labels.lengths[length]}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1.5">
        <span className="block">{labels.language}</span>
        <select name="language" defaultValue={language ?? ""} className={select}>
          {!language && <option value="">{labels.languageAuto}</option>}
          {(["sr", "en"] as const).map((value) => (
            <option key={value} value={value}>
              {labels.languages[value]}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/** The chosen options, as the letter tasks take them. */
export function letterOptions(form: FormData) {
  return { tone: form.get("tone"), length: form.get("length"), language: form.get("language") || null };
}
