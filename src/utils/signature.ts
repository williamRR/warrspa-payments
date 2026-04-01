import crypto from 'crypto';
import { logger } from './logger';

/**
 * Firma los parámetros según la especificación de Flow.
 * Los parámetros se ordenan alfabéticamente, se concatenan clave+valor,
 * y se firman con HMAC-SHA256 usando el secretKey.
 */
export function signParams(
  params: Record<string, string | number>,
  secretKey: string
): string {
  const keys = Object.keys(params).sort();
  const toSign = keys.map(k => `${k}${params[k]}`).join('');
  
  logger.debug({ 
    msg: 'Signing params', 
    keys, 
    toSignLength: toSign.length 
  });

  return crypto
    .createHmac('sha256', secretKey)
    .update(toSign)
    .digest('hex');
}

/**
 * Verifica la firma de un webhook de Flow.
 */
export function verifyWebhookSignature(
  payload: Record<string, unknown>,
  signature: string,
  secretKey: string
): boolean {
  const params: Record<string, string | number> = {};
  
  for (const [key, value] of Object.entries(payload)) {
    if (typeof value === 'string' || typeof value === 'number') {
      params[key] = value;
    }
  }
  
  const computed = signParams(params, secretKey);
  
  try {
    return crypto.timingSafeEqual(
      Buffer.from(computed),
      Buffer.from(signature)
    );
  } catch {
    return false;
  }
}

/**
 * Genera un ID de orden único con prefijo del servicio.
 */
export function generateOrderId(serviceId: string): string {
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return `${serviceId.toUpperCase()}-${timestamp}-${random}`;
}
