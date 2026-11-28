import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { SITE, ADS } from './site.js';
import { toast, track } from './util.js';
import { Feedback, About, Privacy, Terms, Contact } from './Pages.jsx';
import ImageResizer from './tools/ImageResizer.jsx';
import MergePdf from './tools/MergePdf.jsx';
import ImageToPdf from './tools/ImageToPdf.jsx';
import EmiCalc from './tools/EmiCalc.jsx';
import ImageConverter from './tools/ImageConverter.jsx';
import { SplitPdf, RotatePdf } from './tools/PdfTools.jsx';
import * as S from './tools/Simple.jsx';
import { ErrorBoundary } from './ui.jsx';
import { useSeo } from './seo.js';
import { metaDesc, pageTitle, toolJsonLd, homeJsonLd } from './seoShared.js';
import { AdSlot, ConsentBanner, openConsent } from './ads.jsx';
import { AffiliateBox } from './affiliate.jsx';
import { ToolInfo } from './ToolInfo.jsx';
const cache = {};
const X = new Proxy({}, { get: (_, n) => cache[n] || (cache[n] = lazy(() => import('./tools/Advanced.jsx').then(m => ({ default: m[n] })))) });
const cacheY = {};
const Y = new Proxy({}, { get: (_, n) => cacheY[n] || (cacheY[n] = lazy(() => import('./tools/NewTools.jsx').then(m => ({ default: m[n] })))) });

const BgRemover = lazy(() => import('./tools/BgRemover.jsx').then(m => ({ default: m.BgRemover })));
const cacheZ = {};
const Z = new Proxy({}, { get: (_, n) => cacheZ[n] || (cacheZ[n] = lazy(() => import('./tools/ImageTools.jsx').then(m => ({ default: m[n] })))) });
const cacheW = {};
const W = new Proxy({}, { get: (_, n) => cacheW[n] || (cacheW[n] = lazy(() => import('./tools/AdvancedPdf.jsx').then(m => ({ default: m[n] })))) });
const BatchImages = lazy(() => import('./tools/BatchImages.jsx'));
const ImageUpscaler = lazy(() => import('./tools/ImageUpscaler.jsx'));
const ObjectEraser = lazy(() => import('./tools/ObjectEraser.jsx'));
const PhotoEditor = lazy(() => import('./tools/PhotoEditor.jsx'));
const ExifRemover = lazy(() => import('./tools/ExifRemover.jsx'));
const ColorPicker = lazy(() => import('./tools/ColorPicker.jsx'));
const FaviconGenerator = lazy(() => import('./tools/FaviconGenerator.jsx'));
const cacheM = {};
const M = new Proxy({}, { get: (_, n) => cacheM[n] || (cacheM[n] = lazy(() => import('./tools/MediaTools.jsx').then(m => ({ default: m[n] })))) });
const ExamPhoto = lazy(() => import('./tools/ExamPhoto.jsx'));
const AadhaarMask = lazy(() => import('./tools/AadhaarMask.jsx'));
const IdValidator = lazy(() => import('./tools/IdValidator.jsx'));
const cacheP = {}; const cacheF = {};
const P = new Proxy({}, { get: (_, n) => cacheP[n] || (cacheP[n] = lazy(() => import('./tools/PayCalcs.jsx').then(m => ({ default: m[n] })))) });
const FT = new Proxy({}, { get: (_, n) => cacheF[n] || (cacheF[n] = lazy(() => import('./tools/FinanceTools.jsx').then(m => ({ default: m[n] })))) });
const PdfStudio = lazy(() => import('./tools/PdfStudio.jsx'));
const PdfStudioGuide = lazy(() => import('./PdfStudioGuide.jsx'));
const Admin = lazy(() => import('./Admin.jsx'));
/* Anonymous page-view count, once per page per browser tab session */
const view = (k) => { try { if (sessionStorage.getItem('v:' + k)) return; sessionStorage.setItem('v:' + k, '1'); } catch { /* count anyway */ } track('view:' + k); };

const TOOLS = [
  { path: 'image-resizer', ico: '🖼', cat: 'Image', title: 'Photo Resizer (to KB)', desc: 'Resize photo or signature to exact pixels under a KB limit for exam forms.', C: ImageResizer , wide: true },
  { path: 'image-converter', ico: '🔄', cat: 'Image', title: 'Image Converter & Compressor', desc: 'Convert to WebP, JPG or PNG and shrink file size.', C: ImageConverter , wide: true },
  { path: 'pdf-studio', ico: '🛠', cat: 'PDF', title: 'PDF Studio (All-in-One)', desc: 'Merge, reorder, rotate, delete, watermark and number pages in one visual workspace.', C: PdfStudio, isNew: true, wide: true, guide: '/pdf-studio-guide' },
  { path: 'image-to-pdf', ico: '📄', cat: 'PDF', title: 'Image to PDF', desc: 'Turn JPG/PNG images into one PDF.', C: ImageToPdf },
  { path: 'merge-pdf', ico: '🧩', cat: 'PDF', title: 'Merge PDF', desc: 'Combine several PDFs into one, in your order.', C: MergePdf },
  { path: 'split-pdf', ico: '✂️', cat: 'PDF', title: 'Split / Extract PDF Pages', desc: 'Keep only the pages you need.', C: SplitPdf , wide: true },
  { path: 'rotate-pdf', ico: '↻', cat: 'PDF', title: 'Rotate PDF', desc: 'Rotate every page of a PDF.', C: RotatePdf , wide: true },
  { path: 'emi-calculator', ico: '🏠', cat: 'Finance', title: 'EMI Calculator', desc: 'Monthly EMI, total interest and payment.', C: EmiCalc },
  { path: 'sip-calculator', ico: '📈', cat: 'Finance', title: 'SIP Calculator', desc: 'Future value of monthly investments.', C: S.SipCalc },
  { path: 'gst-calculator', ico: '🧾', cat: 'Finance', title: 'GST Calculator', desc: 'Add or remove GST with CGST/SGST split.', C: S.GstCalc },
  { path: 'percentage-calculator', ico: '％', cat: 'Finance', title: 'Percentage Calculator', desc: 'Percent of, percent change and more.', C: S.PercentCalc },
  { path: 'age-calculator', ico: '🎂', cat: 'Everyday', title: 'Age Calculator', desc: 'Exact age and days to next birthday.', C: S.AgeCalc },
  { path: 'unit-converter', ico: '📏', cat: 'Everyday', title: 'Unit Converter', desc: 'Length and weight conversions.', C: S.UnitConv },
  { path: 'qr-generator', ico: '▦', cat: 'Everyday', title: 'QR Code Generator', desc: 'Create QR codes for links or text.', C: S.QrGen },
  { path: 'word-counter', ico: '🔤', cat: 'Text & Dev', title: 'Word Counter', desc: 'Words, characters, sentences and reading time.', C: S.WordCounter },
  { path: 'case-converter', ico: 'Aa', cat: 'Text & Dev', title: 'Text Case Converter', desc: 'UPPER, lower, Title and Sentence case.', C: S.CaseConverter },
  { path: 'password-generator', ico: '🔐', cat: 'Text & Dev', title: 'Password Generator', desc: 'Strong random passwords, generated locally.', C: S.PasswordGen },
  { path: 'json-formatter', ico: '{ }', cat: 'Text & Dev', title: 'JSON Formatter', desc: 'Validate, beautify or minify JSON.', C: S.JsonFormat },
  { path: 'compress-pdf', ico: '🗜', cat: 'PDF', title: 'Compress PDF to Size', desc: 'Shrink a PDF under 100 KB, 200 KB or any size you set.', C: X.CompressPdf , wide: true },
  { path: 'pdf-to-jpg', ico: '🖼', cat: 'PDF', title: 'PDF to JPG', desc: 'Save every PDF page as a high-quality image.', C: X.PdfToJpg },
  { path: 'pdf-watermark', ico: '💧', cat: 'PDF', title: 'Add Watermark to PDF', desc: 'Stamp diagonal text on every page.', C: X.PdfWatermark , wide: true },
  { path: 'pdf-page-numbers', ico: '#', cat: 'PDF', title: 'Add Page Numbers to PDF', desc: 'Number every page, bottom centre.', C: X.PageNumbers , wide: true },
  { path: 'ocr-image-to-text', ico: '👁', cat: 'Image', title: 'Image to Text (OCR)', desc: 'Extract text from photos and scans in English, Hindi or Gujarati.', C: X.OcrTool },
  { path: 'passport-photo-maker', ico: '🪪', cat: 'Image', title: 'Passport Photo Maker + Print Sheet', desc: 'Crop to passport, visa or Aadhaar size and get a 4×6 print sheet.', C: Z.PassportPhoto, wide: true },
  { path: 'signature-maker', ico: '✍️', cat: 'Image', title: 'Signature Maker', desc: 'Draw your signature and save a transparent PNG.', C: Z.SignatureMaker },
  { path: 'invoice-generator', ico: '🧮', cat: 'Finance', title: 'GST Invoice Generator', desc: 'Create a clean PDF invoice with CGST/SGST in seconds.', C: X.InvoiceMaker },
  { path: 'number-to-words', ico: '💬', cat: 'Finance', title: 'Number to Words (Indian)', desc: 'Rupees in words using lakh and crore, for cheques and invoices.', C: X.NumberToWords },
  { path: 'remove-background', ico: '✨', cat: 'Image', title: 'AI Background Remover', desc: 'Remove the background from any photo, or swap it for white or blue.', C: BgRemover , wide: true },
  { path: 'organize-pdf', ico: '🗂', cat: 'PDF', title: 'Organize PDF Pages', desc: 'Reorder, rotate and delete pages with a visual preview.', C: X.OrganizePdf , wide: true },
  { path: 'sign-pdf', ico: '🖋', cat: 'PDF', title: 'Sign PDF', desc: 'Place your signature on any page, with live preview.', C: X.SignPdf , wide: true },
  { path: 'loan-prepayment-planner', ico: '🏦', cat: 'Finance', title: 'Loan Prepayment Planner', desc: 'See interest saved with extra payments, year-wise table and CSV export.', C: X.LoanPlanner },
  { path: 'text-diff', ico: '🔍', cat: 'Text & Dev', title: 'Text Compare (Diff)', desc: 'Find what changed between two versions of text.', C: X.TextDiff },
  { path: 'base64-url-encoder', ico: '🔣', cat: 'Text & Dev', title: 'Base64 & URL Encoder', desc: 'Encode or decode text safely, including Unicode.', C: X.Encoder },
  { path: 'income-tax-calculator', ico: '🧮', cat: 'Finance', title: 'Income Tax Calculator', desc: 'Compare old vs new regime for FY 2026-27 and see which saves more.', C: Y.IncomeTaxCalc, isNew: true },
  { path: 'fd-rd-calculator', ico: '🏦', cat: 'Finance', title: 'FD & RD Calculator', desc: 'Maturity value of fixed or recurring deposits with year-wise growth.', C: Y.FdRdCalc, isNew: true },
  { path: 'image-cropper', ico: '✂️', cat: 'Image', title: 'Image Crop & Rotate', desc: 'Crop to passport, square or any shape, rotate, flip and download.', C: Z.ImageCropper, isNew: true, wide: true },
  { path: 'date-calculator', ico: '📅', cat: 'Everyday', title: 'Date Calculator', desc: 'Days between two dates, working days, or add and subtract time.', C: Y.DateCalc, isNew: true },
  { path: 'csv-json-converter', ico: '🔁', cat: 'Text & Dev', title: 'CSV ⇄ JSON Converter', desc: 'Convert spreadsheets to JSON and back, with quoted-field support.', C: Y.CsvJson, isNew: true },
  { path: 'protect-pdf', ico: '🔒', cat: 'PDF', title: 'Protect PDF with Password', desc: 'Lock a PDF so it asks for a password to open. Verified before download.', C: W.ProtectPdf, isNew: true },
  { path: 'unlock-pdf', ico: '🔓', cat: 'PDF', title: 'Unlock PDF (Remove Password)', desc: 'Remove the password from a PDF you own, using the password you know.', C: W.UnlockPdf, isNew: true },
  { path: 'pdf-to-word', ico: '📝', cat: 'PDF', title: 'PDF to Word & Text', desc: 'Pull the text out of a PDF into an editable .docx or .txt file.', C: W.PdfToWord, isNew: true },
  { path: 'redact-pdf', ico: '⬛', cat: 'PDF', title: 'Redact PDF (Black Out Text)', desc: 'Permanently hide Aadhaar, PAN, phone numbers or anything you draw over.', C: W.RedactPdf, isNew: true, wide: true },
  { path: 'word-excel-to-pdf', ico: '📑', cat: 'PDF', title: 'Word & Excel to PDF', desc: 'Convert .docx, .xlsx and .csv files to PDF, including Hindi and Gujarati text.', C: W.OfficeToPdf, isNew: true },
  { path: 'pdf-metadata-editor', ico: '🏷', cat: 'PDF', title: 'PDF Metadata Editor & Remover', desc: 'Edit or wipe the title, author and software details hidden inside a PDF.', C: W.PdfMetadata, isNew: true },
  { path: 'compare-pdf', ico: '🆚', cat: 'PDF', title: 'Compare Two PDFs', desc: 'See exactly what changed between two versions, visually and word by word.', C: W.ComparePdf, isNew: true, wide: true },
  { path: 'batch-image-tools', ico: '🗃', cat: 'Image', title: 'Batch Image Resize, Convert & Compress', desc: 'Process up to 50 photos at once and download them all as one ZIP.', C: BatchImages, isNew: true , wide: true },
  { path: 'image-upscaler', ico: '🔍', cat: 'Image', title: 'Image Upscaler (2×–4×)', desc: 'Enlarge a small photo up to 4× with sharp, clean edges. Works offline.', C: ImageUpscaler, isNew: true , wide: true },
  { path: 'object-eraser', ico: '🩹', cat: 'Image', title: 'Object Eraser & Blemish Remover', desc: 'Paint over a spot, wire, dust or small object and it is filled in from around it.', C: ObjectEraser, isNew: true, wide: true },
  { path: 'photo-editor', ico: '🎨', cat: 'Image', title: 'Photo Editor (Filters, Text & Stickers)', desc: 'Brightness, contrast, filters, text and stickers, saved at full quality.', C: PhotoEditor, isNew: true, wide: true },
  { path: 'document-scanner', ico: '📷', cat: 'PDF', title: 'Document Scanner', desc: 'Photograph a page, straighten it, clean it up and save it as a PDF.', C: W.DocScanner, isNew: true, wide: true },
  { path: 'exif-remover', ico: '📍', cat: 'Image', title: 'Photo Privacy: EXIF Viewer & Location Remover', desc: 'See the GPS location and camera details hidden in your photos, and strip them without losing quality.', C: ExifRemover, isNew: true },
  { path: 'color-picker', ico: '🎯', cat: 'Image', title: 'Color Picker & Palette Extractor', desc: 'Click a photo to get HEX, RGB and HSL, and pull its main colours as CSS or JSON.', C: ColorPicker, isNew: true },
  { path: 'favicon-generator', ico: '🔖', cat: 'Image', title: 'Favicon & App Icon Generator', desc: 'Make favicon.ico, Apple and Android icons and a PWA manifest from a logo, letter or emoji.', C: FaviconGenerator, isNew: true },
  { path: 'exam-photo-signature', ico: '🪪', cat: 'Image', title: 'Exam Photo & Signature Resizer (SSC, UPSC, IBPS, GPSC, PAN)', desc: 'One-tap presets for exact pixels and KB limits of photo, signature, thumb and ID proofs.', C: ExamPhoto, isNew: true, wide: true },
  { path: 'aadhaar-masking', ico: '🛡', cat: 'PDF', title: 'Aadhaar Masking (Hide First 8 Digits)', desc: 'Cover the first 8 digits of your Aadhaar in a PDF or photo before sharing it. Nothing is uploaded.', C: AadhaarMask, isNew: true, wide: true },
  { path: 'pan-gstin-ifsc-validator', ico: '✅', cat: 'Finance', title: 'PAN, GSTIN & IFSC Validator', desc: 'Check the format and checksum of PAN, GSTIN, IFSC and Aadhaar numbers, one or hundreds at once.', C: IdValidator, isNew: true },
  { path: 'hra-calculator', ico: '🏘', cat: 'Finance', title: 'HRA Exemption Calculator', desc: 'See how much of your HRA is tax-free, with the three-limit working shown.', C: P.HraCalc, isNew: true },
  { path: 'gratuity-calculator', ico: '🎁', cat: 'Finance', title: 'Gratuity Calculator', desc: 'Gratuity for your years of service, with the 15/26 formula and the ₹20 lakh limit.', C: P.GratuityCalc, isNew: true },
  { path: 'epf-calculator', ico: '🏛', cat: 'Finance', title: 'EPF / PF Calculator', desc: 'Project your provident fund balance at retirement, with employer share and year-wise growth.', C: P.EpfCalc, isNew: true },
  { path: 'ctc-to-inhand-salary', ico: '💼', cat: 'Finance', title: 'CTC to In-Hand Salary Calculator', desc: 'Turn your annual CTC into monthly take-home pay, with PF, tax and a new vs old regime check.', C: FT.CtcCalc, isNew: true },
  { path: 'ppf-calculator', ico: '🏛', cat: 'Finance', title: 'PPF Calculator', desc: 'Maturity value of your Public Provident Fund with the current rate and year-wise growth.', C: FT.PpfCalc, isNew: true },
  { path: 'nps-calculator', ico: '🧓', cat: 'Finance', title: 'NPS Calculator', desc: 'Project your NPS corpus, the lump sum you can take and your monthly pension.', C: FT.NpsCalc, isNew: true },
  { path: 'ssy-calculator', ico: '👧', cat: 'Finance', title: 'Sukanya Samriddhi (SSY) Calculator', desc: 'Maturity amount of a Sukanya Samriddhi account for your daughter, year by year.', C: FT.SsyCalc, isNew: true },
  { path: 'mutual-fund-cagr', ico: '📊', cat: 'Finance', title: 'Mutual Fund CAGR & XIRR Calculator', desc: 'Find the real yearly return of a lump-sum investment (CAGR) or of a SIP (XIRR).', C: FT.MfCagrCalc, isNew: true },
  { path: 'step-up-sip-calculator', ico: '🪜', cat: 'Finance', title: 'Step-up SIP Calculator', desc: 'See how raising your SIP every year grows your wealth faster, in today\'s money too.', C: FT.StepUpSip, isNew: true },
  { path: 'swp-calculator', ico: '💧', cat: 'Finance', title: 'SWP Calculator', desc: 'Plan a monthly withdrawal from your investment and see how long it lasts.', C: FT.SwpCalc, isNew: true },
  { path: 'lumpsum-calculator', ico: '💰', cat: 'Finance', title: 'Lumpsum Calculator', desc: 'Future value of a one-time investment, with inflation-adjusted worth and doubling time.', C: FT.LumpsumCalc, isNew: true },
  { path: 'capital-gains-tax-calculator', ico: '🧾', cat: 'Finance', title: 'Capital Gains Tax Calculator', desc: 'Tax on selling shares, mutual funds, property or gold, with indexation compared for property.', C: FT.CapitalGainsCalc, isNew: true },
  { path: 'home-loan-eligibility', ico: '🏡', cat: 'Finance', title: 'Home Loan Eligibility Calculator', desc: 'How much home loan you can get from your income, with the bank loan-to-value limit.', C: FT.HomeLoanEligibility, isNew: true },
  { path: 'loan-comparison', ico: '⚖️', cat: 'Finance', title: 'Loan Comparison Calculator', desc: 'Compare up to three loan offers on EMI, interest and processing fee to find the cheapest.', C: FT.LoanCompare, isNew: true },
  { path: 'credit-card-interest', ico: '💳', cat: 'Finance', title: 'Credit Card Interest Calculator', desc: 'See what an unpaid balance really costs and how long minimum payments take to clear it.', C: FT.CreditCardCalc, isNew: true },
  { path: 'retirement-fire-planner', ico: '🔥', cat: 'Finance', title: 'Retirement & FIRE Planner', desc: 'How much you need to retire early, whether you are on track, and the SIP that gets you there.', C: FT.FireCalc, isNew: true },
  { path: 'currency-converter', ico: '💱', cat: 'Finance', title: 'Currency Converter', desc: 'Live exchange rates for rupee, dollar, euro, dirham and more than 150 other currencies.', C: FT.CurrencyConverter, isNew: true },
  { path: 'gold-silver-rates', ico: '🥇', cat: 'Finance', title: 'Gold & Silver Rates', desc: 'Today\'s indicative gold (24K, 22K, 18K) and silver price in rupees, with a jewellery value calculator.', C: FT.GoldSilverRates, isNew: true },
  { path: 'video-compressor', ico: '🗜', cat: 'Audio & Video', title: 'Video Compressor', desc: 'Make a video much smaller for WhatsApp, email or upload, right on your device.', C: M.VideoCompressor, isNew: true },
  { path: 'video-to-gif', ico: '🎞', cat: 'Audio & Video', title: 'Video to GIF', desc: 'Turn a short part of any video into a smooth, shareable GIF.', C: M.VideoToGif, isNew: true },
  { path: 'trim-video', ico: '✂️', cat: 'Audio & Video', title: 'Trim Video', desc: 'Cut a video to the part you want, with a live preview. Fast mode loses no quality.', C: M.TrimVideo, isNew: true },
  { path: 'extract-mp3', ico: '🎵', cat: 'Audio & Video', title: 'Extract MP3 from Video', desc: 'Save the sound of any video as an MP3 file.', C: M.ExtractMp3, isNew: true },
  { path: 'audio-converter', ico: '🔊', cat: 'Audio & Video', title: 'Audio Converter & Trimmer', desc: 'Convert between MP3, M4A, OGG, WAV and FLAC, and trim the start and end.', C: M.AudioConverter, isNew: true },
  { path: 'voice-recorder', ico: '🎙', cat: 'Audio & Video', title: 'Voice Recorder', desc: 'Record from your microphone, then save as is or convert to MP3 or WAV.', C: M.VoiceRecorder, isNew: true },
];
const KW = {
  'protect-pdf': 'password encrypt secure lock safe', 'unlock-pdf': 'password remove decrypt open restrictions', 'pdf-to-word': 'docx doc convert text extract editable copy',
  'redact-pdf': 'black out blackout hide mask censor aadhaar pan sensitive privacy remove text', 'word-excel-to-pdf': 'docx xlsx xls csv doc excel convert office',
  'pdf-metadata-editor': 'properties author title privacy exif info strip clean', 'compare-pdf': 'difference diff changes versions check', 'document-scanner': 'scan camera photo camscanner crop straighten perspective',
  'pdf-studio': 'edit organise organize reorder rearrange merge combine delete remove pages rotate watermark number page numbers extract duplicate blank jpg zip all in one editor advanced',
  'compress-pdf': 'reduce shrink pdf size kb mb smaller', 'image-resizer': 'photo signature exam form kb pixels reduce size upload', 'passport-photo-maker': 'visa aadhaar id photo print',
  'income-tax-calculator': 'itr tax slab old new regime salary 87a', 'emi-calculator': 'loan home car interest', 'fd-rd-calculator': 'fixed deposit recurring deposit bank interest maturity',
  'invoice-generator': 'bill gst billing', 'image-converter': 'jpg png webp compress', 'image-cropper': 'crop rotate flip resize square photo', 'remove-background': 'bg transparent white blue',
  'batch-image-tools': 'bulk multiple many photos images resize convert compress zip webp jpg png shrink reduce size', 'image-upscaler': 'enlarge increase resolution bigger hd sharpen blurry zoom upscale enhance',
  'object-eraser': 'remove erase object blemish pimple spot dust wire text watermark clean retouch heal inpaint', 'photo-editor': 'edit brightness contrast filter sepia black white text caption sticker emoji meme saturation sharpen retouch',
  'exif-remover': 'exif gps location metadata privacy strip remove geotag camera hidden data safe share', 'color-picker': 'colour eyedropper hex rgb hsl palette extract dominant swatch contrast',
  'favicon-generator': 'favicon ico app icon apple touch pwa manifest android logo website',
  'video-compressor': 'reduce shrink mp4 mov size whatsapp mb smaller compress movie', 'video-to-gif': 'gif animated clip mp4 convert meme', 'trim-video': 'cut clip crop split video shorten mp4',
  'extract-mp3': 'audio sound music mp4 convert song rip', 'audio-converter': 'mp3 wav m4a ogg flac aac convert cut trim ringtone', 'voice-recorder': 'microphone record audio voice memo mic',
  'exam-photo-signature': 'ssc upsc ibps gpsc pan aadhaar dob photo signature thumb declaration kb pixels size form upload ojas bank railway resize reduce',
  'aadhaar-masking': 'aadhar uidai mask masked hide blur redact first 8 digits eaadhaar privacy kyc share xxxx', 'pan-gstin-ifsc-validator': 'pan gst gstin ifsc aadhar aadhaar verify check valid number format bank branch checksum bulk',
  'hra-calculator': 'house rent allowance rent receipt tax exemption 10(13A) salary metro', 'gratuity-calculator': 'retirement service years 15/26 employer payment of gratuity act', 'epf-calculator': 'pf provident fund epfo employee contribution eps vpf retirement corpus balance interest',
  'ctc-to-inhand-salary': 'salary take home net pay in hand monthly ctc gross pf deduction payslip offer letter tax regime',
  'ppf-calculator': 'public provident fund 15 year tax free 80c post office small savings maturity',
  'nps-calculator': 'national pension system retirement annuity pension 80ccd tier 1 corpus',
  'ssy-calculator': 'sukanya samriddhi yojana girl child daughter savings scheme post office maturity',
  'mutual-fund-cagr': 'cagr xirr returns sip return annualised growth rate compound investment performance',
  'step-up-sip-calculator': 'top up sip increase yearly mutual fund investment growth wealth',
  'swp-calculator': 'systematic withdrawal plan monthly income retirement mutual fund corpus',
  'lumpsum-calculator': 'one time investment mutual fund fd growth compound future value',
  'capital-gains-tax-calculator': 'ltcg stcg shares stock mutual fund property real estate gold indexation tax sale profit equity debt',
  'home-loan-eligibility': 'housing loan how much loan can i get income foir ltv borrow mortgage',
  'loan-comparison': 'compare emi bank offers interest rate processing fee home car personal loan cheapest',
  'credit-card-interest': 'credit card outstanding minimum due revolving finance charges late payment debt',
  'retirement-fire-planner': 'fire financial independence retire early corpus retirement planning savings expenses inflation',
  'currency-converter': 'forex exchange rate dollar usd euro pound dirham aed rupee inr convert foreign money',
  'gold-silver-rates': 'gold price silver rate today 24k 22k 18k per gram 10 gram jewellery tola bullion',
  'ocr-image-to-text': 'extract scan hindi gujarati text', 'sign-pdf': 'esign signature', 'date-calculator': 'days between working days add subtract weeks', 'csv-json-converter': 'excel spreadsheet table convert',
};
const hay = t => (t.title + ' ' + t.desc + ' ' + t.cat + ' ' + (KW[t.path] || '')).toLowerCase();
const search = q => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return TOOLS.map(t => { const h = hay(t); if (!w.every(x => h.includes(x))) return null; return [t, w.reduce((s, x) => s + (t.title.toLowerCase().startsWith(x) ? 3 : t.title.toLowerCase().includes(x) ? 2 : 1), 0)]; }).filter(Boolean).sort((a, b) => b[1] - a[1]).map(x => x[0]); };
const CAT = { PDF: '#0e7c7b', Image: '#c2680a', Finance: '#3b5bdb', Everyday: '#be123c', 'Text & Dev': '#6d28d9', 'Audio & Video': '#15803d' };
const META = {
  PDF: { ico: '📄', tag: 'Merge, compress, sign and more' },
  Image: { ico: '🖼', tag: 'Resize, convert and clean up' },
  Finance: { ico: '₹', tag: 'Calculators and invoices' },
  Everyday: { ico: '✨', tag: 'Quick daily helpers' },
  'Text & Dev': { ico: '⌨', tag: 'Text and developer utilities' },
  'Audio & Video': { ico: '🎬', tag: 'Compress, trim and convert media' },
};
const CATS = ['All', ...Object.keys(CAT)];
const ls = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || d); } catch { return JSON.parse(d); } };
const by = p => TOOLS.find(t => t.path === p);
const FEATURED = ['compress-pdf', 'image-resizer', 'passport-photo-maker', 'merge-pdf', 'income-tax-calculator', 'emi-calculator'];
const PLACEHOLDERS = ['compress pdf to 200 kb', 'resize photo for exam form', 'income tax old vs new', 'merge pdf files', 'make a gst invoice', 'passport size photo', 'fd maturity amount', 'ctc to in hand salary', 'gold rate today'];
const STEPS = {
  PDF: ['Add your PDF', 'Choose your options', 'Download the result'], Image: ['Add your photo', 'Adjust the settings', 'Download the result'],
  Finance: ['Enter your numbers', 'See results instantly', 'Tweak and compare'], Everyday: ['Enter your details', 'Get the answer instantly', 'Copy or save it'], 'Text & Dev': ['Paste or type', 'Result updates instantly', 'Copy or download'], 'Audio & Video': ['Add your video or audio', 'Choose your options', 'Download the result'],
};
const QUICK = [['Photo & signature for exam forms', 'exam-photo-signature'], ['Edit and merge PDF pages', 'pdf-studio'], ['Compress a PDF to 200 KB', 'compress-pdf'], ['Resize a photo for an exam form', 'image-resizer'], ['Make a passport photo', 'passport-photo-maker'], ['Sign a PDF', 'sign-pdf'], ['Plan a loan prepayment', 'loan-prepayment-planner'], ['CTC to in-hand salary', 'ctc-to-inhand-salary'], ['Capital gains tax', 'capital-gains-tax-calculator']];
const POPULAR_FOOT = ['compress-pdf', 'image-resizer', 'passport-photo-maker', 'invoice-generator', 'emi-calculator', 'remove-background'];
function useFavs() { const [f, setF] = useState(() => ls('favs', '[]')); const tog = p => { const n = f.includes(p) ? f.filter(x => x !== p) : [...f, p]; setF(n); toast(f.includes(p) ? 'Removed from your tools' : 'Saved to your tools ★'); try { localStorage.setItem('favs', JSON.stringify(n)); } catch { /* ignore */ } }; return [f, tog]; }

function Star({ t, favs, tog }) {
  const on = favs.includes(t.path);
  return <button className={'star' + (on ? ' on' : '')} aria-label={on ? `Remove ${t.title} from saved tools` : `Save ${t.title}`} aria-pressed={on} onClick={() => tog(t.path)}>★</button>;
}

/* One tool = one roomy card: icon, name, two-line description */
function Card({ t, favs, tog }) {
  return <div className="tc" style={{ '--c': CAT[t.cat] }}>
    <Link to={`/${t.path}`}><span className="ic">{t.ico}</span>
      <span className="tx"><b>{t.title}{t.isNew && <span className="new">NEW</span>}</b><span className="d">{t.desc}</span></span></Link>
    <Star t={t} favs={favs} tog={tog} />
  </div>;
}

const POPULAR = ['compress-pdf', 'image-resizer', 'exam-photo-signature', 'merge-pdf', 'passport-photo-maker', 'income-tax-calculator'];
const RECENT = ['pdf-studio', 'ctc-to-inhand-salary', 'capital-gains-tax-calculator', 'aadhaar-masking', 'object-eraser', 'video-compressor'];

/* Big categories are split into small named groups so nobody faces a wall of 28 tools */
const GROUPS = {
  PDF: [
    ['Organise pages', ['pdf-studio', 'merge-pdf', 'split-pdf', 'organize-pdf', 'rotate-pdf', 'pdf-page-numbers']],
    ['Convert', ['image-to-pdf', 'pdf-to-jpg', 'pdf-to-word', 'word-excel-to-pdf', 'document-scanner']],
    ['Shrink, sign and edit', ['compress-pdf', 'sign-pdf', 'pdf-watermark', 'compare-pdf', 'pdf-metadata-editor']],
    ['Protect and hide', ['protect-pdf', 'unlock-pdf', 'redact-pdf', 'aadhaar-masking']],
  ],
  Image: [
    ['For forms and exams', ['image-resizer', 'exam-photo-signature', 'passport-photo-maker', 'signature-maker']],
    ['Edit and enhance', ['image-cropper', 'photo-editor', 'object-eraser', 'image-upscaler', 'remove-background']],
    ['Convert and compress', ['image-converter', 'batch-image-tools', 'favicon-generator']],
    ['Read and protect', ['ocr-image-to-text', 'color-picker', 'exif-remover']],
  ],
  Finance: [
    ['Tax and salary', ['income-tax-calculator', 'ctc-to-inhand-salary', 'hra-calculator', 'gratuity-calculator', 'capital-gains-tax-calculator', 'epf-calculator']],
    ['Invest and save', ['sip-calculator', 'step-up-sip-calculator', 'lumpsum-calculator', 'swp-calculator', 'mutual-fund-cagr', 'fd-rd-calculator', 'ppf-calculator', 'nps-calculator', 'ssy-calculator', 'retirement-fire-planner']],
    ['Loans and cards', ['emi-calculator', 'loan-prepayment-planner', 'loan-comparison', 'home-loan-eligibility', 'credit-card-interest']],
    ['Billing and money tools', ['gst-calculator', 'invoice-generator', 'percentage-calculator', 'number-to-words', 'pan-gstin-ifsc-validator', 'currency-converter', 'gold-silver-rates']],
  ],
};
const groupsFor = cat => {
  const all = TOOLS.filter(t => t.cat === cat), g = GROUPS[cat];
  if (!g) return [[null, all]];
  const used = new Set(), out = g.map(([label, ps]) => [label, ps.map(by).filter(t => t && t.cat === cat)]);
  out.forEach(([, l]) => l.forEach(t => used.add(t.path)));
  const rest = all.filter(t => !used.has(t.path));
  if (rest.length) out.push(['More', rest]);
  return out.filter(([, l]) => l.length);
};

function Home({ q, setQ, searchRef }) {
  const [sp, setSp] = useSearchParams(), [favs, tog] = useFavs();
  useEffect(() => { view('home'); }, []);
  useSeo({ title: `${SITE.name} – Free PDF, photo and finance tools that run on your device`, description: `${TOOLS.length} free online tools: compress PDF to a size, resize photos for exam forms, passport photos, income tax, EMI, SIP and more. Files never leave your device.`, path: '/', jsonLd: homeJsonLd(SITE.url || location.origin, SITE.tagline) });
  const cat = CATS.includes(sp.get('c')) ? sp.get('c') : 'All';
  const setCat = c => { setCf(''); setQ(''); c === 'All' ? setSp({}) : setSp({ c }); };
  const [ph, setPh] = useState(0), [cf, setCf] = useState('');
  useEffect(() => { const id = setInterval(() => setPh(p => (p + 1) % PLACEHOLDERS.length), 2600); return () => clearInterval(id); }, []);
  const found = q ? search(q) : [];
  const mine = [...favs.map(by), ...ls('recent', '[]').filter(p => !favs.includes(p)).map(by)].filter(Boolean).slice(0, 3);
  const cd = { favs, tog };
  const cfw = cf.toLowerCase().split(/\s+/).filter(Boolean);
  const match = t => !cfw.length || cfw.every(w => hay(t).includes(w));
  const cards = list => <div className="cards">{list.map(t => <Card key={t.path} t={t} {...cd} />)}</div>;
  return (<div className="shell">
    <aside className="side" aria-label="Tool categories">
      <button className={'sitem' + (cat === 'All' && !q ? ' on' : '')} style={{ '--c': '#0e3b3a' }} onClick={() => setCat('All')}>
        <span className="si" aria-hidden="true">▦</span><span className="sn">All tools</span><small>{TOOLS.length}</small></button>
      <div className="sdiv" />
      {Object.keys(CAT).map(c => <button key={c} className={'sitem' + (cat === c && !q ? ' on' : '')} style={{ '--c': CAT[c] }} onClick={() => setCat(c)}>
        <span className="si" aria-hidden="true">{META[c].ico}</span><span className="sn">{c}</span><small>{TOOLS.filter(t => t.cat === c).length}</small></button>)}
      <div className="sprivacy"><b>🔒 100% on-device</b><span>Your files never leave this browser tab.</span></div>
    </aside>

    <div className="mainc">
      {cat === 'All' && <section className="banner">
        <h1>Do it on your device.<br />Nothing gets uploaded.</h1>
        <p>{TOOLS.length} free tools for PDFs, photos, money and text. No sign-up.</p>
        <label className="bigsearch"><span className="sr">Search tools</span><span className="mag" aria-hidden="true">⌕</span><input ref={searchRef} value={q} onChange={e => setQ(e.target.value)} placeholder={`What do you need to do? e.g. ${PLACEHOLDERS[ph]}`} autoComplete="off" /><kbd>/</kbd></label>
        <div className="quick" aria-label="Popular jobs">{QUICK.slice(0, 4).map(([l, p]) => <Link key={p} to={`/${p}`}>{l}</Link>)}</div>
      </section>}

      {q ? <section className="blk"><div className="sh"><h2>{found.length} result{found.length === 1 ? '' : 's'} for “{q}”</h2></div>
        {cards(found)}
        {!found.length && <p className="muted">No tool matches “{q}”. Try “pdf”, “photo” or “loan”, or <Link to="/contact">request a tool</Link>.</p>}</section>

      : cat === 'All' ? <>
        {mine.length > 0 && <section className="blk"><div className="sh"><h2>{favs.length ? 'Your tools' : 'Pick up where you left off'}</h2></div>{cards(mine)}</section>}
        <section className="blk"><div className="sh"><h2>Popular tools</h2><span className="muted">What most people come here for</span></div>{cards(POPULAR.map(by).filter(Boolean))}</section>
        <AdSlot slot="home" />
        <section className="blk"><div className="sh"><h2>Recently added</h2><span className="muted">Fresh tools, free like the rest</span></div>{cards(RECENT.map(by).filter(Boolean))}</section>
        <Link to="/contact" className="cta2"><div><b>Missing a tool?</b><span>Tell us what you need and we’ll build it.</span></div><em>Request a tool →</em></Link>
      </>

      : <section className="blk catpage" style={{ '--c': CAT[cat] }}>
        <div className="cphead"><span className="cbi" aria-hidden="true">{META[cat].ico}</span><div><h1>{cat}</h1><p>{META[cat].tag} · {TOOLS.filter(t => t.cat === cat).length} tools</p></div>
          <label className="cfind"><span className="sr">Filter {cat} tools</span><span aria-hidden="true">⌕</span><input value={cf} onChange={e => setCf(e.target.value)} placeholder={`Filter ${cat} tools`} autoComplete="off" /></label></div>
        {groupsFor(cat).map(([label, list]) => { const l = list.filter(match); return l.length ? <div key={label || 'all'} className="grp">
          {label && <h3 className="gh">{label}<small>{l.length}</small></h3>}{cards(l)}</div> : null; })}
        {!TOOLS.some(t => t.cat === cat && match(t)) && <p className="muted">No {cat} tool matches “{cf}”.</p>}
      </section>}
    </div>
  </div>);
}

function ToolPage({ t }) {
  const [favs, tog] = useFavs();
  useSeo({ title: pageTitle(t), description: metaDesc(t), path: '/' + t.path, jsonLd: toolJsonLd(t, SITE.url || location.origin) });
  useEffect(() => { view(t.path); }, [t.path]);
  useEffect(() => { try { localStorage.setItem('recent', JSON.stringify([t.path, ...ls('recent', '[]').filter(x => x !== t.path)].slice(0, 8))); } catch { /* ignore */ } window.scrollTo(0, 0); }, [t]);
  const related = TOOLS.filter(x => x.cat === t.cat && x.path !== t.path).slice(0, 4);
  return (<div className="toolpage" style={{ '--c': CAT[t.cat] }}>
    <div className="crumb"><Link to="/">All tools</Link> / <Link to={`/?c=${encodeURIComponent(t.cat)}`}>{t.cat}</Link></div>
    <div className="thead"><div><h1>{t.title}{t.isNew && <span className="new lg">NEW</span>}</h1><p>{t.desc}</p></div>
      <div className="tact">{t.guide && <Link className="savebtn" to={t.guide} style={{ textDecoration: 'none' }}>📖 How it works</Link>}<button className="savebtn" onClick={async () => { try { await navigator.clipboard.writeText(location.href); toast('Link copied'); } catch { toast('Copy the address from your browser bar'); } }}>🔗 Share</button>
        <button className={'savebtn' + (favs.includes(t.path) ? ' on' : '')} onClick={() => tog(t.path)}>{favs.includes(t.path) ? '★ Saved' : '☆ Save tool'}</button></div></div>
    <ol className="steps" aria-label="How it works">{(STEPS[t.cat] || STEPS.PDF).map((s, i) => <li key={s}><span>{i + 1}</span>{s}</li>)}</ol>
    <div className={'layout' + (t.wide ? ' one' : '')}>
      <div className="work"><ErrorBoundary key={t.path}><Suspense fallback={<p className="muted loading"><span className="spin" />Loading tool…</p>}><t.C /></Suspense></ErrorBoundary>
        <AffiliateBox tool={t} /><ToolInfo t={t} ad={<AdSlot key={t.path + 'i'} slot="inline" />} /><Feedback /></div>
      <aside>{!t.wide && <AdSlot key={t.path + 's'} slot="side" className="side" />}<div className="note"><b>Private by design</b><p>This tool runs in your browser. Your files are never uploaded to a server.</p></div>
        {related.length > 0 && <div className="note"><b>More {t.cat} tools</b>{related.map(x => <Link key={x.path} to={`/${x.path}`}>{x.title}</Link>)}</div>}</aside>
    </div></div>);
}

function Brand() { return <><img className="mark" src={import.meta.env.BASE_URL + 'logo.svg'} alt="" width="32" height="32" />{SITE.name}</>; }

function Footer() {
  const soc = [['website', 'Website', '🌐'], ['linkedin', 'LinkedIn', 'in'], ['github', 'GitHub', '⌥']].filter(([k]) => SITE.links[k]);
  return (<footer className="foot">
    <div className="fin">
      <div className="fbrand">
        <Link to="/" className="logo flogo"><Brand /></Link>
        <p>{SITE.tagline}</p>
        <div className="badges"><span>🔒 100% on-device</span><span>⚡ No sign-up</span><span>🆓 Free to use</span></div>
      </div>
      <nav aria-label="Tool categories"><h4>Tools</h4>{Object.keys(CAT).map(c => <Link key={c} to={`/?c=${encodeURIComponent(c)}`}>{c}</Link>)}</nav>
      <nav aria-label="Popular tools"><h4>Popular</h4>{POPULAR_FOOT.map(by).map(t => <Link key={t.path} to={`/${t.path}`}>{t.title.replace(' + Print Sheet', '').replace(' to Size', '')}</Link>)}</nav>
      <nav aria-label="Company"><h4>Company</h4><Link to="/about">About</Link><Link to="/privacy">Privacy Policy</Link><Link to="/terms">Terms of Use</Link><Link to="/contact">Contact</Link>{ADS.client && <button className="footlink" onClick={openConsent}>Ad choices</button>}
        {SITE.email && <a href={`mailto:${SITE.email}`}>{SITE.email}</a>}</nav>
    </div>
    <div className="fmaker">
      <div className="me"><span className="av" aria-hidden="true">HS</span>
        <div><small>Designed &amp; built by</small><b>{SITE.author}</b><small>Full-stack developer · Made in India</small></div></div>
      {soc.length > 0 && <div className="soc">{soc.map(([k, l, i]) => <a key={k} href={SITE.links[k]} target="_blank" rel="noopener noreferrer" aria-label={`${SITE.author} on ${l}`} title={l}>{i}</a>)}</div>}
    </div>
    <div className="fbar">
      <span>© {SITE.year} {SITE.name}. All rights reserved.</span>
      <span>Crafted with <i aria-label="love">♥</i> by <b>{SITE.author}</b></span>
      <button className="totop" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>Back to top ↑</button>
    </div>
  </footer>);
}

function Palette({ open, onClose }) {
  const [q, setQ] = useState(''), [i, setI] = useState(0), nav = useNavigate(), ref = useRef();
  useEffect(() => { if (open) { setQ(''); setI(0); setTimeout(() => ref.current?.focus(), 30); } }, [open]);
  if (!open) return null;
  const recent = ls('recent', '[]').map(by).filter(Boolean).slice(0, 4);
  const list = q ? search(q).slice(0, 8) : [...recent, ...FEATURED.map(by).filter(t => !recent.includes(t))].slice(0, 8);
  const go = t => { if (t) { nav('/' + t.path); onClose(); } };
  const key = e => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') { e.preventDefault(); setI(x => Math.min(list.length - 1, x + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setI(x => Math.max(0, x - 1)); }
    else if (e.key === 'Enter') go(list[i]);
  };
  return (<div className="pal-ov" onMouseDown={onClose}>
    <div className="pal" role="dialog" aria-modal="true" aria-label="Search tools" onMouseDown={e => e.stopPropagation()}>
      <div className="pal-in"><span aria-hidden="true">⌕</span><input ref={ref} autoFocus value={q} onChange={e => { setQ(e.target.value); setI(0); }} onKeyDown={key} placeholder={`Search ${TOOLS.length} tools… try “tax”, “resize”, “merge”`} role="combobox" aria-expanded="true" aria-controls="pal-list" /><kbd>Esc</kbd></div>
      <ul id="pal-list" role="listbox">
        {!q && <li className="pal-h" role="presentation">{recent.length ? 'Recent and popular' : 'Popular'}</li>}
        {list.map((t, n) => <li key={t.path} role="option" aria-selected={n === i} className={n === i ? 'on' : ''} style={{ '--c': CAT[t.cat] }} onMouseEnter={() => setI(n)} onClick={() => go(t)}>
          <span className="ic">{t.ico}</span><span className="pt"><b>{t.title}</b><small>{t.desc}</small></span><em>{t.cat}</em></li>)}
        {q && !list.length && <li className="pal-h" role="presentation">No match. Try a simpler word like “pdf” or “photo”.</li>}
      </ul>
      <div className="pal-f"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span></div>
    </div></div>);
}

function Toaster() {
  const [list, setList] = useState([]);
  useEffect(() => { const h = e => { const id = Date.now() + Math.random(); setList(l => [...l.slice(-2), { id, m: e.detail }]); setTimeout(() => setList(l => l.filter(x => x.id !== id)), 2400); }; addEventListener('toast', h); return () => removeEventListener('toast', h); }, []);
  return <div className="toasts" role="status" aria-live="polite">{list.map(t => <div key={t.id} className="toast">{t.m}</div>)}</div>;
}

export default function App() {
  const [q, setQ] = useState(''), [pal, setPal] = useState(false), [dark, setDark] = useState(() => { try { return localStorage.getItem('theme') === 'dark'; } catch { return false; } }), loc = useLocation(), ref = useRef();
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch { /* ignore */ } }, [dark]);
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname, loc.search]);
  /* Pages without their own SEO (guide, 404) must not keep the previous page's canonical link or structured data */
  useEffect(() => { if (loc.pathname === '/' || TOOLS.some(t => '/' + t.path === loc.pathname) || ['/about', '/privacy', '/terms', '/contact'].includes(loc.pathname)) return; document.getElementById('ld-json')?.remove(); const l = document.head.querySelector('link[rel="canonical"]'); if (l) l.href = (SITE.url || location.origin) + loc.pathname; }, [loc.pathname]);
  useEffect(() => { setPal(false); }, [loc.pathname]);
  useEffect(() => {
    const k = e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPal(p => !p); }
      else if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); if (loc.pathname === '/' && ref.current) ref.current.focus(); else setPal(true); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [loc]);
  return (<>
    <a href="#main" className="skip">Skip to content</a>
    <header id="top"><Link to="/" className="logo" onClick={() => setQ('')}><Brand /></Link>
      <nav className="hnav" aria-label="Main"><Link to="/">Tools</Link><Link to="/about">About</Link><Link to="/contact">Contact</Link></nav>
      <button className="palbtn" onClick={() => setPal(true)} aria-label="Search tools"><span aria-hidden="true">⌕</span><span className="pl">Search tools</span><kbd>{mac ? '⌘K' : 'Ctrl K'}</kbd></button>
      <button className="theme" aria-label="Toggle dark mode" onClick={() => setDark(!dark)}>{dark ? '☀ Light' : '☾ Dark'}</button></header>
    <Palette open={pal} onClose={() => setPal(false)} /><Toaster /><ConsentBanner />
    <main id="main"><Routes><Route path="/" element={<Home q={q} setQ={setQ} searchRef={ref} />} />
      {TOOLS.map(t => <Route key={t.path} path={`/${t.path}`} element={<ToolPage t={t} />} />)}
      <Route path="/admin" element={<Suspense fallback={<p className="muted loading"><span className="spin" />Loading…</p>}><Admin tools={TOOLS} /></Suspense>} />
      <Route path="/pdf-studio-guide" element={<Suspense fallback={<p className="muted loading"><span className="spin" />Loading…</p>}><PdfStudioGuide /></Suspense>} />
      <Route path="/about" element={<About count={TOOLS.length} />} /><Route path="/privacy" element={<Privacy />} /><Route path="/terms" element={<Terms />} /><Route path="/contact" element={<Contact />} />
      <Route path="*" element={<section className="doc"><h1>Page not found</h1><p className="lead">That page doesn’t exist. <Link to="/">Browse all tools</Link>.</p></section>} /></Routes></main>
    <Footer />
  </>);
}
