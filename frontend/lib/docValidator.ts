export interface DocValidationResult {
  valid: boolean;
  error?: string;
  extractedPan?: string;
  extractedIfsc?: string;
}

const VALID_PAN_ENTITY_CHARS = new Set(['P', 'C', 'H', 'F', 'A', 'T', 'B', 'L', 'J', 'G']);

const PAN_KEYWORDS = [
  'INCOME TAX',
  'INCOMETAX',
  'TAX DEP',
  'DEPARTMENT',
  'PERMANENT ACCOUNT',
  'ACCOUNT NUMBER',
  'GOVT',
  'GOVERNMENT',
  'INDIA',
  'DIGILOCKER',
  'VERIFICATION RECORD',
  'NSDL',
  'UTIITSL',
  'E-PAN',
  'PAN CARD',
  'FATHER',
  'SIGNATURE',
];

const CHEQUE_KEYWORDS = [
  'IFSC',
  'RUPEES',
  'OR BEARER',
  'PAY',
  'CHEQUE',
  'CANCELLED',
  'BANK',
  'A/C',
  'ACCOUNT',
  'BRANCH',
  'VALID FOR',
  'MICR',
];

const STRICT_PAN_REGEX = /\b[A-Z]{5}[0-9]{4}[A-Z]\b/g;
const IFSC_REGEX = /\b[A-Z]{4}0[A-Z0-9]{6}\b/g;

function normalizeText(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Repairs common Tesseract OCR character confusions in a 10-char PAN candidate:
 * positions 0-4 & 9 must be letters (A-Z), positions 5-8 must be digits (0-9).
 */
function repairPanCandidate(token: string): string | null {
  const clean = token.replace(/[^A-Z0-9]/g, '');
  if (clean.length !== 10) return null;

  const toLetter: Record<string, string> = {
    '0': 'O',
    '1': 'I',
    '2': 'Z',
    '5': 'S',
    '6': 'G',
    '8': 'B',
  };
  const toDigit: Record<string, string> = {
    O: '0',
    Q: '0',
    D: '0',
    I: '1',
    L: '1',
    Z: '2',
    S: '5',
    G: '6',
    B: '8',
  };

  let out = '';
  for (let i = 0; i < 10; i += 1) {
    const ch = clean[i];
    if (i < 5 || i === 9) {
      const mapped = /[A-Z]/.test(ch) ? ch : toLetter[ch] || '';
      if (!mapped) return null;
      out += mapped;
    } else {
      const mapped = /[0-9]/.test(ch) ? ch : toDigit[ch] || '';
      if (!mapped) return null;
      out += mapped;
    }
  }

  if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(out)) return null;
  if (!VALID_PAN_ENTITY_CHARS.has(out[3])) return null;
  return out;
}

/**
 * Extracts valid 10-character Indian PAN numbers from OCR text, including
 * repairing common OCR confusions (O/0, I/1, S/5, B/8) and split tokens.
 */
export function extractPanCandidates(rawText: string): string[] {
  const text = normalizeText(rawText);
  const found = new Set<string>();

  // 1. Direct strict matches
  const direct = text.match(STRICT_PAN_REGEX) || [];
  for (const m of direct) {
    if (VALID_PAN_ENTITY_CHARS.has(m[3])) found.add(m);
  }

  // 2. Single 10-char alphanumeric tokens with OCR repair (only if >= 2 digits in pos 5..8)
  const words = text.split(/[^A-Z0-9]+/).filter(Boolean);
  for (const w of words) {
    if (w.length === 10) {
      const digitCount = (w.slice(5, 9).match(/[0-9]/g) || []).length;
      if (digitCount >= 2) {
        const repaired = repairPanCandidate(w);
        if (repaired) found.add(repaired);
      }
    }
  }

  // 3. Adjacent tokens split by a stray OCR space (e.g. "ABCPM 1234F")
  for (let i = 0; i < words.length - 1; i += 1) {
    const combined = words[i] + words[i + 1];
    if (combined.length === 10) {
      const digitCount = (combined.slice(5, 9).match(/[0-9]/g) || []).length;
      if (digitCount >= 3) {
        const repaired = repairPanCandidate(combined);
        if (repaired) found.add(repaired);
      }
    }
  }

  return Array.from(found);
}

/**
 * Pure validator for OCR/PDF text extracted from an uploaded PAN card
 * (supports physical PAN photos, e-PAN PDFs, and DigiLocker PAN cards).
 */
export function validatePanOcrText(rawText: string, expectedPan?: string): DocValidationResult {
  const text = normalizeText(rawText);
  if (!text || text.length < 8) {
    return {
      valid: false,
      error:
        'Could not read text from this file. Please upload a clear, well-lit JPG/PNG photo or DigiLocker PAN card.',
    };
  }

  const normalizedExpected = (expectedPan || '').trim().toUpperCase();
  const hasValidExpectedPan = /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(normalizedExpected);

  const hasPanKeyword = PAN_KEYWORDS.some((kw) => text.includes(kw));
  const validPans = extractPanCandidates(text);

  // If the exact entered PAN appears in the document (even with glare on the blue header), accept!
  if (hasValidExpectedPan && validPans.includes(normalizedExpected)) {
    return { valid: true, extractedPan: normalizedExpected };
  }

  if (!hasPanKeyword && validPans.length === 0) {
    return {
      valid: false,
      error:
        'This file does not appear to be an Indian PAN card. Please upload a clear PAN card photo or DigiLocker PAN.',
    };
  }

  if (validPans.length === 0) {
    return {
      valid: false,
      error:
        'PAN card detected, but the 10-character PAN number could not be read clearly. Please upload a sharper, closer photo (avoid glare).',
    };
  }

  if (!hasPanKeyword) {
    return {
      valid: false,
      error:
        'Could not confirm official PAN / DigiLocker card details. Please upload the full PAN card image (not just text).',
    };
  }

  if (hasValidExpectedPan && !validPans.includes(normalizedExpected)) {
    return {
      valid: false,
      error: `PAN mismatch: Uploaded PAN card shows ${validPans[0]}, which does not match entered PAN ${normalizedExpected}.`,
    };
  }

  return { valid: true, extractedPan: validPans[0] };
}

/**
 * Pure validator for OCR/PDF text extracted from an uploaded cancelled cheque.
 */
export function validateChequeOcrText(rawText: string, expectedIfsc?: string): DocValidationResult {
  const text = normalizeText(rawText);
  if (!text || text.length < 8) {
    return {
      valid: false,
      error:
        'Could not read text from this file. Please upload a clear JPG/PNG photo of your cancelled cheque.',
    };
  }

  const matchedKeywords = CHEQUE_KEYWORDS.filter((kw) => text.includes(kw));
  const ifscMatches = Array.from(new Set(text.match(IFSC_REGEX) || []));

  if (matchedKeywords.length < 2 && !(matchedKeywords.length >= 1 && ifscMatches.length > 0)) {
    return {
      valid: false,
      error:
        'This file does not appear to be a bank cheque (missing bank/cheque/IFSC details). Please upload a clear cancelled cheque.',
    };
  }

  const normalizedExpected = (expectedIfsc || '').trim().toUpperCase();
  if (
    normalizedExpected &&
    /^[A-Z]{4}0[A-Z0-9]{6}$/.test(normalizedExpected) &&
    ifscMatches.length > 0 &&
    !ifscMatches.includes(normalizedExpected)
  ) {
    return {
      valid: false,
      error: `IFSC mismatch: Uploaded cheque shows ${ifscMatches[0]}, which does not match entered IFSC ${normalizedExpected}.`,
    };
  }

  return { valid: true, extractedIfsc: ifscMatches[0] };
}

function bytesToLatin1(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const c = bytes[i];
    out += c >= 32 && c <= 126 ? String.fromCharCode(c) : ' ';
  }
  return out;
}

/**
 * Decompresses FlateDecode (zlib) streams inside DigiLocker / e-PAN PDFs using
 * the browser's built-in DecompressionStream API (zero extra dependencies).
 */
async function decompressPdfFlateStreams(bytes: Uint8Array): Promise<string> {
  if (typeof DecompressionStream === 'undefined') return '';

  const chunks: string[] = [];
  // Scan for zlib headers (0x78 0x9C, 0x78 0x01, 0x78 0xDA) right after "stream"
  for (let i = 0; i < bytes.length - 10; i += 1) {
    if (
      bytes[i] === 0x78 &&
      (bytes[i + 1] === 0x9c || bytes[i + 1] === 0x01 || bytes[i + 1] === 0xda)
    ) {
      // Find "endstream" within next 150 KB
      const maxEnd = Math.min(bytes.length, i + 150_000);
      let endIdx = -1;
      for (let j = i + 2; j < maxEnd - 9; j += 1) {
        if (
          bytes[j] === 0x65 && // e
          bytes[j + 1] === 0x6e && // n
          bytes[j + 2] === 0x64 && // d
          bytes[j + 3] === 0x73 && // s
          bytes[j + 4] === 0x74 && // t
          bytes[j + 5] === 0x72 && // r
          bytes[j + 6] === 0x65 && // e
          bytes[j + 7] === 0x61 && // a
          bytes[j + 8] === 0x6d // m
        ) {
          endIdx = j;
          break;
        }
      }
      if (endIdx <= i + 2) continue;

      try {
        const slice = bytes.slice(i, endIdx);
        const ds = new DecompressionStream('deflate');
        const writer = ds.writable.getWriter();
        writer.write(slice).catch(() => {});
        writer.close().catch(() => {});
        const decompressed = new Uint8Array(await new Response(ds.readable).arrayBuffer());
        const text = bytesToLatin1(decompressed);
        if (text.trim()) {
          // Extract PDF literal text (...) and hex/operator strings
          const parenRegex = /\(([^()]{1,200})\)/g;
          let m: RegExpExecArray | null;
          while ((m = parenRegex.exec(text)) !== null) {
            chunks.push(m[1]);
          }
          chunks.push(text);
        }
        i = endIdx + 8;
      } catch {
        // Not a valid zlib stream at this offset; continue scanning
      }
    }
  }
  return chunks.join(' ');
}

/**
 * Extracts the largest embedded JPEG image from a scanned PDF (e.g., CamScanner / Adobe Scan)
 * so we can run OCR on it directly.
 */
function extractEmbeddedJpegFromPdf(bytes: Uint8Array): Blob | null {
  let best: Uint8Array | null = null;
  for (let i = 0; i < bytes.length - 4; i += 1) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 0xff) {
      for (let j = i + 3; j < bytes.length - 1; j += 1) {
        if (bytes[j] === 0xff && bytes[j + 1] === 0xd9) {
          const candidate = bytes.slice(i, j + 2);
          if (candidate.length > 5000 && (!best || candidate.length > best.length)) {
            best = candidate;
          }
          i = j + 1;
          break;
        }
      }
    }
  }
  return best ? new Blob([best.buffer as ArrayBuffer], { type: 'image/jpeg' }) : null;
}

/**
 * Preprocesses a phone/DigiLocker image onto an offscreen canvas:
 * upscales small images and applies high-contrast grayscale so Tesseract
 * reads text cleanly even on blue/cyan Indian PAN card backgrounds.
 */
async function preprocessImageForOcr(
  source: Blob,
  highContrast: boolean
): Promise<Blob> {
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') {
    return source;
  }

  try {
    const bitmap = await createImageBitmap(source);
    const maxDim = 1800;
    const minDim = 1200;
    let width = bitmap.width;
    let height = bitmap.height;

    if (width < minDim && height < minDim) {
      const scale = minDim / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    } else if (width > maxDim || height > maxDim) {
      const scale = maxDim / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return source;
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;

    // Convert to grayscale + contrast stretch (cuts through PAN blue/cyan background)
    let minL = 255;
    let maxL = 0;
    for (let i = 0; i < data.length; i += 4) {
      const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (l < minL) minL = l;
      if (l > maxL) maxL = l;
    }
    const range = Math.max(1, maxL - minL);

    for (let i = 0; i < data.length; i += 4) {
      let l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      l = ((l - minL) / range) * 255;
      if (highContrast) {
        // Boost dark text vs colored card background
        l = l < 135 ? Math.max(0, l * 0.55) : Math.min(255, l * 1.25);
      }
      data[i] = l;
      data[i + 1] = l;
      data[i + 2] = l;
    }
    ctx.putImageData(imageData, 0, 0);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    return blob || source;
  } catch {
    return source;
  }
}

async function runOcrOnImage(
  imageBlob: Blob,
  docType: 'PAN' | 'CHEQUE',
  options?: {
    expectedPan?: string;
    expectedIfsc?: string;
    onProgress?: (pct: number) => void;
  }
): Promise<DocValidationResult> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        options?.onProgress?.(Math.min(95, Math.max(10, Math.round(m.progress * 100))));
      }
    },
  });

  try {
    // Pass 1: High-contrast grayscale (best for physical PAN cards & DigiLocker)
    const enhanced = await preprocessImageForOcr(imageBlob, true);
    const pass1 = await worker.recognize(enhanced);
    const result1 =
      docType === 'PAN'
        ? validatePanOcrText(pass1.data.text, options?.expectedPan)
        : validateChequeOcrText(pass1.data.text, options?.expectedIfsc);

    if (result1.valid || result1.error?.includes('mismatch')) {
      options?.onProgress?.(100);
      return result1;
    }

    // Pass 2: Fallback on original unmodified image (helps if card had very light/inverted print)
    const pass2 = await worker.recognize(imageBlob);
    const combinedText = `${pass1.data.text}\n${pass2.data.text}`;
    options?.onProgress?.(100);

    return docType === 'PAN'
      ? validatePanOcrText(combinedText, options?.expectedPan)
      : validateChequeOcrText(combinedText, options?.expectedIfsc);
  } finally {
    await worker.terminate();
  }
}

/**
 * Runs client-side OCR (for JPG/PNG) or FlateDecode + embedded-image OCR (for PDFs)
 * to validate that the uploaded file is genuinely a PAN Card (including DigiLocker & camera photos)
 * or Cancelled Cheque before uploading.
 */
export async function validateDocumentFile(
  file: File,
  docType: 'PAN' | 'CHEQUE',
  options?: {
    expectedPan?: string;
    expectedIfsc?: string;
    onProgress?: (pct: number) => void;
  }
): Promise<DocValidationResult> {
  const maxBytes = 3.5 * 1024 * 1024;
  if (file.size > maxBytes) {
    return { valid: false, error: 'File size exceeds 3.5 MB limit.' };
  }

  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  const isPdf = mime === 'application/pdf' || name.endsWith('.pdf');
  const isImage =
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    mime === 'image/png' ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    name.endsWith('.png');

  if (!isPdf && !isImage) {
    return { valid: false, error: 'Only PDF, JPG, and PNG files are allowed.' };
  }

  if (isPdf) {
    options?.onProgress?.(25);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const rawLatin1 = bytesToLatin1(bytes);
    const decompressed = await decompressPdfFlateStreams(bytes);
    const pdfText = `${decompressed} ${rawLatin1}`;

    const pdfResult =
      docType === 'PAN'
        ? validatePanOcrText(pdfText, options?.expectedPan)
        : validateChequeOcrText(pdfText, options?.expectedIfsc);

    if (pdfResult.valid || pdfResult.error?.includes('mismatch')) {
      options?.onProgress?.(100);
      return pdfResult;
    }

    // Fallback: if this is a scanned PDF (CamScanner / DigiLocker image PDF), OCR the embedded JPEG
    const embeddedJpeg = extractEmbeddedJpegFromPdf(bytes);
    if (embeddedJpeg) {
      return runOcrOnImage(embeddedJpeg, docType, options);
    }

    options?.onProgress?.(100);
    return {
      valid: false,
      error: `Could not verify ${docType === 'PAN' ? 'PAN card' : 'cancelled cheque'} inside this PDF (it may be password-protected or unreadable). Please upload a clear JPG/PNG photo or screenshot.`,
    };
  }

  return runOcrOnImage(file, docType, options);
}
