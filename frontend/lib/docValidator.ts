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
  'TAX DEPARTMENT',
  'PERMANENT ACCOUNT',
  'GOVT. OF INDIA',
  'GOVT OF INDIA',
  'GOVERNMENT OF INDIA',
  'E-PAN',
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

const PAN_REGEX = /\b[A-Z]{5}[0-9]{4}[A-Z]\b/g;
const IFSC_REGEX = /\b[A-Z]{4}0[A-Z0-9]{6}\b/g;

function normalizeText(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Pure validator for OCR/PDF text extracted from an uploaded PAN card.
 */
export function validatePanOcrText(rawText: string, expectedPan?: string): DocValidationResult {
  const text = normalizeText(rawText);
  if (!text || text.length < 10) {
    return {
      valid: false,
      error:
        'Could not read text from this file. Please upload a clear, well-lit JPG/PNG photo of your PAN card.',
    };
  }

  const hasPanKeyword = PAN_KEYWORDS.some((kw) => text.includes(kw));
  const rawMatches = text.match(PAN_REGEX) || [];
  const validPans = Array.from(
    new Set(rawMatches.filter((candidate) => VALID_PAN_ENTITY_CHARS.has(candidate[3])))
  );

  if (!hasPanKeyword && validPans.length === 0) {
    return {
      valid: false,
      error:
        'This file does not appear to be an Indian PAN card. Please upload a valid PAN card image or e-PAN PDF.',
    };
  }

  if (!hasPanKeyword) {
    return {
      valid: false,
      error:
        'Could not verify Indian PAN card headers (Income Tax Department / Permanent Account Number). Please upload an actual PAN card.',
    };
  }

  if (validPans.length === 0) {
    return {
      valid: false,
      error:
        'PAN card header detected, but the 10-character PAN number could not be read clearly. Please upload a sharper image.',
    };
  }

  const normalizedExpected = (expectedPan || '').trim().toUpperCase();
  if (normalizedExpected && /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(normalizedExpected)) {
    if (!validPans.includes(normalizedExpected)) {
      return {
        valid: false,
        error: `PAN mismatch: Uploaded PAN card shows ${validPans[0]}, which does not match entered PAN ${normalizedExpected}.`,
      };
    }
    return { valid: true, extractedPan: normalizedExpected };
  }

  return { valid: true, extractedPan: validPans[0] };
}

/**
 * Pure validator for OCR/PDF text extracted from an uploaded cancelled cheque.
 */
export function validateChequeOcrText(rawText: string, expectedIfsc?: string): DocValidationResult {
  const text = normalizeText(rawText);
  if (!text || text.length < 10) {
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

async function extractTextFromPdfBuffer(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let latin1 = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const code = bytes[i];
    latin1 += code >= 32 && code <= 126 ? String.fromCharCode(code) : ' ';
  }

  // Extract readable PDF literal text strings (...) as well as plain ASCII tokens
  const parenChunks: string[] = [];
  const regex = /\(([^()]{2,200})\)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(latin1)) !== null) {
    parenChunks.push(match[1]);
  }
  return `${parenChunks.join(' ')} ${latin1}`;
}

/**
 * Runs client-side OCR (for JPG/PNG) or text extraction (for PDF) to validate
 * that the uploaded file is genuinely a PAN Card or Cancelled Cheque before uploading.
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

  let extractedText = '';

  if (isPdf) {
    options?.onProgress?.(40);
    extractedText = await extractTextFromPdfBuffer(file);
    options?.onProgress?.(100);
    const pdfResult =
      docType === 'PAN'
        ? validatePanOcrText(extractedText, options?.expectedPan)
        : validateChequeOcrText(extractedText, options?.expectedIfsc);

    if (!pdfResult.valid) {
      return {
        valid: false,
        error:
          pdfResult.error?.includes('mismatch')
            ? pdfResult.error
            : `Could not verify ${docType === 'PAN' ? 'PAN card' : 'cancelled cheque'} inside this PDF (it may be scanned or password-protected). Please upload a clear JPG/PNG photo or screenshot instead.`,
      };
    }
    return pdfResult;
  }

  // Image OCR in browser via tesseract.js (lazy-loaded)
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        options?.onProgress?.(Math.min(99, Math.max(10, Math.round(m.progress * 100))));
      }
    },
  });

  try {
    const {
      data: { text },
    } = await worker.recognize(file);
    options?.onProgress?.(100);
    return docType === 'PAN'
      ? validatePanOcrText(text, options?.expectedPan)
      : validateChequeOcrText(text, options?.expectedIfsc);
  } finally {
    await worker.terminate();
  }
}
