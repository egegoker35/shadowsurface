/**
 * Founder details for /about.
 *
 * Everything a customer could check is kept here rather than typed into the page, so the page
 * cannot claim something the founder has not confirmed. Two fields start empty on purpose:
 *
 *   photo    — drop the file at public/founder.jpg, then set this to '/founder.jpg'.
 *              While it is empty the page renders initials instead of a broken image.
 *   profiles — public disclosure profiles (HackerOne, Huntr, personal site). While the list is
 *              empty the page does not mention bug-bounty work at all: an unverifiable claim on
 *              an about page costs more trust than the missing section earns.
 */
export const FOUNDER = {
  name: 'Ege Gökçer',
  role: 'Founder · security engineer',
  location: 'İzmir, Türkiye',
  photo: '',
  profiles: [] as { label: string; href: string; note?: string }[],
  goal:
    'Make the first scan of a small company cost less than the incident it prevents.',
} as const;

export const founderInitials = FOUNDER.name
  .split(' ')
  .map((p) => p[0])
  .join('')
  .slice(0, 2)
  .toUpperCase();
