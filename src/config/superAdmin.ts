export const BOOTSTRAP_SUPERADMIN_EMAIL = 'mukleindigitallabs@gmail.com';

export function normalizeEmail(email?: string | null): string {
  return (email || '').trim().toLowerCase();
}

export function isBootstrapSuperAdminAddress(email?: string | null): boolean {
  return normalizeEmail(email) === BOOTSTRAP_SUPERADMIN_EMAIL;
}

export function isBootstrapSuperAdminEmail(
  email?: string | null,
  emailVerified?: boolean,
): boolean {
  return emailVerified === true && isBootstrapSuperAdminAddress(email);
}
