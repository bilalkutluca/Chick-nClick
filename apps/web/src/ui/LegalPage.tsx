// The privacy policy and the KVKK notice as pages of the game (?page=privacy, ?page=kvkk; GDD §6.5, PBI-33): plain
// text, readable on a phone, reachable from the menu and from the account form. The words are in content/legal-texts.ts.
import {
  DRAFT_NOTICE_EN,
  DRAFT_NOTICE_TR,
  LEGAL_DOCUMENTS,
  LEGAL_LINKS,
  LEGAL_REVIEW,
  type LegalDocument,
} from '../content/legal-texts';
import './legal-page.css';

/** The document a `?page=` names, or null when it names none of them */
export function legalDocumentOf(page: string | null): LegalDocument | null {
  return page === 'privacy' || page === 'kvkk' ? LEGAL_DOCUMENTS[page] : null;
}

export function LegalPage({ document }: { document: LegalDocument }) {
  const turkish = document.lang === 'tr';
  return (
    <main className="legal" lang={document.lang}>
      <nav className="legal__nav" aria-label={turkish ? 'Sayfalar' : 'Pages'}>
        <a href="/">{turkish ? 'Oyuna dön' : 'Back to the game'}</a>
        {LEGAL_LINKS.filter((link) => link.id !== document.id).map((link) => (
          <a key={link.id} href={link.href}>
            {link.label}
          </a>
        ))}
      </nav>
      <h1>{document.title}</h1>
      <p className="legal__meta">
        {turkish ? 'Son güncelleme' : 'Last updated'}: {document.updated}
      </p>
      <p className="legal__review" data-testid="legal-review">
        {LEGAL_REVIEW
          ? `${turkish ? 'İnceleyen' : 'Reviewed by'}: ${LEGAL_REVIEW.by}, ${LEGAL_REVIEW.on}`
          : turkish
            ? DRAFT_NOTICE_TR
            : DRAFT_NOTICE_EN}
      </p>
      {document.sections.map((section) => (
        <section key={section.heading}>
          <h2>{section.heading}</h2>
          {section.paragraphs?.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          {section.items && (
            <ul>
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </main>
  );
}
