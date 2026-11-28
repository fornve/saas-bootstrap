export const product = {
  name: 'StackSharp',
  logo: '/stacksharp.svg',
  domain: import.meta.env.VITE_SITE_DOMAIN || 'localhost:5173',
  contact: { email: 'kontakt@example.com', controller: 'Operator StackSharp (do uzupełnienia przed publikacją)' },
  headline: 'Wspólna przestrzeń. Jasne zasady.',
  description: 'Zbierz zespół w jednym miejscu. Twórz accounty, zapraszaj współpracowników i decyduj, kto ma dostęp do każdej przestrzeni.',
  consentVersion: 1,
} as const;

// Tekst startowy, nie gotowy dokument prawny. Dostosuj go do operatora i faktycznych integracji.
export const privacy = [
  { title: 'Administrator', text: `${product.contact.controller} odpowiada za dane w serwisie ${product.name} (${product.domain}). Kontakt: ${product.contact.email}.` },
  { title: 'Konto i logowanie', text: 'Do obsługi logowania używamy Firebase Authentication i Google. Przetwarzamy identyfikator użytkownika, nazwę profilu, adres e-mail z Google oraz informacje o członkostwach i zaproszeniach, aby umożliwić dostęp do przestrzeni roboczych.' },
  { title: 'Preferencje i integracje', text: 'Zapisujemy w przeglądarce ustawienia sesji i zgód. Opcjonalne integracje mogą działać dopiero po wyrażeniu odpowiedniej zgody. Możesz w każdej chwili zmienić wybór, korzystając z ustawień w stopce.' },
  { title: 'Pytania i prawa', text: `Aby skontaktować się z administratorem w sprawie swoich danych, napisz na ${product.contact.email}.` },
];
