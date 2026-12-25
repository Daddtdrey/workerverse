import { createHash, timingSafeEqual } from 'node:crypto';

const MIN_LENGTH = 16; // Long enough that guessing is hopeless.
const digest = (s: string) => createHash('sha256').update(s).digest();

/** The /setup page exists only while SETUP_CODE is set. */
export const setupCodeReady = () => (process.env.SETUP_CODE?.trim().length ?? 0) >= MIN_LENGTH;

export const isSetupCode = (input: string) =>
  setupCodeReady() && timingSafeEqual(digest(input.trim()), digest(process.env.SETUP_CODE!.trim()));
