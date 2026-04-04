/**
 * Tests para routes/index.ts
 * Cobertura: rutas con supertest, middleware, handlers integration
 */
import request from 'supertest';
import express from 'express';
import { serviceRegistry } from '../registry/service.registry';

// Mock serviceRegistry
jest.mock('../registry/service.registry', () => ({
  serviceRegistry: {
    getFlowConfig: jest.fn(),
    getSaaS: jest.fn(),
    getAllSaaS: jest.fn(),
  },
}));

// Mock logger
jest.mock('../utils/logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
    warn: jest.fn(),
  },
}));

// Mock axios para notifySaaS
jest.mock('axios');

// Import functions to inject mocks
import { __injectFlowService, __resetFlowService } from '../controllers/flow.controller';

import router from './index';
import { PaymentStatus } from '../types';
import { FlowService } from '../services/flow.service';
import { errorHandler } from '../middleware/error.middleware';

describe('Routes Integration Tests', () => {
  let app: express.Application;
  let mockFlowService: jest.Mocked<FlowService>;

  beforeEach(() => {
    jest.clearAllMocks();

    // Reset FlowService singleton
    __resetFlowService();

    // Setup Express app with router
    app = express();
    app.use(express.json());
    app.use('/api/v1', router);
    app.use(errorHandler); // Add error handler for proper error responses

    // Setup FlowService mock
    mockFlowService = {
      createPayment: jest.fn(),
      createCustomer: jest.fn(),
      getPaymentStatus: jest.fn(),
      registerCustomer: jest.fn(),
      getCustomerRegisterStatus: jest.fn(),
      createSubscription: jest.fn(),
      buildPaymentUrl: jest.fn(),
      isPaid: jest.fn(),
      getHealthStatus: jest.fn(),
    } as any;

    // Inject mock service
    __injectFlowService(mockFlowService);

    // Setup serviceRegistry mocks
    (serviceRegistry.getFlowConfig as jest.Mock).mockReturnValue({
      apiKey: 'test-api-key',
      secretKey: 'test-secret-key',
      apiUrl: 'https://sandbox.flow.cl/api' as const,
      baseUrl: 'https://test-wrapper.com',
    });

    (serviceRegistry.getSaaS as jest.Mock).mockImplementation((serviceId: string) => {
      if (serviceId === 'test-service') {
        return {
          serviceId: 'test-service',
          name: 'Test Service',
          webhookUrl: 'https://test-service.com/webhook',
          baseUrl: 'https://test-service.com',
        };
      }
      return undefined;
    });

    (serviceRegistry.getAllSaaS as jest.Mock).mockReturnValue([
      {
        serviceId: 'test-service',
        name: 'Test Service',
        webhookUrl: 'https://test-service.com/webhook',
        baseUrl: 'https://test-service.com',
      },
    ]);
  });

  describe('Health endpoints', () => {
    describe('GET /health', () => {
      it('should return healthy status', async () => {
        const response = await request(app).get('/api/v1/health').expect(200);

        expect(response.body).toEqual({
          status: 'healthy',
          timestamp: expect.any(String),
          saasServices: 1,
          flowConfigured: true,
        });
      });
    });

    describe('GET /health/:serviceId', () => {
      it('should return service health status', async () => {
        mockFlowService.getHealthStatus.mockReturnValue({
          failures: 0,
          isOpen: false,
          resetTime: null,
        });

        const response = await request(app).get('/api/v1/health/test-service').expect(200);

        expect(response.body).toEqual({
          serviceId: 'test-service',
          name: 'Test Service',
          status: 'healthy',
          circuit: {
            failures: 0,
            isOpen: false,
            resetTime: null,
          },
        });
      });

      it('should return 404 for unknown service', async () => {
        const response = await request(app).get('/api/v1/health/unknown-service').expect(404);

        expect(response.body).toEqual({
          error: 'Service not found',
        });
      });
    });
  });

  describe('Webhook endpoint', () => {
    describe('POST /webhooks/confirm', () => {
      const mockPaymentStatus: any = {
        token: 'webhook-token-123',
        flowOrder: 12345,
        commerceOrder: 'order-123',
        requestDate: '2024-01-01T00:00:00Z',
        status: PaymentStatus.PAID,
        subject: 'Test Payment',
        currency: 'CLP',
        amount: 10000,
        payer: 'test@example.com',
        optional: JSON.stringify({ serviceId: 'test-service' }),
      };

      beforeEach(() => {
        mockFlowService.getPaymentStatus.mockResolvedValue(mockPaymentStatus);
      });

      it('should process webhook successfully', async () => {
        // Mock axios post for SaaS notification
        const axios = require('axios');
        axios.post = jest.fn().mockResolvedValue({ status: 200 });

        const response = await request(app)
          .post('/api/v1/webhooks/confirm')
          .send({ token: 'webhook-token-123' })
          .expect(200);

        expect(response.text).toBe('OK');
        expect(mockFlowService.getPaymentStatus).toHaveBeenCalledWith('webhook-token-123');
      });

      it('should always respond OK even on errors', async () => {
        mockFlowService.getPaymentStatus.mockRejectedValue(new Error('Service error'));

        const response = await request(app)
          .post('/api/v1/webhooks/confirm')
          .send({ token: 'webhook-token-123' })
          .expect(200);

        expect(response.text).toBe('OK');
      });
    });
  });

  describe('Protected routes (require x-service-id header)', () => {
    const validHeaders = { 'x-service-id': 'test-service' };

    describe('POST /payments/create', () => {
      const mockFlowResponse = {
        url: 'https://flow.cl/pay',
        token: 'payment-token-123',
        flowOrder: 12345,
      };

      beforeEach(() => {
        mockFlowService.createPayment.mockResolvedValue(mockFlowResponse);
        mockFlowService.buildPaymentUrl.mockReturnValue(
          'https://flow.cl/pay?token=payment-token-123'
        );
      });

      it('should create payment with valid request', async () => {
        const response = await request(app)
          .post('/api/v1/payments/create')
          .set(validHeaders)
          .send({
            subject: 'Test Payment',
            amount: 10000,
            email: 'test@example.com',
          })
          .expect(200);

        expect(response.body).toEqual({
          success: true,
          data: {
            orderId: expect.stringContaining('TEST-SERVICE-'),
            token: 'payment-token-123',
            flowOrder: 12345,
            redirectUrl: 'https://flow.cl/pay?token=payment-token-123',
            url: 'https://flow.cl/pay',
          },
        });

        expect(mockFlowService.createPayment).toHaveBeenCalledWith(
          expect.objectContaining({
            commerceOrder: expect.stringContaining('TEST-SERVICE-'),
            subject: 'Test Payment',
            currency: 'CLP',
            amount: 10000,
            email: 'test@example.com',
            urlConfirmation: 'https://test-wrapper.com/api/v1/webhooks/confirm',
            urlReturn: 'https://test-service.com/payment/return',
            optional: { serviceId: 'test-service' },
          })
        );
      });

      it('should return 401 without x-service-id header', async () => {
        const response = await request(app)
          .post('/api/v1/payments/create')
          .send({
            subject: 'Test Payment',
            amount: 10000,
            email: 'test@example.com',
          })
          .expect(400);

        expect(response.body).toEqual({
          error: 'Missing header',
          message: 'x-service-id header is required',
        });
      });

      it('should return 401 with invalid service ID', async () => {
        const response = await request(app)
          .post('/api/v1/payments/create')
          .set({ 'x-service-id': 'invalid-service' })
          .send({
            subject: 'Test Payment',
            amount: 10000,
            email: 'test@example.com',
          })
          .expect(401);

        expect(response.body).toEqual({
          error: 'Invalid service ID',
          message: 'SaaS service not registered',
        });
      });

      it('should return 400 on validation error', async () => {
        const response = await request(app)
          .post('/api/v1/payments/create')
          .set(validHeaders)
          .send({
            subject: 'Test Payment',
            // Missing amount and email
          })
          .expect(400);

        // Zod validation error
        expect(response.body).toHaveProperty('details');
        expect(response.body).toEqual({
          error: 'Validation error',
          details: expect.arrayContaining([
            expect.objectContaining({ path: 'amount' }),
            expect.objectContaining({ path: 'email' }),
          ]),
        });
      });
    });

    describe('GET /payments/status', () => {
      const mockStatus: any = {
        token: 'status-token-123',
        flowOrder: 12345,
        commerceOrder: 'order-123',
        requestDate: '2024-01-01T00:00:00Z',
        status: PaymentStatus.PAID,
        subject: 'Test Payment',
        currency: 'CLP',
        amount: 10000,
        payer: 'test@example.com',
      };

      beforeEach(() => {
        mockFlowService.getPaymentStatus.mockResolvedValue(mockStatus);
      });

      it('should return payment status', async () => {
        const response = await request(app)
          .get('/api/v1/payments/status')
          .set(validHeaders)
          .query({ token: 'status-token-123' })
          .expect(200);

        expect(response.body).toEqual({
          success: true,
          data: mockStatus,
        });
      });

      it('should return 400 without token', async () => {
        const response = await request(app)
          .get('/api/v1/payments/status')
          .set(validHeaders)
          .expect(400);

        expect(response.body).toEqual({
          error: 'Token is required',
        });
      });
    });

    describe('POST /subscriptions/customers/create', () => {
      beforeEach(() => {
        mockFlowService.createCustomer.mockResolvedValue({ customerId: 'customer-123' });
      });

      it('should create customer', async () => {
        const response = await request(app)
          .post('/api/v1/subscriptions/customers/create')
          .set(validHeaders)
          .send({
            email: 'customer@example.com',
            name: 'Test Customer',
            externalId: 'ext-123',
          })
          .expect(200);

        expect(response.body).toEqual({
          success: true,
          data: {
            customerId: 'customer-123',
          },
        });
      });
    });

    describe('POST /subscriptions/customers/register', () => {
      const mockRegisterResponse = {
        token: 'register-token-123',
        url: 'https://flow.cl/register',
        customerId: 'customer-reg-123',
      };

      beforeEach(() => {
        mockFlowService.registerCustomer.mockResolvedValue(mockRegisterResponse);
      });

      it('should register customer', async () => {
        const response = await request(app)
          .post('/api/v1/subscriptions/customers/register')
          .set(validHeaders)
          .send({
            email: 'register@example.com',
            name: 'Register Customer',
            externalId: 'ext-reg-123',
          })
          .expect(200);

        expect(response.body).toEqual({
          success: true,
          data: {
            token: 'register-token-123',
            url: 'https://flow.cl/register',
            customerId: 'customer-reg-123',
          },
        });
      });
    });

    describe('GET /subscriptions/customers/status', () => {
      const mockCustomerStatus = {
        token: 'customer-status-token-123',
        status: 1,
        customerId: 'customer-123',
      };

      beforeEach(() => {
        mockFlowService.getCustomerRegisterStatus.mockResolvedValue(mockCustomerStatus);
      });

      it('should return customer status', async () => {
        const response = await request(app)
          .get('/api/v1/subscriptions/customers/status')
          .set(validHeaders)
          .query({ token: 'customer-status-token-123' })
          .expect(200);

        expect(response.body).toEqual({
          success: true,
          data: mockCustomerStatus,
        });
      });
    });

    describe('POST /subscriptions/contracts/create', () => {
      const mockSubscriptionResponse = {
        subscriptionId: 'sub-123',
        status: 'active',
        planId: 'plan-basic',
        customerId: 'customer-123',
      };

      beforeEach(() => {
        mockFlowService.createSubscription.mockResolvedValue(mockSubscriptionResponse);
      });

      it('should create subscription', async () => {
        const response = await request(app)
          .post('/api/v1/subscriptions/contracts/create')
          .set(validHeaders)
          .send({
            customerId: 'customer-123',
            planId: 'plan-basic',
            trial_period_days: 7,
          })
          .expect(200);

        expect(response.body).toEqual({
          success: true,
          data: mockSubscriptionResponse,
        });
      });
    });
  });

  describe('Error handling', () => {
    it('should handle service errors gracefully', async () => {
      mockFlowService.createPayment.mockRejectedValue(new Error('Flow API error'));

      const response = await request(app)
        .post('/api/v1/payments/create')
        .set({ 'x-service-id': 'test-service' })
        .send({
          subject: 'Test Payment',
          amount: 10000,
          email: 'test@example.com',
        })
        .expect(500);

      // Express error handling - should return 500 with error details
      expect(response.body).toHaveProperty('message');
    });
  });
});
