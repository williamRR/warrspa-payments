import { Router } from 'express';
import {
  createPaymentHandler,
  webhookConfirmHandler,
  getPaymentStatusHandler,
  createCustomerHandler,
  registerCustomerHandler,
  getCustomerStatusHandler,
  createSubscriptionHandler,
  healthHandler,
  serviceHealthHandler,
  serviceMiddleware,
} from '../controllers/flow.controller';

const router = Router();

// Health checks (públicos)
router.get('/health', healthHandler);
router.get('/health/:serviceId', serviceHealthHandler);

// Webhook de Flow - público, sin autenticación de service
// Flow envía POST a este endpoint cuando hay confirmación de pago
router.post('/webhooks/confirm', webhookConfirmHandler);

// Rutas protegidas por serviceId
// Todas requieren header X-Service-Id

// Pagos
router.post('/payments/create', serviceMiddleware, createPaymentHandler);
router.get('/payments/status', serviceMiddleware, getPaymentStatusHandler);

// Suscripciones - Clientes
router.post('/subscriptions/customers/create', serviceMiddleware, createCustomerHandler);
router.post('/subscriptions/customers/register', serviceMiddleware, registerCustomerHandler);
router.get('/subscriptions/customers/status', serviceMiddleware, getCustomerStatusHandler);

// Suscripciones - Contratos
router.post('/subscriptions/contracts/create', serviceMiddleware, createSubscriptionHandler);

export default router;
