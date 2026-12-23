// Wording and formatting used on more than one screen.

export const BUSINESS_NAME = 'Casa Paraiso Body and Wellness Spa';
export const MESSENGER_URL = 'https://m.me/61579320037378';
export const PHONE = { label: '0960 6788 539', href: 'tel:+639606788539' };

export const pageTitle = (page: string) => `${page} | ${BUSINESS_NAME}`;

const manilaDate = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'Asia/Manila',
});

/** "Tuesday, December 22, 2026", in Philippine time. */
export const formatManilaDate = (date: Date) => manilaDate.format(date);
