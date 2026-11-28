// Central site settings. Edit these before hosting or handing over to a buyer.
export const SITE = {
  name: 'Kitbird',
  tagline: 'Free PDF, photo, finance and text tools that run on your device.',
  author: 'Harsh Sathawara',
  year: new Date().getFullYear(),
  url: (import.meta.env.VITE_SITE_URL || '').replace(/\/$/, ''),   // e.g. https://kitbird.in (no trailing slash). Used for canonical links, sitemap and social previews.
  email: '',                // e.g. 'hello@yourdomain.com' (shown on Contact page + footer when set)
  links: {                  // leave a value empty to hide that icon in the footer
    website: '',
    linkedin: '',
    github: '',
  },
};

/* Google AdSense. Everything comes from .env (see client/.env.example), so no code edit is needed.
   - Leave VITE_ADSENSE_CLIENT empty and no ad code is loaded at all.
   - With only the client id set, the script loads and Auto ads can place ads (switch them on in AdSense).
   - With slot ids set as well, ads appear exactly in the places AdSlot is used. */
export const ADS = {
  client: import.meta.env.VITE_ADSENSE_CLIENT || '',      // ca-pub-xxxxxxxxxxxxxxxx
  slots: {
    inline: import.meta.env.VITE_ADSENSE_SLOT_INLINE || '',   // inside tool pages
    side: import.meta.env.VITE_ADSENSE_SLOT_SIDE || '',       // sidebar on tool pages
    home: import.meta.env.VITE_ADSENSE_SLOT_HOME || '',       // home page
  },
};
