# Kitbird – free online tools (React + Node.js + PostgreSQL)

Tools run **in the browser** (files never leave the user's device). The Node API + PostgreSQL store usage stats and feedback.

## Setup
1. Install Node 18+ and PostgreSQL.
2. Create the database:
   ```
   createdb kitbird
   psql -d kitbird -f server/schema.sql
   ```
3. API:
   ```
   cd server && cp .env.example .env   # edit DATABASE_URL
   npm install && npm run dev          # http://localhost:5000
   ```
4. Web app (new terminal):
   ```
   cd client && npm install && npm run dev   # http://localhost:5173
   ```
Open http://localhost:5173. Stats: http://localhost:5000/api/stats

## PDF Studio
`/pdf-studio` is the all-in-one PDF workspace (merge, reorder, rotate, delete, duplicate, blank pages, watermark, page numbers, JPG/ZIP export). `/pdf-studio-guide` is its how-it-works page. Source: `client/src/tools/PdfStudio.jsx` and `client/src/PdfStudioGuide.jsx`. Tools flagged `wide: true` in `TOOLS` get a full-width layout, and `guide: '/path'` adds a "How it works" button.

## Add a new tool
Create `client/src/tools/YourTool.jsx`, then add one line to the `TOOLS` list in `client/src/App.jsx`.

## Before hosting / selling
Edit `client/src/site.js` to set the contact email and your website, LinkedIn and GitHub links (empty values are hidden in the footer).
Build for production with `cd client && npm run build` and serve the `dist/` folder; proxy `/api` to the Node server.

## Background Remover
`client/src/tools/BgRemover.jsx`. **Smart AI** mode uses `@imgly/background-removal` (the model, about 40 MB, downloads once and is then cached by the browser). If it cannot load (offline, blocked network, slow connection) the tool switches automatically to **Quick** mode, which runs fully offline and is best for plain backgrounds.

## Error handling
Any error a tool does not catch is shown as a toast (see `main.jsx`), and each tool is wrapped in an error boundary so one failure never blanks the page.

## Advanced PDF tools
All in `client/src/tools/AdvancedPdf.jsx`, with the testable maths in `client/src/pdfLogic.js` (no React/DOM there).
Protect PDF, Unlock PDF, PDF to Word & Text, Redact PDF, Word & Excel to PDF, Metadata Editor, Compare PDFs, Document Scanner.

New dependencies (run `npm install` in `client/`): `@cantoo/pdf-lib` (encrypt/decrypt only; the rest of the app keeps using `pdf-lib`), `docx`, `mammoth`, `xlsx`.
Heavy libraries are loaded on demand inside the tool, so they do not slow down the rest of the site.

Notes
- Protect/Unlock verify their own output with pdf.js before offering the download, so a file is never handed over looking protected when it is not.
- Redact flattens only the pages you boxed into images, then re-reads the result to confirm no text is left on them.
- Word/Excel to PDF is text-based. Hindi/Gujarati/₹ documents are drawn with the browser's fonts and saved as page images.
- Document Scanner uses its own perspective-warp code (no OpenCV), so it works offline and adds no download weight.

## Advanced image tools
- **Batch Image Resize, Convert & Compress** (`/batch-image-tools`, `client/src/tools/BatchImages.jsx`): up to 50 images at once. Choose format (same / JPG / PNG / WebP), size (keep, max width, fit in box, percent) and quality, or a max KB per image. Results download as one ZIP, or one by one. Images are processed one at a time so memory stays low; `jszip` is loaded only when you press the ZIP button.
- **Image Upscaler** (`/image-upscaler`, `client/src/tools/ImageUpscaler.jsx`): 2×, 3× or 4× with Lanczos resampling and edge sharpening. Transparency is preserved. It is **not AI**: it makes photos larger and crisp but cannot invent missing detail. Works offline with no model download.
- Shared, tested maths is in `client/src/imageLogic.js` (`node client/src/imageLogic.test.mjs`).
- **Object Eraser & Blemish Remover** (`/object-eraser`, `ObjectEraser.jsx`): paint over a spot and it is filled in from the pixels around it (edge-inwards fill plus matching film grain), with undo and reset. Best for blemishes, dust, wires and small objects; large objects over detailed areas can look smeared. Photos are worked at up to 3000 px on the longest side.
- **Photo Editor** (`/photo-editor`, `PhotoEditor.jsx`): brightness, contrast, colour, warmth, sharpen, 7 filters, draggable text and emoji stickers. The preview is a 1100 px copy; the download is rendered from the full-size photo (up to 4000 px). Stickers use the device's own emoji font.

New dependency: `jszip` (run `npm install` in `client/` to update `package-lock.json`).

### Adding the AI upscaler later
Add `onnxruntime-web` and a Real-ESRGAN ONNX model (about 17–67 MB, host it yourself or load it on demand like the Background Remover does), then add an "AI" mode in `ImageUpscaler.jsx` that runs the model on tiles of the image and falls back to the current mode if the model cannot load.

## Photo privacy, colour and icon tools
- **Photo Privacy: EXIF Viewer & Location Remover** (`/exif-remover`, `ExifRemover.jsx`, logic in `exifLogic.js`): shows GPS, camera, date and hidden XMP/IPTC data, then removes it. JPG and PNG are rewritten **losslessly** (no re-compression); JPEG rotation is preserved; data hidden after the image is dropped. Modes: remove everything, or location only (GPS block zeroed in place). Each result is re-read to verify. Other formats are re-saved as JPG.
- **Color Picker & Palette Extractor** (`/color-picker`, `ColorPicker.jsx`): click-to-pick, median-cut palette of 6 colours, WCAG contrast, CSS/JSON/PNG export, and the browser EyeDropper where available.
- **Favicon & App Icon Generator** (`/favicon-generator`, `FaviconGenerator.jsx`): favicon.ico, Apple touch, Android, maskable PWA icons, manifest and head tags in one ZIP. Shared maths in `colorLogic.js`.

## Audio & Video (new category)
Powered by `ffmpeg.wasm` (single-thread core, so no special server headers are needed). Files never leave the device.
- Tools (`client/src/tools/MediaTools.jsx`): Video Compressor, Video to GIF, Trim Video, Extract MP3 from Video, Audio Converter & Trimmer, Voice Recorder.
- `client/src/media.jsx` loads the engine once (on first use) and provides `runMedia`, the `useJob` hook (progress, cancel, result) and shared UI. `client/src/mediaLogic.js` holds the testable ffmpeg argument builders.
- New dependencies: `@ffmpeg/ffmpeg`, `@ffmpeg/util`, `@ffmpeg/core`. Run `npm install` in `client/`. The core (~30 MB) is bundled by Vite as a static asset and fetched only when a media tool is first run. `vite.config.js` excludes the two ffmpeg packages from dependency pre-bundling, as ffmpeg.wasm requires.
- Limit: files up to about 800 MB. Fast Trim copies streams (cuts land on keyframes); Precise re-encodes.

## Exam & ID photo/signature presets
`/exam-photo-signature` (`ExamPhoto.jsx`, data and maths in `examLogic.js`). Presets: SSC, IBPS (photo, signature, left thumb, declaration), UPSC, GPSC, PAN, and generic Aadhaar/DOB proof limits. Output is exact pixels with a JPEG size that lands inside the KB range (quality search, then harmless trailing padding if the file is under the minimum). Signatures can be cleaned to white paper and dark ink.
**Keep `EXAMS` in `examLogic.js` up to date.** Portals change their rules; presets marked `check: true` were not confirmed against a current notice. Users can also edit pixels and KB limits in the tool.

## Aadhaar masking and ID validators
- **Aadhaar Masking** (`/aadhaar-masking`, `AadhaarMask.jsx`): PDF or photo. Numbers are found with the PDF text layer (`findRects`) or, for scans and photos, with `tesseract.js` OCR. The first 8 digits of every 12-digit number are boxed; the user can drag to add boxes and tap to remove them. PDFs are saved as flat JPEG pages, so the covered digits cannot be recovered. Password-protected e-Aadhaar PDFs point to Unlock PDF. Max 10 pages.
- **PAN, GSTIN & IFSC Validator** (`/pan-gstin-ifsc-validator`, `IdValidator.jsx`): bulk, auto-detects the type. Format and checksum only (GSTIN mod-36 check character, Aadhaar Verhoeff). Logic and the state and bank tables are in `client/src/idLogic.js`; extend `BANKS` as needed.

## Salary calculators
`PayCalcs.jsx` + `payLogic.js`: HRA Exemption, Gratuity (15/26, ₹20 lakh limit) and EPF/PF projection (monthly-balance interest credited yearly; the interest rate is an input, default 8.25%, so update it when EPFO announces a new rate). Rules that change (the 50% city list, gratuity wage definition) are described in each tool's note.

## More finance tools
All run in the browser. The maths is in `client/src/financeLogic.js` (tested: `node client/src/financeLogic.test.mjs`) and the screens are in `client/src/tools/FinanceTools.jsx`.
- **Salary & tax:** CTC to In-Hand Salary (new vs old regime, FY 2026-27 slabs), Capital Gains Tax (equity, debt funds, property with indexation comparison, gold and others).
- **Savings schemes:** PPF, Sukanya Samriddhi (SSY), NPS (corpus, lump sum, annuity pension).
- **Investing:** Mutual Fund CAGR & XIRR (paste SIP dates and amounts), Step-up SIP, Lumpsum, SWP.
- **Loans & cards:** Home Loan Eligibility (FOIR + RBI loan-to-value limits), Loan Comparison (up to 3 offers incl. fee + GST), Credit Card Interest.
- **Planning:** Retirement & FIRE Planner (target corpus, projected corpus, SIP needed, earliest retirement age).
- **Live rates:** Currency Converter and Gold & Silver Rates.

### Rates that need updating
Top of `financeLogic.js`: `RATES` (PPF 7.1% and SSY 8.2% are reviewed every quarter; capital-gains rates; standard deductions) and `CII` (add the new financial year's Cost Inflation Index when CBDT notifies it, then raise `LAST_CII_YEAR`). Income-tax slabs are `SLAB_NEW` and `slabsOld` in the same file; the older Income Tax Calculator keeps its own copy in `NewTools.jsx`. Each tool shows its assumptions in a note under the result.

### Live rates API
`GET /api/rates` (in `server/src/index.js`) returns `{ updated, source, usd: {INR, EUR, ...}, metals: {XAU, XAG} }` and caches for 15 minutes. Currencies come from `open.er-api.com` (free, no key, needs the attribution link already shown in the tool) with `frankfurter.app` as backup; gold and silver spot prices (USD per troy ounce) come from `gold-api.com`. If the Kitbird API is not running, the browser calls the same free APIs directly. To use a paid or IBJA/MCX-based provider, change `loadRates()` only. Indian gold and silver prices are derived (spot × USD/INR × (1 + import duty) × (1 + GST)), so they are indicative; the duty and GST are editable in the tool because they change with the Budget.

## Before | After preview (all image and PDF tools)
`client/src/BeforeAfter.jsx` is one shared viewer, so every tool shows what changed **before** you download.
- **Side by side** (Before left, After right) or **Slider** (drag across one picture). The choice is remembered.
- **Zoom** Fit / 2× / 3× / 4× (the two panels scroll together), and **Big screen** (full window, Esc to close, Download button stays in the top bar).
- `BeforeAfter` takes two image URLs. `PdfBeforeAfter` draws a page of the original and of the result with pdf.js and adds Prev/Next page buttons.
- For PDF tools that used to download straight away (Watermark, Page Numbers, Rotate, Split, Organize, Sign) the result is now built live with `useBuilt` and shown through `PdfPreview`, with a Download button under it.
- Wired into: Photo Resizer, Image Converter, Background Remover, Image Upscaler, Exam Photo, Batch Images (pick any row), Crop & Rotate (live), Passport Photo (live), Object Eraser, Photo Editor (live), Compress PDF, Watermark, Page Numbers, Rotate, Split, Organize, Sign, Redact, Aadhaar Masking and Document Scanner.
- Not changed because nothing visible changes: Protect/Unlock PDF, Metadata, PDF to Word, EXIF remover, calculators, audio/video tools. Compare PDFs already was a comparison tool.

## Earning: SEO, ads and affiliate links

Everything is switched on from `client/.env.production` (copy `client/.env.example`). Empty values switch a feature off, so the site works the same without them.

### Build and deploy
`cd client && npm run build` builds the app and then runs `scripts/prerender.mjs`, which writes one HTML file per page with its own title, description, canonical link, social-preview tags and structured data, plus `sitemap.xml`, `robots.txt` and (with AdSense on) `ads.txt`. Upload the whole `dist/` folder.
- Static hosts (Netlify, Cloudflare Pages, Vercel) work as they are (`public/_redirects` is included). On Nginx use `try_files $uri $uri/index.html /index.html;` and `location /api/ { proxy_pass http://localhost:5000; }`.
- `npm run seo:check` lists titles/descriptions that are too long or duplicated and which tools still lack written page copy.

### SEO
- Set `VITE_SITE_URL` to your real address, and `VITE_GSC_VERIFICATION` from Google Search Console. Then submit `https://yourdomain/sitemap.xml` in Search Console.
- Page copy and FAQs live in `CONTENT` in `client/src/seoShared.js` (18 tools done). Adding 2-3 original paragraphs and 3 FAQs to more tools is the most useful long-term SEO work, and it is also what AdSense reviewers look for.
- The tool list is read from `App.jsx` at build time, so a new tool is picked up automatically (title, sitemap, page).

### Ads (Google AdSense)
1. Deploy the site on your own domain, with About, Contact, Privacy and Terms pages (already there). Fill `client/src/site.js` (email) first.
2. Apply at adsense.google.com. After approval put your `ca-pub-...` id in `VITE_ADSENSE_CLIENT`.
3. Either turn on Auto ads in AdSense (client id alone is enough), or create three display ad units and put their slot ids in `VITE_ADSENSE_SLOT_INLINE / _SIDE / _HOME`. Rebuild.
4. A small consent bar appears (non-personalised ads by default, personalised if the visitor accepts). If you get visitors from the EEA, UK or Switzerland, also enable Google's consent message in AdSense (Privacy & messaging).
- Ads are placed away from upload and download buttons on purpose. Do not move them next to buttons and never click your own ads.

### Affiliate links
Join programmes, then paste each tracking link into `VITE_AFF_*`. A box appears only when its link is set, on the matching tools (mapping in `client/src/affiliate.jsx`): loans (EMI, loan tools), cards, investing (SIP, MF, PPF, NPS, FD), tax and GST filing, term insurance, exam preparation (exam photo, photo resizer) and design tools.
- Each box carries a paid-link disclosure and `rel="sponsored"`. Keep that. Do not add promised returns.
- Clicks are counted anonymously as `aff:<partner>:<tool>` in the existing `tool_usage` table, so `/api/stats` shows which tools earn clicks.

### Admin dashboard
A private dashboard lives at `/admin` on your site (for example `http://localhost:5173/admin`).
1. In `server/.env` set `ADMIN_TOKEN=` to a long random text and restart the API. Leave it empty to switch the admin off.
2. Open `/admin` and enter the token. It is kept only for that browser tab.

It shows page views, tool uses and partner-link clicks (today, 7 days, 30 days, all time), a daily chart, views by category, every tool's views and uses, partner clicks per tool, a setup checklist (site address, AdSense, affiliate links), and the contact-form inbox (mark as done, delete, reply by email). Tables export to CSV.
- Page views are anonymous counts, one per page per browser-tab session. Real visitors and search rankings are in Google Search Console / Analytics, ad earnings in AdSense, and partner sales in each partner's dashboard.
- Wrong tokens are limited to 10 tries per 15 minutes. `/admin` is excluded from the sitemap and search engines (`robots.txt`, noindex).
- Existing databases upgrade themselves when the API starts (one new `done` column on `feedback`, one index).
