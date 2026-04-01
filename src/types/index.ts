import { z } from 'zod';

// Configuración única de Flow (tú eres el merchant con credenciales propias)
export const FlowConfigSchema = z.object({
  apiKey: z.string(),
  secretKey: z.string(),
  apiUrl: z.enum(['https://sandbox.flow.cl/api', 'https://www.flow.cl/api']),
  baseUrl: z.string().url(), // URL pública de tu wrapper para webhooks
  webhookSecret: z.string().optional(),
  retryConfig: z.object({
    maxRetries: z.number().default(3),
    backoffMs: z.number().default(1000),
  }).optional(),
});

export type FlowConfig = z.infer<typeof FlowConfigSchema>;

// Configuración de cada SaaS (solo para identificar y enrutar webhooks, NO credenciales)
export const SaaSConfigSchema = z.object({
  serviceId: z.string(),
  name: z.string(),
  webhookUrl: z.string().url(), // URL a la que notificar cuando hay pago confirmado
  baseUrl: z.string().url(),    // URL del SaaS para redirección urlReturn
});

export type SaaSConfig = z.infer<typeof SaaSConfigSchema>;

// Estados de pago en Flow
export enum PaymentStatus {
  PENDING = 1,
  PAID = 2,
  REJECTED = 3,
  CANCELLED = 4,
}

// Respuesta de Flow al crear pago
export interface FlowPaymentCreateResponse {
  url: string;
  token: string;
  flowOrder: number;
}

// Respuesta de Flow al consultar estado
export interface FlowPaymentStatusResponse {
  token: string;
  flowOrder: number;
  commerceOrder: string;
  requestDate: string;
  status: PaymentStatus;
  subject: string;
  currency: string;
  amount: number;
  payer: string;
  optional?: string; // JSON string con metadata
  pending_info?: {
    media?: string;
    date?: string;
  };
  paymentData?: {
    date?: string;
    media?: string;
    conversionDate?: string;
    conversionRate?: number;
    amount?: number;
    currency?: string;
    fee?: number;
    balance?: number;
    transferDate?: string;
  };
}

// Parámetros para crear pago
export interface CreatePaymentParams {
  commerceOrder: string;
  subject: string;
  currency: string;
  amount: number;
  email: string;
  urlConfirmation: string;
  urlReturn: string;
  paymentMethod?: number;
  optional?: Record<string, unknown>;
}

// Parámetros para registrar cliente (suscripciones)
export interface RegisterCustomerParams {
  email: string;
  customerId?: string;
  name?: string;
  externalId?: string;
  urlReturn?: string;
}

// Respuesta de registro de cliente
export interface FlowCustomerRegisterResponse {
  token: string;
  url: string;
  customerId?: string;
}

// Respuesta de estado de registro
export interface FlowCustomerStatusResponse {
  token: string;
  status: number; // 0: pendiente, 1: registrado
  customerId?: string;
  message?: string;
}

// Request del webhook de Flow
export interface FlowWebhookPayload {
  token: string;
}

// Configuración global del wrapper
export interface WrapperConfig {
  port: number;
  redisUrl?: string;
  logLevel: string;
  webhookPath: string;
  enableCors: boolean;
  flow: FlowConfig;
  saasServices: SaaSConfig[];
}

// Parámetros para crear suscripción
export interface CreateSubscriptionParams {
  customerId: string;
  planId: string;
  trial_period_days?: number;
  start_date?: string;
}

// Respuesta de creación de suscripción
export interface FlowSubscriptionResponse {
  subscriptionId: string;
  status: string;
  planId: string;
  customerId: string;
}

// Metadata que guardamos en el campo optional de Flow para identificar el SaaS
export interface FlowOptionalMetadata {
  serviceId: string;
  internalOrderId?: string;
  [key: string]: unknown;
}
