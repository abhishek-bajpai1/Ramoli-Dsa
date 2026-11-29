import type { Request, Response, NextFunction } from 'express';
import { RateLimitModel } from '../models/RateLimit';

/**
 * Validates actual file magic bytes against declared MIME type
 * to prevent MIME-spoofed uploads (e.g. HTML/JS renamed to .png).
 */
export function hasValidMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (!buffer || buffer.length < 4) return false;
  if (mimeType === 'application/pdf') {
    // %PDF
    return (
      buffer[0] === 0x25 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x44 &&
      buffer[3] === 0x46
    );
  }
  if (mimeType === 'image/jpeg') {
    // FF D8 FF
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    // 89 50 4E 47 0D 0A 1A 0A
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  return false;
}

export interface RateLimitStore {
  increment(key: string, expiresAt: Date): Promise<number>;
}

const mongoRateLimitStore: RateLimitStore = {
  async increment(key: string, expiresAt: Date): Promise<number> {
    try {
      const doc = await RateLimitModel.findOneAndUpdate(
        { _id: key },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
        { upsert: true, new: true }
      ).lean();
      return doc?.count ?? 1;
    } catch (err: unknown) {
      // Handle rare concurrent upsert race (E11000) by retrying atomic increment once
      if (typeof err === 'object' && err !== null && 'code' in err && (err as { code?: number }).code === 11000) {
        const doc = await RateLimitModel.findOneAndUpdate(
          { _id: key },
          { $inc: { count: 1 } },
          { new: true }
        ).lean();
        return doc?.count ?? 1;
      }
      throw err;
    }
  },
};

export function extractClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded)
    ? forwarded[0]
    : String(forwarded || req.socket?.remoteAddress || 'unknown');
  return raw.split(',')[0].trim() || 'unknown';
}

export interface PersistentRateLimitOptions {
  bucket: string;
  maxRequests: number;
  windowMs: number;
  store?: RateLimitStore;
}

/**
 * Persistent distributed fixed-window rate limiter backed by MongoDB Atlas TTL.
 * Survives Vercel Serverless cold starts and scales across concurrent instances at ₹0 cost.
 */
export function createPersistentRateLimiter(options: PersistentRateLimitOptions) {
  const { bucket, maxRequests, windowMs, store = mongoRateLimitStore } = options;

  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ip = extractClientIp(req);
      const now = Date.now();
      const windowSlot = Math.floor(now / windowMs);
      const resetAtMs = (windowSlot + 1) * windowMs;
      const expiresAt = new Date(resetAtMs + 5000);
      const key = `${bucket}:${ip}:${windowSlot}`;

      const count = await store.increment(key, expiresAt);
      const remaining = Math.max(0, maxRequests - count);
      const retryAfterSec = Math.max(1, Math.ceil((resetAtMs - now) / 1000));

      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(remaining));
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(resetAtMs / 1000)));

      if (count > maxRequests) {
        res.setHeader('Retry-After', String(retryAfterSec));
        res.status(429).json({
          error: 'Too many requests. Please wait a moment and try again.',
        });
        return;
      }

      next();
    } catch (err) {
      // Fail open on transient store errors so legitimate users are never locked out
      console.warn('Persistent rate limiter fallback (fail-open):', err instanceof Error ? err.message : err);
      next();
    }
  };
}
