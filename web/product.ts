import type { Locale } from './locale.js';

type ProductCopy = {
  eyebrow: string;
  headline: string;
  description: string;
  previewLabel: string;
  previewTitle: string;
  exampleTeam: string;
  exampleAccount: string;
  previewItems: readonly (readonly [title: string, description: string])[];
  features: readonly (readonly [title: string, description: string])[];
  privacy: readonly (readonly [title: string, text: string])[];
};

const name = 'StackSharp';
const domain = import.meta.env.VITE_SITE_DOMAIN || 'localhost:5173';
const contact = { email: 'contact@example.com', controller: 'StackSharp operator' };

// Starter text, not a complete legal notice. Adapt both versions to the operator and actual integrations.
const copy: Record<Locale, ProductCopy> = {
  en: {
    eyebrow: 'Your team’s workspace', headline: 'One workspace. Clear permissions.',
    description: 'Bring your team together. Create accounts, invite teammates, and decide who can access each workspace.',
    previewLabel: 'Product preview', previewTitle: 'Workspace preview', exampleTeam: 'Project team', exampleAccount: 'Example account',
    previewItems: [
      ['Account settings', 'Manage your team’s workspace'], ['Members and roles', 'Control access to the account'], ['Invitations', 'Invite new teammates'],
    ],
    features: [
      ['Separate accounts', 'Switch workspaces without changing identities.'],
      ['Team roles', 'Each account has its own members and permissions.'],
      ['Google sign-in', 'Get started without creating another password.'],
    ],
    privacy: [
      ['Data controller', `${contact.controller} is responsible for data in ${name} (${domain}). Contact: ${contact.email}.`],
      ['Accounts and sign-in', 'We use Firebase Authentication and Google for sign-in. We process your user ID, display name, Google email address, memberships, and invitations to provide access to your workspaces.'],
      ['Preferences and integrations', 'We store session and consent preferences in your browser. Optional integrations only run with the relevant consent. You can change your choices at any time in the footer.'],
      ['Questions and rights', `To contact the data controller about your data, email ${contact.email}.`],
    ],
  },
  pl: {
    eyebrow: 'Twoje centrum współpracy', headline: 'Wspólna przestrzeń. Jasne zasady.',
    description: 'Zbierz zespół w jednym miejscu. Twórz przestrzenie, zapraszaj współpracowników i decyduj, kto ma do nich dostęp.',
    previewLabel: 'Podgląd produktu', previewTitle: 'Podgląd przestrzeni roboczej', exampleTeam: 'Zespół projektowy', exampleAccount: 'Przykładowa przestrzeń',
    previewItems: [
      ['Ustawienia przestrzeni', 'Zarządzaj przestrzenią zespołu'], ['Członkowie i role', 'Kontroluj dostęp do przestrzeni'], ['Zaproszenia', 'Dodaj kolejnych współpracowników'],
    ],
    features: [
      ['Osobne przestrzenie', 'Zmieniaj przestrzeń bez zmiany tożsamości.'],
      ['Role w zespole', 'Każda przestrzeń ma własny skład i uprawnienia.'],
      ['Logowanie Google', 'Rozpocznij pracę bez tworzenia dodatkowego hasła.'],
    ],
    privacy: [
      ['Administrator danych', `${contact.controller} odpowiada za dane w serwisie ${name} (${domain}). Kontakt: ${contact.email}.`],
      ['Konto i logowanie', 'Do logowania używamy Firebase Authentication i Google. Przetwarzamy identyfikator użytkownika, nazwę profilu, adres e-mail z Google oraz informacje o członkostwach i zaproszeniach, aby umożliwić dostęp do przestrzeni roboczych.'],
      ['Preferencje i integracje', 'Zapisujemy w przeglądarce ustawienia sesji i zgód. Opcjonalne integracje mogą działać dopiero po wyrażeniu odpowiedniej zgody. Możesz zmienić wybór w ustawieniach w stopce.'],
      ['Pytania i prawa', `Aby skontaktować się z administratorem w sprawie swoich danych, napisz na ${contact.email}.`],
    ],
  },
};

export const product = { name, logo: '/stacksharp.svg', domain, contact, copy, consentVersion: 1 };
