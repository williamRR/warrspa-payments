import { Request, Response, NextFunction } from 'express';
import axios from 'axios';
import { z } from 'zod';
import { FlowService } from '../services/flow.service';
import { serviceRegistry } from '../registry/service.registry';
import { logger } from '../utils/logger';
import {
  CreatePaymentParams,
  RegisterCustomerParams,
  CreateSubscriptionParams,
  FlowSubscriptionResponse,
  FlowOptionalMetadata,
  FlowPaymentStatusResponse,
} from '../types';

/**
 * Notifica al SaaS correspondiente sobre un pago confirmado.
 * Reintenta hasta 3 veces con backoff exponencial.
 */
async function notifySaaS(
  webhookUrl: string,
  paymentStatus: FlowPaymentStatusResponse
): Promise<void> {
  const MAX_RETRIES = 3;
  const BACKOFF_MS = 1000;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      await axios.post(webhookUrl, paymentStatus, {
        headers: { 'Content-Type': 'application/json' },
        timeout: 10000,
      });
      logger.info({
        type: 'saas_notified',
        webhookUrl,
        commerceOrder: paymentStatus.commerceOrder,
        status: paymentStatus.status,
        attempt: attempt + 1,
      });
      return;
    } catch (error) {
      if (attempt < MAX_RETRIES) {
        const backoff = BACKOFF_MS * Math.pow(2, attempt);
        logger.warn({
          type: 'saas_notify_retry',
          webhookUrl,
          attempt: attempt + 1,
          backoff,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
        await new Promise((resolve) => setTimeout(resolve, backoff));
      } else {
        logger.error({
          type: 'saas_notify_failed',
          webhookUrl,
          commerceOrder: paymentStatus.commerceOrder,
          attempts: MAX_RETRIES + 1,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }
  }
}

// Singleton del servicio Flow (una sola cuenta)
let flowServiceInstance: FlowService | null = null;
let injectedFlowService: FlowService | null = null;

function getFlowService(): FlowService {
  if (injectedFlowService) {
    return injectedFlowService;
  }
  if (!flowServiceInstance) {
    const config = serviceRegistry.getFlowConfig();
    flowServiceInstance = new FlowService(config);
  }
  return flowServiceInstance;
}

/**
 * Inject a mock FlowService for testing purposes.
 * Only exported for testing - should not be used in production code.
 */
export function __injectFlowService(mockService: FlowService): void {
  injectedFlowService = mockService;
}

/**
 * Reset the injected FlowService for testing purposes.
 * Only exported for testing - should not be used in production code.
 */
export function __resetFlowService(): void {
  injectedFlowService = null;
  flowServiceInstance = null;
}

// Validación de headers para identificar el servicio
const ServiceHeaderSchema = z.object({
  'x-service-id': z.string(),
});

// Validación de body para crear pago
const CreatePaymentBodySchema = z.object({
  commerceOrder: z.string().optional(),
  subject: z.string(),
  currency: z.string().default('CLP'),
  amount: z.number().positive(),
  email: z.string().email(),
  paymentMethod: z.number().optional(),
  urlReturn: z.string().url().optional(),
  optional: z.record(z.any()).optional(),
});

// Validación de webhook
const WebhookBodySchema = z.object({
  token: z.string(),
});

// Validación de body para crear cliente
const CreateCustomerBodySchema = z.object({
  email: z.string().email(),
  name: z.string(),
  externalId: z.string(),
});

// Validación de body para registrar tarjeta
const RegisterCustomerBodySchema = z.object({
  email: z.union([z.string().email(), z.literal('')]).optional(),
  customerId: z.string().optional(),
  name: z.string().optional(),
  externalId: z.string().optional(),
  urlReturn: z.string().url().optional(),
});

// Validación de body para crear suscripción
const CreateSubscriptionBodySchema = z.object({
  customerId: z.string(),
  planId: z.string(),
  trial_period_days: z.number().optional(),
  start_date: z.string().optional(),
});

/**
 * Middleware para extraer y validar el serviceId del header.
 * Ahora X-Service-Id identifica qué SaaS hace la petición (para enrutar webhooks),
 * pero todas usan las mismas credenciales de Flow.
 */
export function serviceMiddleware(req: Request, res: Response, next: NextFunction): void {
  try {
    const headers = ServiceHeaderSchema.parse({
      'x-service-id': req.headers['x-service-id'],
    });

    const serviceId = headers['x-service-id'];
    const saaSConfig = serviceRegistry.getSaaS(serviceId);

    if (!saaSConfig) {
      res.status(401).json({
        error: 'Invalid service ID',
        message: 'SaaS service not registered',
      });
      return;
    }

    // Attach service to request
    (req as any).serviceId = serviceId;
    (req as any).saaSConfig = saaSConfig;
    (req as any).flowService = getFlowService();

    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        error: 'Missing header',
        message: 'x-service-id header is required',
      });
      return;
    }
    next(error);
  }
}

/**
 * POST /api/v1/payments/create
 * Crea un nuevo pago en Flow.
 * El campo 'optional' se usa para guardar metadata que permite identificar el SaaS.
 */
export async function createPaymentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const startTime = Date.now();

  try {
    const body = CreatePaymentBodySchema.parse(req.body);
    const flowService = (req as any).flowService as FlowService;
    const saaSConfig = (req as any).saaSConfig;
    const serviceId = (req as any).serviceId as string;

    // Generar order ID si no viene
    const commerceOrder = body.commerceOrder || `${serviceId.toUpperCase()}-${Date.now()}`;

    // Guardamos el serviceId en el campo optional de Flow para poder identificarlo luego
    const metadata: FlowOptionalMetadata = {
      serviceId,
      ...body.optional,
    };

    const params: CreatePaymentParams = {
      commerceOrder,
      subject: body.subject,
      currency: body.currency,
      amount: body.amount,
      email: body.email,
      urlConfirmation: `${serviceRegistry.getFlowConfig().baseUrl}/api/v1/webhooks/confirm`,
      urlReturn: body.urlReturn || `${saaSConfig.baseUrl}/payment/return`,
      ...(body.paymentMethod && { paymentMethod: body.paymentMethod }),
      optional: metadata,
    };

    const flowResponse = await flowService.createPayment(params);
    const redirectUrl = flowService.buildPaymentUrl(flowResponse.url, flowResponse.token);

    const duration = Date.now() - startTime;
    logger.info({
      type: 'payment_created',
      serviceId,
      commerceOrder,
      duration,
    });

    res.json({
      success: true,
      data: {
        orderId: commerceOrder,
        token: flowResponse.token,
        flowOrder: flowResponse.flowOrder,
        redirectUrl,
        url: flowResponse.url,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/v1/webhooks/confirm
 * Recibe notificaciones de Flow (webhook).
 * Consulta el estado del pago y luego notifica al SaaS correspondiente.
 */
export async function webhookConfirmHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const startTime = Date.now();

  try {
    const body = WebhookBodySchema.parse(req.body);
    const { token } = body;

    // Consultar estado del pago con nuestra única cuenta de Flow
    const flowService = getFlowService();
    const paymentStatus = await flowService.getPaymentStatus(token);

    // Extraer el serviceId del campo optional (metadata que guardamos al crear el pago)
    let serviceId: string | null = null;
    if (paymentStatus.optional) {
      try {
        const metadata = JSON.parse(paymentStatus.optional) as FlowOptionalMetadata;
        serviceId = metadata.serviceId;
      } catch {
        // Si no hay metadata o es inválida, no podemos enrutar
        logger.warn({
          type: 'webhook_no_metadata',
          token,
          commerceOrder: paymentStatus.commerceOrder,
        });
      }
    }

    const duration = Date.now() - startTime;

    logger.info({
      type: 'webhook_received',
      serviceId,
      token,
      commerceOrder: paymentStatus.commerceOrder,
      status: paymentStatus.status,
      duration,
    });

    // Notificar al SaaS antes de responder (necesario en entornos serverless)
    if (serviceId) {
      const saaSConfig = serviceRegistry.getSaaS(serviceId);
      if (saaSConfig) {
        logger.debug({
          type: 'webhook_notifying_saas',
          serviceId,
          webhookUrl: saaSConfig.webhookUrl,
          commerceOrder: paymentStatus.commerceOrder,
        });
        await notifySaaS(saaSConfig.webhookUrl, paymentStatus);
      }
    }

    // Responder a Flow (debe ser < 30s)
    res.status(200).send('OK');
  } catch (error) {
    // Siempre responder OK a Flow para evitar reintentos
    logger.error({
      type: 'webhook_error',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(200).send('OK');
  }
}

/**
 * GET /api/v1/payments/status
 * Consulta el estado de un pago por token.
 */
export async function getPaymentStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = req.query.token as string;
    if (!token) {
      res.status(400).json({ error: 'Token is required' });
      return;
    }

    const flowService = getFlowService();
    const status = await flowService.getPaymentStatus(token);

    res.json({
      success: true,
      data: status,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/v1/subscriptions/customers/create
 * Crea un cliente en Flow.
 */
export async function createCustomerHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = CreateCustomerBodySchema.parse(req.body);
    const flowService = (req as any).flowService as FlowService;

    const params = {
      email: body.email,
      name: body.name,
      externalId: body.externalId,
    };

    const flowResponse = await flowService.createCustomer(params);

    res.json({
      success: true,
      data: {
        customerId: flowResponse.customerId,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/v1/subscriptions/customers/register
 * Registra un cliente para suscripciones/cargos recurrentes.
 */
export async function registerCustomerHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = RegisterCustomerBodySchema.parse(req.body);
    const flowService = getFlowService();
    const saaSConfig = (req as any).saaSConfig;

    const params: RegisterCustomerParams = {
      email: body.email || '',
      customerId: body.customerId,
      name: body.name,
      externalId: body.externalId,
      urlReturn: body.urlReturn || `${saaSConfig.baseUrl}/subscription/register-return`,
    };

    const flowResponse = await flowService.registerCustomer(params);

    res.json({
      success: true,
      data: {
        token: flowResponse.token,
        url: flowResponse.url,
        customerId: flowResponse.customerId,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/v1/subscriptions/create
 * Crea una suscripción en Flow.
 */
export async function createSubscriptionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = CreateSubscriptionBodySchema.parse(req.body);
    const flowService = (req as any).flowService as FlowService;

    const params: CreateSubscriptionParams = {
      customerId: body.customerId,
      planId: body.planId,
      trial_period_days: body.trial_period_days,
      start_date: body.start_date,
    };

    const flowResponse = await flowService.createSubscription(params);

    res.json({
      success: true,
      data: flowResponse,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/v1/subscriptions/customers/status
 * Verifica el estado de registro de un cliente.
 */
export async function getCustomerStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = req.query.token as string;
    if (!token) {
      res.status(400).json({ error: 'Token is required' });
      return;
    }

    const flowService = getFlowService();
    const status = await flowService.getCustomerRegisterStatus(token);

    res.json({
      success: true,
      data: status,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /health
 * Health check del sistema.
 */
export async function healthHandler(req: Request, res: Response): Promise<void> {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    saasServices: serviceRegistry.getAllSaaS().length,
    flowConfigured: !!serviceRegistry.getFlowConfig(),
  });
}

/**
 * GET /health/:serviceId
 * Health check de un servicio específico.
 */
export async function serviceHealthHandler(req: Request, res: Response): Promise<void> {
  const serviceId = req.params.serviceId;
  const saaSConfig = serviceRegistry.getSaaS(serviceId);

  if (!saaSConfig) {
    res.status(404).json({ error: 'Service not found' });
    return;
  }

  const flowService = getFlowService();
  const circuitStatus = flowService.getHealthStatus();

  res.json({
    serviceId,
    name: saaSConfig.name,
    status: circuitStatus.isOpen ? 'degraded' : 'healthy',
    circuit: circuitStatus,
  });
}
