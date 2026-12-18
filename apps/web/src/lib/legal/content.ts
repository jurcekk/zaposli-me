import type { Locale } from "@/i18n/config";

/**
 * Privacy policy and terms of use. DRAFT: to be reviewed by a lawyer before launch. The operator's
 * details come from LEGAL_OPERATOR_NAME, LEGAL_OPERATOR_ADDRESS, LEGAL_CONTACT_EMAIL and LEGAL_COURT_CITY.
 */

export type LegalSection = { title: string; paragraphs?: string[]; list?: string[] };
export type LegalDocument = { title: string; updated: string; intro: string; sections: LegalSection[] };

export const LEGAL_UPDATED = "2026-12-18";

export function operator() {
  return {
    name: process.env.LEGAL_OPERATOR_NAME || "[NAZIV OPERATORA]",
    address: process.env.LEGAL_OPERATOR_ADDRESS || "[ADRESA]",
    email: process.env.LEGAL_CONTACT_EMAIL || "[EMAIL ZA KONTAKT]",
    court: process.env.LEGAL_COURT_CITY || "[GRAD]",
  };
}

export function privacyPolicy(locale: Locale): LegalDocument {
  const op = operator();
  if (locale === "en") {
    return {
      title: "Privacy policy",
      updated: "Last updated",
      intro: `rezime is operated by ${op.name}, ${op.address} (the controller). This policy explains what personal data we process, why, and what your rights are under the Serbian Personal Data Protection Law (ZZPL). Contact: ${op.email}.`,
      sections: [
        { title: "What we process", list: [
          "Account: name, email address and profile picture from the provider you sign in with (Google, GitHub or LinkedIn).",
          "CV: the file you upload and its content (work history, education, skills, contact details), and versions you create.",
          "What you create here: CV reviews, match scores, tailored CVs, cover letters, ATS checks, learning plans, applications in the tracker, conversations with the assistant.",
          "Settings: preferred cities and work modes, email digest frequency.",
          "Usage and billing: counts of AI actions (for plan limits), subscription status from Paddle. We never see card details.",
          "Technical data: server and error logs (IP address, browser, time), kept for security and troubleshooting.",
        ] },
        { title: "Why and on what basis", list: [
          "To provide the service you signed up for: storing and analysing your CV, matching jobs, generating documents (performance of a contract).",
          "Processing your CV with AI: your consent, given when you upload a CV. You can withdraw it by deleting the CV or your account.",
          "Emails with new jobs and reminders: your settings; you can turn them off at any time and each email has an unsubscribe link.",
          "Security, abuse prevention and error tracking: our legitimate interest.",
          "Billing records: legal obligations (Paddle is the reseller and merchant of record for payments).",
        ] },
        { title: "Who processes data for us", paragraphs: [
          "We use these processors, bound by data processing agreements: Supabase (database and file storage, EU region), OpenAI (AI analysis and text generation; data sent through the API is not used to train models), Vercel (hosting), Resend (email), Paddle (payments), Sentry (error tracking).",
          "Some of them process data outside Serbia (e.g. in the USA). Such transfers rely on the safeguards the ZZPL allows, such as standard contractual clauses.",
          "We don't sell personal data and don't use advertising or analytics cookies.",
        ] },
        { title: "How long we keep it", paragraphs: [
          "Your data stays until you delete it or your account. Deleting the account removes the account, all CV files and all related data right away; backups are overwritten within 30 days. Logs are kept for up to 30 days.",
        ] },
        { title: "Your rights", paragraphs: [
          "You can access, correct and delete your data, restrict or object to processing, withdraw consent, and take your data with you. In Settings you can download all your data (JSON) and delete your account yourself. For anything else write to " + op.email + ".",
          "You can lodge a complaint with the Commissioner for Information of Public Importance and Personal Data Protection (poverenik.rs).",
        ] },
        { title: "Cookies", paragraphs: ["We only use cookies needed to keep you signed in. No tracking cookies."] },
        { title: "Job postings", paragraphs: ["We collect public IT job postings and keep a summary and a link to the original. If a posting contains your personal data and you want it removed, write to " + op.email + "."] },
      ],
    };
  }
  return {
    title: "Politika privatnosti",
    updated: "Poslednja izmena",
    intro: `rezime vodi ${op.name}, ${op.address} (rukovalac). Ovde piše koje podatke o ličnosti obrađujemo, zašto, i koja su tvoja prava po Zakonu o zaštiti podataka o ličnosti (ZZPL). Kontakt: ${op.email}.`,
    sections: [
      { title: "Šta obrađujemo", list: [
        "Nalog: ime, email adresa i slika profila od servisa preko kog se prijavljuješ (Google, GitHub ili LinkedIn).",
        "CV: fajl koji otpremiš i njegov sadržaj (radno iskustvo, obrazovanje, veštine, kontakt podaci), kao i verzije koje napraviš.",
        "Ono što ovde napraviš: ocene CV-a, procene poklapanja, prilagođene CV-jeve, propratna pisma, ATS provere, planove učenja, prijave u praćenju, razgovore sa asistentom.",
        "Podešavanja: željeni gradovi i način rada, učestalost email pregleda.",
        "Korišćenje i naplata: broj AI akcija (zbog limita paketa), status pretplate od Paddle-a. Podatke o karticama nikad ne vidimo.",
        "Tehnički podaci: logovi servera i grešaka (IP adresa, pregledač, vreme), radi bezbednosti i otklanjanja grešaka.",
      ] },
      { title: "Zašto i na kom osnovu", list: [
        "Pružanje usluge: čuvanje i analiza CV-a, poklapanje sa oglasima, pravljenje dokumenata (izvršenje ugovora).",
        "Obrada CV-a pomoću AI-ja: tvoj pristanak, dat pri otpremanju CV-a. Povlačiš ga brisanjem CV-a ili naloga.",
        "Email sa novim oglasima i podsetnici: tvoja podešavanja; možeš ih isključiti bilo kad, a svaki email ima link za odjavu.",
        "Bezbednost, sprečavanje zloupotrebe i praćenje grešaka: naš legitimni interes.",
        "Evidencija naplate: zakonske obaveze (Paddle je preprodavac i prodavac u evidenciji za plaćanja).",
      ] },
      { title: "Ko obrađuje podatke za nas", paragraphs: [
        "Koristimo ove obrađivače, uz ugovore o obradi podataka: Supabase (baza i čuvanje fajlova, EU region), OpenAI (AI analiza i pisanje teksta; podaci poslati preko API-ja se ne koriste za treniranje modela), Vercel (hosting), Resend (email), Paddle (plaćanja), Sentry (praćenje grešaka).",
        "Neki od njih obrađuju podatke van Srbije (npr. u SAD). Takav prenos se zasniva na merama zaštite koje ZZPL dozvoljava, kao što su standardne ugovorne klauzule.",
        "Ne prodajemo podatke o ličnosti i ne koristimo kolačiće za reklame ni analitiku.",
      ] },
      { title: "Koliko dugo čuvamo podatke", paragraphs: [
        "Podaci ostaju dok ih ne obrišeš ti ili dok ne obrišeš nalog. Brisanjem naloga odmah se brišu nalog, svi CV fajlovi i svi povezani podaci; rezervne kopije se prepisuju u roku od 30 dana. Logovi se čuvaju do 30 dana.",
      ] },
      { title: "Tvoja prava", paragraphs: [
        "Imaš pravo na pristup, ispravku i brisanje podataka, ograničenje obrade, prigovor, povlačenje pristanka i prenosivost podataka. U Podešavanjima možeš da preuzmeš sve svoje podatke (JSON) i obrišeš nalog. Za sve ostalo piši na " + op.email + ".",
        "Pritužbu možeš podneti Povereniku za informacije od javnog značaja i zaštitu podataka o ličnosti (poverenik.rs).",
      ] },
      { title: "Kolačići", paragraphs: ["Koristimo samo kolačiće potrebne za prijavu na nalog. Nema kolačića za praćenje."] },
      { title: "Oglasi za posao", paragraphs: ["Prikupljamo javne IT oglase i čuvamo sažetak i link ka originalu. Ako oglas sadrži tvoje podatke o ličnosti i želiš da ih uklonimo, piši na " + op.email + "."] },
    ],
  };
}

export function termsOfUse(locale: Locale): LegalDocument {
  const op = operator();
  if (locale === "en") {
    return {
      title: "Terms of use",
      updated: "Last updated",
      intro: `These terms apply to rezime, operated by ${op.name}, ${op.address}. By signing in you accept them.`,
      sections: [
        { title: "The service", paragraphs: ["rezime gathers IT job postings in Serbia, and helps you review and tailor your CV, write cover letters and track applications with AI tools."] },
        { title: "Job postings", paragraphs: ["Postings come from public pages of job boards and companies. We show a summary and a link to the original; we don't guarantee they are accurate, complete or still open. Always check the original posting. We are not a party to any hiring."] },
        { title: "AI results", paragraphs: ["Reviews, scores, tailored CVs, letters and the assistant's answers are generated automatically and can be wrong. They are suggestions: you decide what to use and you are responsible for what you send to employers. The tools are built not to add skills or experience your CV doesn't show; don't add claims that aren't true."] },
        { title: "Your account and content", paragraphs: ["You sign in with an outside provider and keep your access secure. Your CV and documents remain yours; you give us permission to process them only to provide the service (see the privacy policy). Don't upload other people's data without their permission."] },
        { title: "Acceptable use", list: ["No automated scraping of the site or bulk downloading of postings.", "No attempts to get around plan limits or to access other people's data.", "No use of the service to send spam or to mislead employers."] },
        { title: "Plans and payment", paragraphs: ["The free plan has monthly limits. Paid plans are sold through Paddle, our reseller and merchant of record, which handles payment, invoices, taxes and refunds under its terms. A subscription renews until you cancel it; cancellation takes effect at the end of the paid period."] },
        { title: "Liability", paragraphs: ["The service is provided as it is. To the extent the law allows, we are not liable for indirect damage, lost opportunities or decisions made based on postings or AI results."] },
        { title: "Ending", paragraphs: ["You can delete your account at any time in Settings. We may suspend accounts that break these terms."] },
        { title: "Changes and law", paragraphs: ["We will announce material changes on the site before they apply. The law of the Republic of Serbia applies; disputes go to the competent court in " + op.court + ". Contact: " + op.email + "."] },
      ],
    };
  }
  return {
    title: "Uslovi korišćenja",
    updated: "Poslednja izmena",
    intro: `Ovi uslovi važe za rezime, koji vodi ${op.name}, ${op.address}. Prijavom ih prihvataš.`,
    sections: [
      { title: "Usluga", paragraphs: ["rezime skuplja IT oglase u Srbiji i AI alatima pomaže da oceniš i prilagodiš CV, napišeš propratno pismo i pratiš prijave."] },
      { title: "Oglasi", paragraphs: ["Oglasi potiču sa javnih stranica sajtova za zapošljavanje i firmi. Prikazujemo sažetak i link ka originalu; ne garantujemo da su tačni, potpuni ili još otvoreni. Uvek proveri originalni oglas. Nismo strana u zapošljavanju."] },
      { title: "Rezultati AI alata", paragraphs: ["Ocene, procene poklapanja, prilagođeni CV-jevi, pisma i odgovori asistenta nastaju automatski i mogu biti netačni. To su predlozi: ti odlučuješ šta koristiš i odgovaraš za ono što šalješ poslodavcima. Alati su napravljeni tako da ne dodaju veštine ni iskustvo koje CV ne pokazuje; ne dodaj ni ti tvrdnje koje nisu tačne."] },
      { title: "Nalog i sadržaj", paragraphs: ["Prijavljuješ se preko spoljnog servisa i čuvaš pristup njemu. CV i dokumenti ostaju tvoji; dozvoljavaš nam da ih obrađujemo samo radi pružanja usluge (vidi politiku privatnosti). Ne otpremaj tuđe podatke bez dozvole te osobe."] },
      { title: "Dozvoljeno korišćenje", list: ["Bez automatskog preuzimanja sadržaja sajta ili masovnog preuzimanja oglasa.", "Bez zaobilaženja limita paketa i pokušaja pristupa tuđim podacima.", "Bez korišćenja usluge za spam ili obmanjivanje poslodavaca."] },
      { title: "Paketi i plaćanje", paragraphs: ["Besplatni paket ima mesečne limite. Plaćene pakete prodaje Paddle, naš preprodavac i prodavac u evidenciji, koji vodi naplatu, račune, poreze i povraćaj novca po svojim uslovima. Pretplata se obnavlja dok je ne otkažeš; otkazivanje važi od kraja plaćenog perioda."] },
      { title: "Odgovornost", paragraphs: ["Usluga se pruža takva kakva jeste. U meri u kojoj zakon dozvoljava, ne odgovaramo za posrednu štetu, propuštene prilike ni odluke donete na osnovu oglasa ili AI rezultata."] },
      { title: "Prestanak", paragraphs: ["Nalog možeš obrisati bilo kad u Podešavanjima. Možemo suspendovati naloge koji krše ove uslove."] },
      { title: "Izmene i merodavno pravo", paragraphs: ["Bitne izmene najavljujemo na sajtu pre nego što počnu da važe. Primenjuje se pravo Republike Srbije; za sporove je nadležan sud u " + op.court + ". Kontakt: " + op.email + "."] },
    ],
  };
}
