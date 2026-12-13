const PROTECTED_ADMIN_EMAILS = new Set([
  'harunurrashid93427@gmail.com',
  'admin@tasktop.com',
]);

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return PROTECTED_ADMIN_EMAILS.has(String(email).trim().toLowerCase());
}

export function isAdminRecord(record?: { role?: string | null; email?: string | null } | null): boolean {
  if (!record) return false;
  if (String(record.role || '').toLowerCase() === 'admin') return true;
  return isAdminEmail(record.email);
}
