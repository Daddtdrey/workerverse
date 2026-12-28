export const CATEGORIES = [
  'Digital and tech',
  'Creative',
  'Trades',
  'Services',
  'Business and education',
  'Sports and performance',
] as const;

export const JOB_TYPES = ['Short gig', 'Part-time', 'Full-time', 'Internship'] as const;

export const AVAILABILITY = ['Any time', 'Weekdays', 'Evenings', 'Weekends', 'Not available now'] as const;

export const OPPORTUNITY_STATUSES = ['draft', 'open', 'closed'] as const;
export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number];

export type ApplicationStatus = 'submitted' | 'shortlisted' | 'accepted' | 'declined' | 'withdrawn';
/** Statuses an admin can choose. Only the worker can withdraw. */
export const ADMIN_STATUSES = ['submitted', 'shortlisted', 'accepted', 'declined'] as const;

export const MIN_AGE = 18;
export const TIME_ZONE = 'Africa/Lagos';

export type FileKind = 'photo' | 'cv' | 'work';
export const MAX_WORK_PHOTOS = 5;
export const MAX_FILE_BYTES = 4 * 1024 * 1024; // Vercel refuses requests over 4.5 MB.
