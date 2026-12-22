/** Copy helpers shared by pages and components. Server-safe. */
const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ESC[c]);

/** "*word*" marks an accent word: returns HTML with it set in serif italic */
export const accent = (s: string) => esc(s).replace(/\*([^*]+)\*/g, '<em class="it">$1</em>');

/** the same string with the accent marks removed (titles, alt text, meta) */
export const plain = (s: string) => s.replace(/\*/g, '');

export const DISCIPLINE_LABEL = (d: readonly string[]) =>
  d.includes('design') && d.includes('code') ? 'Design & engineering' : d.includes('design') ? 'Interface design' : 'Systems engineering';

export const EMAIL = 'johnescueta26@gmail.com';
export const LINKS = {
  github: 'https://github.com/zkil27',
  linkedin: 'https://www.linkedin.com/in/ezekek',
  resume: '/resume.pdf',
};
