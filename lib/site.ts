import 'server-only';
import { TIME_ZONE } from './options.ts';

export function contactDetails() {
  const { CONTACT_EMAIL: email, CONTACT_PHONE: phone, CONTACT_WHATSAPP: whatsapp } = process.env;
  return { email: email || null, phone: phone || null, whatsapp: whatsapp?.replace(/\D/g, '') || null };
}

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { timeZone: TIME_ZONE, day: 'numeric', month: 'short', year: 'numeric' });

/** The hire page and its links only appear once at least one contact detail is set. */
export const showHirePage = () => Object.values(contactDetails()).some(Boolean);

/** Turns a URL segment into a database id, or null if it is not one. */
export const toId = (value: string) => (/^\d{1,15}$/.test(value) ? Number(value) : null);

export const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';
