export const apiErrors = {
  signInRequired: { en: 'Sign in to continue.', pl: 'Zaloguj się, aby kontynuować.' },
  invalidToken: { en: 'Could not verify the Firebase session.', pl: 'Nie można zweryfikować sesji Firebase.' },
  sessionRequired: { en: 'Start a session first.', pl: 'Najpierw zainicjuj sesję.' },
  forbidden: { en: 'You don’t have permission for this action.', pl: 'Nie masz uprawnień do tej operacji.' },
  memberNotFound: { en: 'Member not found.', pl: 'Nie znaleziono członka.' },
  lastOwner: { en: 'The account must have at least one owner.', pl: 'Przestrzeń musi mieć co najmniej jednego właściciela.' },
  duplicateInvitation: { en: 'This email address already has a pending invitation.', pl: 'Ten adres ma już oczekujące zaproszenie.' },
  invitationNotFound: { en: 'Pending invitation not found.', pl: 'Nie znaleziono oczekującego zaproszenia.' },
  invitationUnavailable: { en: 'This invitation is no longer available.', pl: 'Zaproszenie nie jest już dostępne.' },
  notFound: { en: 'Resource not found.', pl: 'Nie znaleziono zasobu.' },
  invalidRequest: { en: 'Invalid request data.', pl: 'Niepoprawne dane żądania.' },
  requestTooLarge: { en: 'The request is too large.', pl: 'Żądanie jest za duże.' },
  serverError: { en: 'Server error. Please try again.', pl: 'Błąd serwera. Spróbuj ponownie.' },
};
export type ApiErrorCode = keyof typeof apiErrors;

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && Object.hasOwn(apiErrors, value);
}
