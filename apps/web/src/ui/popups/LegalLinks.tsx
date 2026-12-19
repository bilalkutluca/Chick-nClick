// Links to the privacy policy and the KVKK notice (GDD §6.5, PBI-33): in the account form, in the deletion window and
// in the footer of the prototype. They open in a new tab, so the form that is being filled in stays.
import { LEGAL_LINKS } from '../../content/legal-texts';

export function LegalLinks({ className = 'plegal' }: { className?: string }) {
  return (
    <p className={className} data-testid="legal-links">
      {LEGAL_LINKS.map((link, index) => (
        <span key={link.id}>
          {index > 0 && ' · '}
          <a className="t-link" href={link.href} target="_blank" rel="noreferrer">
            {link.label}
          </a>
        </span>
      ))}
    </p>
  );
}
