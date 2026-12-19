import { render, screen, within } from '@testing-library/react';
import { GUEST_RETENTION_DAYS } from '@chicken-farm/shared';
import { describe, expect, it } from 'vitest';
import { CONTACT_URL } from '../content/popup-texts';
import {
  DRAFT_NOTICE_EN,
  DRAFT_NOTICE_TR,
  KVKK_NOTICE,
  LEGAL_DOCUMENTS,
  LEGAL_LINKS,
  LEGAL_REVIEW,
  PRIVACY_POLICY,
  STORED_ITEMS,
  type LegalDocument,
} from '../content/legal-texts';
import { LegalPage, legalDocumentOf } from './LegalPage';

// The privacy policy and the KVKK notice (PBI-33, GDD §6.5)

const textOf = (document: LegalDocument) =>
  document.sections
    .flatMap((section) => [
      section.heading,
      ...(section.paragraphs ?? []),
      ...(section.items ?? []),
    ])
    .join('\n')
    // Turkish has its own İ and ı: lower case with the language of the text
    .toLocaleLowerCase(document.lang);

describe('the two documents', () => {
  it('say everything that is stored, by name, in both languages (acceptance criterion 3)', () => {
    for (const [what, [english, turkish]] of Object.entries(STORED_ITEMS)) {
      expect(textOf(PRIVACY_POLICY), `privacy policy: ${what}`).toContain(
        english.toLocaleLowerCase('en'),
      );
      expect(textOf(KVKK_NOTICE), `KVKK notice: ${what}`).toContain(
        turkish.toLocaleLowerCase('tr'),
      );
    }
  });

  it('say what is not stored: no real name, no date of birth, nothing else from Google', () => {
    expect(textOf(PRIVACY_POLICY)).toContain('real name');
    expect(textOf(PRIVACY_POLICY)).toContain('date of birth');
    expect(textOf(PRIVACY_POLICY)).toContain('nothing else from google');
    expect(textOf(KVKK_NOTICE)).toContain('doğum tarihi');
  });

  it('give the retention of guests from the same number the server uses', () => {
    expect(textOf(PRIVACY_POLICY)).toContain(`${GUEST_RETENTION_DAYS} days`);
    expect(textOf(KVKK_NOTICE)).toContain(`${GUEST_RETENTION_DAYS} gün`);
  });

  it('explain how to delete the account and what stays, and how to write to the team', () => {
    expect(textOf(PRIVACY_POLICY)).toContain('delete account');
    expect(textOf(PRIVACY_POLICY)).toContain('nothing in them points to you');
    expect(textOf(KVKK_NOTICE)).toContain('hesabı sil');
    for (const document of Object.values(LEGAL_DOCUMENTS)) {
      expect(JSON.stringify(document.sections)).toContain(CONTACT_URL);
    }
  });

  it('name the processors and where they are, and the rights of KVKK article 11', () => {
    for (const name of ['render', 'neon', 'cloudflare', 'resend', 'google', 'frankfurt']) {
      expect(textOf(PRIVACY_POLICY)).toContain(name);
      expect(textOf(KVKK_NOTICE)).toContain(name);
    }
    const rights = KVKK_NOTICE.sections.find((section) => section.heading.includes('m. 11'));
    expect(rights?.items).toHaveLength(8);
  });

  it('have no empty section and no section twice', () => {
    for (const document of Object.values(LEGAL_DOCUMENTS)) {
      const headings = document.sections.map((section) => section.heading);
      expect(new Set(headings).size).toBe(headings.length);
      for (const section of document.sections) {
        expect((section.paragraphs?.length ?? 0) + (section.items?.length ?? 0)).toBeGreaterThan(0);
      }
    }
  });
});

describe('the pages', () => {
  it('finds a document by ?page= and nothing else', () => {
    expect(legalDocumentOf('privacy')).toBe(PRIVACY_POLICY);
    expect(legalDocumentOf('kvkk')).toBe(KVKK_NOTICE);
    expect(legalDocumentOf('prototype')).toBeNull();
    expect(legalDocumentOf(null)).toBeNull();
  });

  it('shows the privacy policy in English with its sections and a way back', () => {
    render(<LegalPage document={PRIVACY_POLICY} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'What we store' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveAttribute('lang', 'en');
    const nav = screen.getByRole('navigation', { name: 'Pages' });
    expect(within(nav).getByRole('link', { name: 'Back to the game' })).toHaveAttribute(
      'href',
      '/',
    );
    // The other document is one click away; this one is not linked to itself
    expect(within(nav).getByRole('link', { name: /KVKK notice/ })).toHaveAttribute(
      'href',
      '?page=kvkk',
    );
    expect(within(nav).queryByRole('link', { name: 'Privacy policy' })).toBeNull();
  });

  it('shows the KVKK notice in Turkish, marked as Turkish for screen readers', () => {
    render(<LegalPage document={KVKK_NOTICE} />);
    expect(screen.getByRole('main')).toHaveAttribute('lang', 'tr');
    expect(
      screen.getByRole('heading', { level: 1, name: 'KVKK Aydınlatma Metni' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Veri sorumlusu' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Oyuna dön' })).toHaveAttribute('href', '/');
  });

  it('says it is a draft until someone has reviewed it (acceptance criterion 1)', () => {
    expect(LEGAL_REVIEW).toBeNull();
    const { unmount } = render(<LegalPage document={PRIVACY_POLICY} />);
    expect(screen.getByTestId('legal-review')).toHaveTextContent(DRAFT_NOTICE_EN);
    unmount();
    render(<LegalPage document={KVKK_NOTICE} />);
    expect(screen.getByTestId('legal-review')).toHaveTextContent(DRAFT_NOTICE_TR);
  });

  it('has links that point at the pages the app serves', () => {
    expect(LEGAL_LINKS.map((link) => link.href)).toEqual(['?page=privacy', '?page=kvkk']);
  });
});
