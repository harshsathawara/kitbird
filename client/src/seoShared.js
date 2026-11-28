/* SEO data and helpers shared by the React app (src/seo.js) and the build script (scripts/prerender.mjs).
   Keep this file free of React, DOM and import.meta so Node can import it. */

export const BRAND = 'Kitbird';

/* Longer page copy for the tools that people search for most. Anything not listed here
   falls back to a short generic FAQ (see genericFaq). Add more entries over time:
   original text on a page is what lets it rank, and what AdSense reviewers look for.
   about: 1-2 short paragraphs. faq: [question, answer] pairs. meta: optional meta description (max ~155 chars). title: optional page title. */
export const CONTENT = {
  'compress-pdf': {
    title: 'Compress PDF to 100 KB, 200 KB or Any Size – Free Online',
    meta: 'Reduce a PDF to the exact size you need, such as 100 KB or 200 KB, for exam forms and portals. Free, private, runs in your browser.',
    about: 'Job portals, college admissions and government forms often reject a PDF that is over a size limit. Enter the size you need and this tool tries progressively smaller settings until your PDF fits, then shows a before and after preview so you can check it is still readable.',
    faq: [
      ['How do I compress a PDF to 200 KB?', 'Add your PDF, set the target size to 200 and press Compress. Download the result once the preview looks clear. If the target cannot be reached, the tool tells you and gives you the smallest version it could make, so you can try a slightly higher limit.'],
      ['Will the text in my PDF still be selectable?', 'No. To make the file small, each page is converted to an image. That makes this best for scanned documents, certificates and form uploads. If you need selectable text, keep the original as well.'],
      ['Is my PDF uploaded to a server?', 'No. Compression happens inside your browser, so your document never leaves your device.'],
    ],
  },
  'image-resizer': {
    title: 'Resize Photo to Exact Pixels and KB for Exam Forms – Free',
    meta: 'Resize a photo or signature to exact pixels and under a KB limit (20 KB, 50 KB and more) for exam and job forms. Free and private.',
    about: 'Online application forms usually ask for a photo or signature of an exact pixel size and under a file-size limit. Add your picture, enter the width, height and maximum KB, check the before and after preview, and download a file that the form will accept.',
    faq: [
      ['How do I reduce a photo to under 50 KB?', 'Add the photo, set the pixel size the form asks for, enter 50 as the maximum KB and download the result. The tool lowers the quality only as far as it needs to.'],
      ['Which image formats can I use?', 'JPG, PNG and WebP photos work in most browsers. The result is saved in the format the form asks for.'],
      ['Does my photo get uploaded anywhere?', 'No. The resizing happens on your device and the picture is never sent to a server.'],
    ],
  },
  'exam-photo-signature': {
    title: 'Exam Photo & Signature Resizer – SSC, UPSC, IBPS, PAN',
    meta: 'One-tap presets to resize your photo, signature and thumb impression to the exact pixels and KB for SSC, UPSC, IBPS, GPSC and PAN forms.',
    about: 'Every exam portal has its own size rules for the photo, signature, left thumb impression and declaration. Pick the exam, add your picture and the tool produces the exact pixel size with a JPEG file size that lands inside the KB range. Signatures can also be cleaned to dark ink on white paper.',
    faq: [
      ['What photo and signature size does my exam need?', 'It differs by exam and portals change their rules between notifications, so always check the latest official notice. The presets give you a starting point and you can edit the pixel and KB limits yourself.'],
      ['Why was my photo rejected even though the size looked right?', 'Common reasons are a file smaller than the minimum KB, the wrong dimensions, a wrong format or a signature on a coloured background. This tool checks the KB range and can clean a signature to a white background.'],
      ['Is it safe to use my photo here?', 'Yes. Your picture is processed in your browser and is never uploaded.'],
    ],
  },
  'passport-photo-maker': {
    title: 'Passport Size Photo Maker with 4×6 Print Sheet – Free',
    meta: 'Crop a photo to passport, visa or Aadhaar size and get a ready-to-print 4×6 sheet with multiple copies. Free, no sign-up.',
    about: 'Crop your photo to the right passport, visa or Aadhaar size and the tool arranges several copies on one 4×6 sheet so you can print them at any photo studio or at home. For a plain white or blue background, use the background remover first.',
    faq: [
      ['How do I print passport size photos at home?', 'Create the sheet here, download it and print it on 4×6 photo paper at 100% scale, with no “fit to page” option switched on.'],
      ['Can I change the photo background?', 'Yes. Use the Background Remover to switch to white or blue, then bring the result back here.'],
    ],
  },
  'merge-pdf': {
    title: 'Merge PDF Files Online – Combine PDFs in Your Order, Free',
    about: 'Add two or more PDFs, put them in the order you want and download them as a single file. It runs in your browser, so documents such as bank statements or ID proofs are not uploaded anywhere.',
    faq: [
      ['How do I combine PDF files into one?', 'Add all the PDFs, drag them into the order you want and press Merge. Your combined PDF downloads straight away.'],
      ['Are my documents uploaded?', 'No. Merging happens on your device.'],
      ['Can I also reorder or delete pages inside a PDF?', 'Yes. Use PDF Studio or Organize PDF for page-level changes.'],
    ],
  },
  'income-tax-calculator': {
    title: 'Income Tax Calculator FY 2026-27 – Old vs New Regime',
    meta: 'Compare old and new tax regimes for FY 2026-27 and see which one saves you more. Free income tax calculator for salaried people in India.',
    about: 'Enter your salary and deductions and this calculator works out your tax under both the old and the new regime, then shows which one costs you less. It is meant for planning and for comparing regimes before you declare your choice to your employer.',
    faq: [
      ['Which is better, the old or the new tax regime?', 'It depends on how much you can claim in deductions such as 80C, HRA and home loan interest. The more deductions you have, the more likely the old regime wins. Enter your numbers and the calculator compares both for you.'],
      ['Is this calculator exact?', 'It gives an estimate for planning. Your final tax depends on your full income details, so confirm with a chartered accountant or the income tax portal before filing.'],
      ['Are my salary details stored?', 'No. The calculation runs in your browser and your numbers are not sent to us.'],
    ],
  },
  'emi-calculator': {
    title: 'EMI Calculator – Home, Car & Personal Loan EMI',
    meta: 'Calculate your monthly EMI, total interest and total payment for any home, car or personal loan. Free and instant.',
    about: 'Enter the loan amount, interest rate and tenure to see your monthly EMI, the total interest you will pay and the total repayment. EMI is worked out with the standard formula EMI = P × r × (1+r)^n ÷ ((1+r)^n − 1), where r is the monthly interest rate and n is the number of months.',
    faq: [
      ['How is EMI calculated?', 'EMI = P × r × (1+r)^n ÷ ((1+r)^n − 1), where P is the loan amount, r is the monthly rate (annual rate ÷ 12 ÷ 100) and n is the number of months.'],
      ['How can I reduce the interest I pay on a loan?', 'A shorter tenure or part-prepayments cut the total interest. Try the Loan Prepayment Planner to see how much an extra payment would save.'],
      ['Does the EMI include processing fees?', 'No. This shows only the principal and interest. Use the Loan Comparison calculator to include fees and GST.'],
    ],
  },
  'sip-calculator': {
    title: 'SIP Calculator – Estimate Your Mutual Fund SIP Returns',
    about: 'Enter your monthly investment, expected yearly return and time period to see what a SIP could grow to. The calculator assumes a constant return to illustrate compounding.',
    faq: [
      ['Are SIP returns guaranteed?', 'No. Mutual fund returns depend on the market and change over time. The calculator assumes one steady rate only to show how compounding works. Mutual fund investments are subject to market risks.'],
      ['What return rate should I enter?', 'Try a few different rates, such as a cautious one and an optimistic one, to see the range rather than relying on a single number.'],
      ['Can I increase my SIP every year?', 'Yes. The Step-up SIP Calculator shows how raising your SIP each year changes the final amount.'],
    ],
  },
  'ctc-to-inhand-salary': {
    title: 'CTC to In-Hand Salary Calculator – Monthly Take-Home Pay',
    meta: 'Convert your annual CTC into monthly in-hand salary after PF, tax and deductions. Compare new vs old tax regime. Free calculator.',
    about: 'An offer letter shows your cost to company, but the money that reaches your bank account is lower. This calculator turns your annual CTC into an estimated monthly take-home after PF, income tax and other deductions, and compares the new and old tax regime.',
    faq: [
      ['Why is my in-hand salary lower than my CTC?', 'CTC includes items you do not receive monthly, such as the employer PF contribution, gratuity, insurance and variable pay. Income tax and professional tax are deducted from what remains.'],
      ['Is the result exact?', 'It is an estimate. Your employer’s salary structure decides the exact split, so use it to compare offers rather than as your final payslip.'],
    ],
  },
  'aadhaar-masking': {
    title: 'Aadhaar Masking – Hide First 8 Digits (PDF or Photo)',
    meta: 'Mask the first 8 digits of your Aadhaar number in a PDF or photo before sharing it. Nothing is uploaded; everything runs on your device.',
    about: 'Sharing a full Aadhaar number is rarely necessary. This tool finds the 12-digit number in your PDF or photo and covers the first 8 digits so only the last 4 remain visible. You can drag to add boxes or tap to remove them before saving.',
    faq: [
      ['What is a masked Aadhaar?', 'A masked Aadhaar hides the first 8 digits of the number and shows only the last 4, which is enough for most verification needs while keeping the full number private.'],
      ['Can the hidden digits be recovered?', 'For PDFs, the pages are saved as flat images, so the covered digits are no longer in the file as text and cannot be copied out.'],
      ['Is my Aadhaar uploaded to your server?', 'No. Detection and masking happen in your browser and your document is never sent anywhere.'],
    ],
  },
  'remove-background': {
    title: 'AI Background Remover – Transparent, White or Blue',
    about: 'Remove the background from a photo and keep it transparent, or replace it with white or blue for ID and passport pictures. Smart AI mode gives the best edges on people and objects. The model is downloaded once and then cached by your browser; if it cannot load, the tool switches to a Quick mode that works offline for plain backgrounds.',
    faq: [
      ['Why does the first use take longer?', 'The AI model is about 40 MB and downloads once. After that your browser keeps it, so later photos are much faster.'],
      ['Is my photo uploaded?', 'No. The background is removed on your device.'],
    ],
  },
  'exif-remover': {
    title: 'Remove Photo Location (EXIF) – Free GPS Data Remover',
    meta: 'See the GPS location, camera and date hidden inside your photos and remove them without losing quality. Free and private.',
    about: 'Photos taken on a phone can carry the exact GPS location, the date and the camera model. This tool shows what is hidden in a picture and removes it before you share the photo online. JPG and PNG files are rewritten without re-compressing, so the picture quality does not change.',
    faq: [
      ['Does removing EXIF data reduce photo quality?', 'No. JPG and PNG files are rewritten losslessly, so the picture itself is not re-compressed.'],
      ['Can I remove only the location?', 'Yes. Choose location only to clear the GPS data, or remove everything to clear camera, date and other hidden details too.'],
      ['Is my photo uploaded?', 'No. The photo is read and cleaned in your browser.'],
    ],
  },
  'gst-calculator': {
    title: 'GST Calculator – Add or Remove GST with CGST/SGST Split',
    about: 'Enter an amount and a GST rate to add GST to a price or take it out of a GST-inclusive price, with the CGST and SGST split shown.',
    faq: [
      ['How do I calculate GST on a price?', 'GST amount = price × rate ÷ 100, and the final price is the price plus the GST amount.'],
      ['How do I remove GST from a GST-inclusive price?', 'Original price = inclusive price × 100 ÷ (100 + rate). The GST amount is the difference.'],
    ],
  },
  'capital-gains-tax-calculator': {
    title: 'Capital Gains Tax Calculator – Shares, Funds, Property',
    about: 'Work out the tax on selling shares, mutual funds, property or gold. For property, the calculator compares the result with and without indexation so you can see which is lower, and it lists the assumptions it used under the result.',
    faq: [
      ['Which assets does this calculator cover?', 'Listed equity, debt mutual funds, property, and gold and other assets.'],
      ['Are the tax rates up to date?', 'Capital gains rates and rules can change in each Budget. The assumptions are shown under every result, so check them against the latest rules or a tax professional before you act.'],
    ],
  },
  'home-loan-eligibility': {
    title: 'Home Loan Eligibility Calculator – How Much Can I Get?',
    about: 'See how large a home loan your income can support. Banks look at how much of your income already goes to EMIs (the FOIR) and cap the loan as a share of the property value, and this calculator applies both limits.',
    faq: [
      ['What is FOIR?', 'FOIR is the Fixed Obligations to Income Ratio: the share of your monthly income that banks allow to go towards all EMIs together. A lower existing EMI burden leaves room for a bigger new loan.'],
      ['Does eligibility here guarantee approval?', 'No. It is an estimate. A lender also checks your credit score, job stability and the property before approving a loan.'],
    ],
  },
  'gold-silver-rates': {
    title: 'Gold & Silver Rate Today in India – 24K, 22K, 18K per Gram',
    about: 'Indicative gold and silver prices in rupees, worked out from international spot prices, the dollar-rupee rate, import duty and GST. Use the jewellery calculator to estimate the value of an ornament.',
    faq: [
      ['Why does my jeweller’s rate differ from this page?', 'These are indicative prices derived from international rates. Local rates also include making charges, local premiums and the jeweller’s own margin.'],
      ['Can I change the duty and GST used?', 'Yes. Both are editable in the tool because they change with the Budget.'],
    ],
  },
  'ppf-calculator': {
    title: 'PPF Calculator – Maturity Amount and Interest',
    about: 'See what your Public Provident Fund account could grow to over the 15-year term, with year-wise growth. The interest rate is an input, because the government reviews it every quarter.',
    faq: [
      ['What is the PPF lock-in period?', 'A PPF account matures after 15 years, with partial withdrawals and extensions allowed under the scheme rules.'],
      ['Is PPF interest taxable?', 'Under current rules, PPF interest and the maturity amount are tax-exempt, but rules can change, so check the latest guidance.'],
    ],
  },
  'video-compressor': {
    title: 'Video Compressor – Shrink Videos for WhatsApp',
    about: 'Make a video much smaller so it can be sent on WhatsApp, emailed or uploaded to a form. Compression runs on your own device, so your video is never uploaded.',
    faq: [
      ['Why does compressing take time?', 'Your device does the work instead of a server, so long or high-resolution videos take longer. The first run also downloads the video engine, which is then cached.'],
      ['How large a video can I use?', 'Files up to about 800 MB work, though a phone or older laptop may be slower with very large files.'],
    ],
  },
};

/* Short FAQ for tools without hand-written copy. Shown on the page but not sent as FAQ structured data. */
export function genericFaq(t) {
  const priv = ['Is my data or file uploaded?', 'No. This tool runs in your browser, so what you enter or open stays on your device.'];
  const free = [`Is ${t.title.replace(/\s*\(.*\)\s*$/, '')} free?`, 'Yes. It is free to use and needs no sign-up.'];
  if (t.cat === 'Finance') return [free, ['How accurate are the results?', 'The results are estimates for planning. Rates and rules change, so check important decisions with your bank or a qualified adviser.'], priv];
  if (t.cat === 'Audio & Video') return [free, ['Why can it be slow on big files?', 'Your own device does the processing, so large files take longer on phones and older computers.'], priv];
  return [free, priv];
}

export const metaDesc = (t) => {
  const c = CONTENT[t.path];
  if (c && c.meta) return c.meta;
  const d = `${t.desc} Free, private and no sign-up: it runs in your browser.`;
  return d.length > 158 ? d.slice(0, 155).replace(/\s+\S*$/, '') + '…' : d;
};

export const pageTitle = (t) => {
  const c = CONTENT[t.path];
  return c && c.title ? `${c.title} | ${BRAND}` : `${t.title} – Free Online | ${BRAND}`;
};

const APP_TYPE = { Finance: 'FinanceApplication', 'Audio & Video': 'MultimediaApplication', Image: 'MultimediaApplication' };

/* Structured data for one tool page: WebApplication + breadcrumbs (+ FAQPage when the page has hand-written FAQs) */
export function toolJsonLd(t, base) {
  const url = `${base}/${t.path}`, c = CONTENT[t.path];
  const graph = [
    { '@type': 'WebApplication', name: t.title, url, description: metaDesc(t), applicationCategory: APP_TYPE[t.cat] || 'UtilitiesApplication', operatingSystem: 'Any (runs in a web browser)', browserRequirements: 'Requires JavaScript', inLanguage: 'en-IN', offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' } },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: BRAND, item: base + '/' },
      { '@type': 'ListItem', position: 2, name: t.cat, item: `${base}/?c=${encodeURIComponent(t.cat)}` },
      { '@type': 'ListItem', position: 3, name: t.title, item: url },
    ] },
  ];
  if (c && c.faq) graph.push({ '@type': 'FAQPage', mainEntity: c.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
  return { '@context': 'https://schema.org', '@graph': graph };
}

export const homeJsonLd = (base, tagline) => ({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', name: BRAND, url: base + '/', description: tagline, inLanguage: 'en-IN' },
    { '@type': 'Organization', name: BRAND, url: base + '/', logo: base + '/logo-512.png' },
  ],
});
