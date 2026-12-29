"use client"; // Error boundaries must be Client Components

/**
 * The last resort, when the layout itself fails. It replaces the whole document, without the app's styles
 * and dictionaries, so it brings its own.
 */
const TEXTS = {
  sr: { title: "Aplikacija nije mogla da se prikaže", text: "Tvoji podaci su sačuvani. Pokušaj ponovo ili restartuj aplikaciju.", retry: "Pokušaj ponovo" },
  en: { title: "The app couldn't be shown", text: "Your data is safe. Try again or restart the app.", retry: "Try again" },
};

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  const locale = typeof window !== "undefined" && window.location.pathname.startsWith("/en") ? "en" : "sr";
  const text = TEXTS[locale];
  return (
    <html lang={locale}>
      <body
        style={{
          margin: 0, minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center",
          background: "#0b0d12", color: "#e6e8ee", fontFamily: "ui-sans-serif, system-ui, sans-serif", textAlign: "center",
        }}
      >
        <main style={{ maxWidth: "26rem", padding: "1.5rem" }}>
          <title>zaposli-me</title>
          <h1 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 600 }}>{text.title}</h1>
          <p style={{ margin: "0.75rem 0 1.5rem", fontSize: "0.9375rem", lineHeight: 1.5, color: "#a0a7b5" }}>{text.text}</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              border: 0, borderRadius: "0.5rem", padding: "0.625rem 1rem", background: "#0a6dc0", color: "white",
              font: "inherit", fontSize: "0.875rem", fontWeight: 500, cursor: "pointer",
            }}
          >
            {text.retry}
          </button>
        </main>
      </body>
    </html>
  );
}
