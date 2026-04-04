/**
 * Tests para flow.controller.ts
 * Cobertura: handlers de pagos, webhooks, suscripciones, health checks
 */
import { Request, Response, NextFunction } from 'express';
import axios from 'axios';
import { FlowService } from '../services/flow.service';
import { serviceRegistry } from '../registry/service.registry';
import { PaymentStatus } from '../types';

// Mock axios
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

// Mock FlowService
jest.mock('../services/flow.service');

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

import {
  createPaymentHandler,
  webhookConfirmHandler,
  getPaymentStatusHandler,
  createCustomerHandler,
  registerCustomerHandler,
  createSubscriptionHandler,
  getCustomerStatusHandler,
  healthHandler,
  serviceHealthHandler,
  serviceMiddleware,
  __injectFlowService,
  __resetFlowService,
} from './flow.controller';
import { logger } from '../utils/logger';

describe('Flow Controller', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;
  let mockFlowService: jest.Mocked<FlowService>;

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup Express mocks
    mockRequest = {
      body: {},
      query: {},
      params: {},
      headers: {},
    };

    mockResponse = {
      json: jest.fn(),
      status: jest.fn().mockReturnThis(),
      send: jest.fn(),
    };

    mockNext = jest.fn();

    // Reset FlowService singleton
    __resetFlowService();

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
  });

  describe('serviceMiddleware', () => {
    beforeEach(() => {
      (serviceRegistry.getSaaS as jest.Mock).mockReturnValue({
        serviceId: 'test-service',
        name: 'Test Service',
        webhookUrl: 'https://test.com/webhook',
        baseUrl: 'https://test.com',
      });
    });

    it('should attach service info to request on valid serviceId', () => {
      mockRequest.headers = { 'x-service-id': 'test-service' };

      serviceMiddleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect((mockRequest as any).serviceId).toBe('test-service');
      expect((mockRequest as any).saaSConfig).toEqual({
        serviceId: 'test-service',
        name: 'Test Service',
        webhookUrl: 'https://test.com/webhook',
        baseUrl: 'https://test.com',
      });
    });

    it('should return 401 for invalid serviceId', () => {
      mockRequest.headers = { 'x-service-id': 'invalid-service' };
      (serviceRegistry.getSaaS as jest.Mock).mockReturnValue(undefined);

      serviceMiddleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'Invalid service ID',
        message: 'SaaS service not registered',
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should return 400 for missing x-service-id header', () => {
      mockRequest.headers = {};

      serviceMiddleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(mockResponse.json).toHaveBeenCalledWith({
        error: 'Missing header',
        message: 'x-service-id header is required',
      });
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('createPaymentHandler', () => {
    const mockSaaSConfig = {
      serviceId: 'test-service',
      name: 'Test Service',
      webhookUrl: 'https://test.com/webhook',
      baseUrl: 'https://test.com',
    };

    const mockFlowResponse = {
      url: 'https://flow.cl/pay',
      token: 'payment-token-123',
      flowOrder: 12345,
    };

    beforeEach(() => {
      (mockRequest as any).serviceId = 'test-service';
      (mockRequest as any).saaSConfig = mockSaaSConfig;
      (mockRequest as any).flowService = mockFlowService;

      mockFlowService.createPayment.mockResolvedValue(mockFlowResponse);
      mockFlowService.buildPaymentUrl.mockReturnValue(
        'https://flow.cl/pay?token=payment-token-123'
      );

      jest.spyOn(Date, 'now').mockReturnValue(1000);

      // Mock serviceRegistry.getFlowConfig
      (serviceRegistry.getFlowConfig as jest.Mock).mockReturnValue({
        apiKey: 'test-api-key',
        secretKey: 'test-secret-key',
        apiUrl: 'https://sandbox.flow.cl/api',
        baseUrl: 'https://test-wrapper.com',
      });
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should create payment successfully', async () => {
      mockRequest.body = {
        subject: 'Test Payment',
        amount: 10000,
        email: 'test@example.com',
      };

      await createPaymentHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockFlowService.createPayment).toHaveBeenCalledWith({
        commerceOrder: 'TEST-SERVICE-1000',
        subject: 'Test Payment',
        currency: 'CLP',
        amount: 10000,
        email: 'test@example.com',
        urlConfirmation: 'https://test-wrapper.com/api/v1/webhooks/confirm',
        urlReturn: 'https://test.com/payment/return',
        optional: { serviceId: 'test-service' },
      });

      expect(mockFlowService.buildPaymentUrl).toHaveBeenCalledWith(
        mockFlowResponse.url,
        mockFlowResponse.token
      );

      expect(mockResponse.json).toHaveBeenCalledWith({
        success: true,
        data: {
          orderId: 'TEST-SERVICE-1000',
          token: 'payment-token-123',
          flowOrder: 12345,
          redirectUrl: 'https://flow.cl/pay?token=payment-token-123',
          url: 'https://flow.cl/pay',
        },
      });

      expect(logger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'payment_created',
          serviceId: 'test-service',
          commerceOrder: 'TEST-SERVICE-1000',
          duration: 0,
        })
      );
    });

    it('should use custom commerceOrder', async () => {
      mockRequest.body = {
        commerceOrder: 'custom-order-123',
        subject: 'Test Payment',
        amount: 10000,
        email: 'test@example.com',
      };

      await createPaymentHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockFlowService.createPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          commerceOrder: 'custom-order-123',
        })
      );

      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            orderId: 'custom-order-123',
          }),
        })
      );
    });

    it('should use custom urlReturn', async () => {
      mockRequest.body = {
        subject: 'Test Payment',
        amount: 10000,
        email: 'test@example.com',
        urlReturn: 'https://custom-return.com',
      };

      await createPaymentHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockFlowService.createPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          urlReturn: 'https://custom-return.com',
        })
      );
    });

    it('should include optional metadata', async () => {
      mockRequest.body = {
        subject: 'Test Payment',
        amount: 10000,
        email: 'test@example.com',
        optional: { customField: 'value' },
      };

      await createPaymentHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockFlowService.createPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          optional: { serviceId: 'test-service', customField: 'value' },
        })
      );
    });

    it('should call next on validation error', async () => {
      mockRequest.body = {
        subject: 'Test Payment',
        // Missing required amount and email
      };

      await createPaymentHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
      expect(mockResponse.json).not.toHaveBeenCalled();
    });

    it('should call next on service error', async () => {
      mockRequest.body = {
        subject: 'Test Payment',
        amount: 10000,
        email: 'test@example.com',
      };

      const error = new Error('Service error');
      mockFlowService.createPayment.mockRejectedValue(error);

      await createPaymentHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe('webhookConfirmHandler', () => {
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
      // Mock getFlowService to return our mock instance
      const originalModule = require('./flow.controller');
      originalModule.getFlowService = jest.fn().mockReturnValue(mockFlowService);

      mockFlowService.getPaymentStatus.mockResolvedValue(mockPaymentStatus);
      mockedAxios.post.mockResolvedValue({ status: 200 });

      jest.spyOn(Date, 'now').mockReturnValue(1000);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should process webhook successfully with valid metadata', async () => {
      mockRequest.body = { token: 'webhook-token-123' };

      (serviceRegistry.getSaaS as jest.Mock).mockReturnValue({
        serviceId: 'test-service',
        name: 'Test Service',
        webhookUrl: 'https://test.com/webhook',
        baseUrl: 'https://test.com',
      });

      await webhookConfirmHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockFlowService.getPaymentStatus).toHaveBeenCalledWith('webhook-token-123');
      expect(serviceRegistry.getSaaS).toHaveBeenCalledWith('test-service');
      expect(mockedAxios.post).toHaveBeenCalledWith('https://test.com/webhook', mockPaymentStatus, {
        headers: { 'Content-Type': 'application/json' },
        timeout: 10000,
      });
      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.send).toHaveBeenCalledWith('OK');

      expect(logger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'webhook_received',
          serviceId: 'test-service',
          token: 'webhook-token-123',
          commerceOrder: 'order-123',
          status: PaymentStatus.PAID,
          duration: 0,
        })
      );
    });

    it('should handle webhook without metadata', async () => {
      const statusWithoutMetadata = { ...mockPaymentStatus, optional: undefined };
      mockFlowService.getPaymentStatus.mockResolvedValue(statusWithoutMetadata);

      mockRequest.body = { token: 'webhook-token-123' };

      await webhookConfirmHandler(mockRequest as Request, mockResponse as Response, mockNext);

      // When optional is undefined, logger.warn is not called (only when parsing fails)
      expect(logger.warn).not.toHaveBeenCalled();

      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.send).toHaveBeenCalledWith('OK');
    });

    it('should handle invalid JSON in optional field', async () => {
      const statusWithInvalidMetadata = { ...mockPaymentStatus, optional: 'invalid-json' };
      mockFlowService.getPaymentStatus.mockResolvedValue(statusWithInvalidMetadata);

      mockRequest.body = { token: 'webhook-token-123' };

      await webhookConfirmHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(logger.warn).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'webhook_no_metadata',
        })
      );
    });

    it('should always respond OK even on errors', async () => {
      mockRequest.body = { token: 'webhook-token-123' };

      const error = new Error('Service error');
      mockFlowService.getPaymentStatus.mockRejectedValue(error);

      await webhookConfirmHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(logger.error).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'webhook_error',
        })
      );

      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.send).toHaveBeenCalledWith('OK');
    });

    it('should handle SaaS notification failure', async () => {
      mockRequest.body = { token: 'webhook-token-123' };

      (serviceRegistry.getSaaS as jest.Mock).mockReturnValue({
        serviceId: 'test-service',
        name: 'Test Service',
        webhookUrl: 'https://test.com/webhook',
        baseUrl: 'https://test.com',
      });

      // Mock axios.post to fail all retries
      const axiosError = new Error('Network error');
      mockedAxios.post.mockRejectedValue(axiosError);

      await webhookConfirmHandler(mockRequest as Request, mockResponse as Response, mockNext);

      // Should log error after all retries fail
      expect(logger.error).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'saas_notify_failed',
        })
      );

      // Should still respond OK to Flow
      expect(mockResponse.status).toHaveBeenCalledWith(200);
    });
  });

  describe('getPaymentStatusHandler', () => {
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
      (mockRequest as any).flowService = mockFlowService;
      mockFlowService.getPaymentStatus.mockResolvedValue(mockStatus);
    });

    it('should return payment status successfully', async () => {
      mockRequest.query = { token: 'status-token-123' };

      await getPaymentStatusHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockFlowService.getPaymentStatus).toHaveBeenCalledWith('status-token-123');
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: true,
        data: mockStatus,
      });
    });

    it('should return 400 for missing token', async () => {
      mockRequest.query = {};

      await getPaymentStatusHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(mockResponse.json).toHaveBeenCalledWith({ error: 'Token is required' });
    });

    it('should call next on service error', async () => {
      mockRequest.query = { token: 'status-token-123' };

      const error = new Error('Service error');
      mockFlowService.getPaymentStatus.mockRejectedValue(error);

      await getPaymentStatusHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe('createCustomerHandler', () => {
    const mockCustomerResponse = { customerId: 'customer-123' };

    beforeEach(() => {
      (mockRequest as any).flowService = mockFlowService;
      mockFlowService.createCustomer.mockResolvedValue(mockCustomerResponse);
    });

    it('should create customer successfully', async () => {
      mockRequest.body = {
        email: 'customer@example.com',
        name: 'Test Customer',
        externalId: 'ext-123',
      };

      await createCustomerHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockFlowService.createCustomer).toHaveBeenCalledWith({
        email: 'customer@example.com',
        name: 'Test Customer',
        externalId: 'ext-123',
      });

      expect(mockResponse.json).toHaveBeenCalledWith({
        success: true,
        data: {
          customerId: 'customer-123',
        },
      });
    });

    it('should call next on validation error', async () => {
      mockRequest.body = {
        email: 'invalid-email',
        // Missing name and externalId
      };

      await createCustomerHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });

    it('should call next on service error', async () => {
      mockRequest.body = {
        email: 'customer@example.com',
        name: 'Test Customer',
        externalId: 'ext-123',
      };

      const error = new Error('Service error');
      mockFlowService.createCustomer.mockRejectedValue(error);

      await createCustomerHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe('registerCustomerHandler', () => {
    const mockRegisterResponse = {
      token: 'register-token-123',
      url: 'https://flow.cl/register',
      customerId: 'customer-reg-123',
    };

    beforeEach(() => {
      (mockRequest as any).saaSConfig = {
        serviceId: 'test-service',
        name: 'Test Service',
        webhookUrl: 'https://test.com/webhook',
        baseUrl: 'https://test.com',
      };
      mockFlowService.registerCustomer.mockResolvedValue(mockRegisterResponse);
    });

    it('should register customer successfully', async () => {
      mockRequest.body = {
        email: 'register@example.com',
        name: 'Register Customer',
        externalId: 'ext-reg-123',
      };

      await registerCustomerHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockFlowService.registerCustomer).toHaveBeenCalledWith({
        email: 'register@example.com',
        name: 'Register Customer',
        externalId: 'ext-reg-123',
        urlReturn: 'https://test.com/subscription/register-return',
      });

      expect(mockResponse.json).toHaveBeenCalledWith({
        success: true,
        data: {
          token: 'register-token-123',
          url: 'https://flow.cl/register',
          customerId: 'customer-reg-123',
        },
      });
    });

    it('should handle optional parameters', async () => {
      mockRequest.body = {
        customerId: 'existing-customer-123',
        urlReturn: 'https://custom-return.com',
      };

      await registerCustomerHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockFlowService.registerCustomer).toHaveBeenCalledWith({
        email: '',
        customerId: 'existing-customer-123',
        name: undefined,
        externalId: undefined,
        urlReturn: 'https://custom-return.com',
      });
    });

    it('should call next on validation error', async () => {
      mockRequest.body = {
        email: 'invalid-email',
      };

      await registerCustomerHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });

    it('should call next on service error', async () => {
      mockRequest.body = {
        email: 'register@example.com',
        name: 'Register Customer',
        externalId: 'ext-reg-123',
      };

      const error = new Error('Service error');
      mockFlowService.registerCustomer.mockRejectedValue(error);

      await registerCustomerHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe('createSubscriptionHandler', () => {
    const mockSubscriptionResponse = {
      subscriptionId: 'sub-123',
      status: 'active',
      planId: 'plan-basic',
      customerId: 'customer-123',
    };

    beforeEach(() => {
      (mockRequest as any).flowService = mockFlowService;
      mockFlowService.createSubscription.mockResolvedValue(mockSubscriptionResponse);
    });

    it('should create subscription successfully', async () => {
      mockRequest.body = {
        customerId: 'customer-123',
        planId: 'plan-basic',
        trial_period_days: 7,
        start_date: '2024-01-01',
      };

      await createSubscriptionHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockFlowService.createSubscription).toHaveBeenCalledWith({
        customerId: 'customer-123',
        planId: 'plan-basic',
        trial_period_days: 7,
        start_date: '2024-01-01',
      });

      expect(mockResponse.json).toHaveBeenCalledWith({
        success: true,
        data: mockSubscriptionResponse,
      });
    });

    it('should handle optional parameters', async () => {
      mockRequest.body = {
        customerId: 'customer-123',
        planId: 'plan-basic',
      };

      await createSubscriptionHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockFlowService.createSubscription).toHaveBeenCalledWith({
        customerId: 'customer-123',
        planId: 'plan-basic',
        trial_period_days: undefined,
        start_date: undefined,
      });
    });

    it('should call next on validation error', async () => {
      mockRequest.body = {
        customerId: 'customer-123',
        // Missing planId
      };

      await createSubscriptionHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });

    it('should call next on service error', async () => {
      mockRequest.body = {
        customerId: 'customer-123',
        planId: 'plan-basic',
      };

      const error = new Error('Service error');
      mockFlowService.createSubscription.mockRejectedValue(error);

      await createSubscriptionHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe('getCustomerStatusHandler', () => {
    const mockCustomerStatus = {
      token: 'customer-status-token-123',
      status: 1,
      customerId: 'customer-123',
    };

    beforeEach(() => {
      mockFlowService.getCustomerRegisterStatus.mockResolvedValue(mockCustomerStatus);
    });

    it('should return customer status successfully', async () => {
      mockRequest.query = { token: 'customer-status-token-123' };

      await getCustomerStatusHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockFlowService.getCustomerRegisterStatus).toHaveBeenCalledWith(
        'customer-status-token-123'
      );
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: true,
        data: mockCustomerStatus,
      });
    });

    it('should return 400 for missing token', async () => {
      mockRequest.query = {};

      await getCustomerStatusHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(mockResponse.json).toHaveBeenCalledWith({ error: 'Token is required' });
    });

    it('should call next on service error', async () => {
      mockRequest.query = { token: 'customer-status-token-123' };

      const error = new Error('Service error');
      mockFlowService.getCustomerRegisterStatus.mockRejectedValue(error);

      await getCustomerStatusHandler(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe('healthHandler', () => {
    beforeEach(() => {
      (serviceRegistry.getFlowConfig as jest.Mock).mockReturnValue({
        apiKey: 'test-key',
        secretKey: 'test-secret',
        apiUrl: 'https://sandbox.flow.cl/api',
        baseUrl: 'https://test.com',
      });

      (serviceRegistry.getAllSaaS as jest.Mock).mockReturnValue([
        {
          serviceId: 'service-1',
          name: 'Service 1',
          webhookUrl: 'https://s1.com',
          baseUrl: 'https://s1.com',
        },
        {
          serviceId: 'service-2',
          name: 'Service 2',
          webhookUrl: 'https://s2.com',
          baseUrl: 'https://s2.com',
        },
      ]);
    });

    it('should return healthy status', () => {
      healthHandler(mockRequest as Request, mockResponse as Response);

      expect(mockResponse.json).toHaveBeenCalledWith({
        status: 'healthy',
        timestamp: expect.any(String),
        saasServices: 2,
        flowConfigured: true,
      });
    });

    it('should handle missing flow config', () => {
      (serviceRegistry.getFlowConfig as jest.Mock).mockReturnValue(null);

      healthHandler(mockRequest as Request, mockResponse as Response);

      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          flowConfigured: false,
        })
      );
    });
  });

  describe('serviceHealthHandler', () => {
    const mockCircuitStatus = {
      failures: 0,
      isOpen: false,
      resetTime: null,
    };

    beforeEach(() => {
      mockRequest.params = { serviceId: 'test-service' };
      (serviceRegistry.getSaaS as jest.Mock).mockReturnValue({
        serviceId: 'test-service',
        name: 'Test Service',
        webhookUrl: 'https://test.com/webhook',
        baseUrl: 'https://test.com',
      });
      mockFlowService.getHealthStatus.mockReturnValue(mockCircuitStatus);
    });

    it('should return service health successfully', () => {
      serviceHealthHandler(mockRequest as Request, mockResponse as Response);

      expect(mockResponse.json).toHaveBeenCalledWith({
        serviceId: 'test-service',
        name: 'Test Service',
        status: 'healthy',
        circuit: mockCircuitStatus,
      });
    });

    it('should return degraded status when circuit is open', () => {
      const openCircuit = { ...mockCircuitStatus, isOpen: true };
      mockFlowService.getHealthStatus.mockReturnValue(openCircuit);

      serviceHealthHandler(mockRequest as Request, mockResponse as Response);

      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'degraded',
        })
      );
    });

    it('should return 404 for unknown service', () => {
      (serviceRegistry.getSaaS as jest.Mock).mockReturnValue(undefined);

      serviceHealthHandler(mockRequest as Request, mockResponse as Response);

      expect(mockResponse.status).toHaveBeenCalledWith(404);
      expect(mockResponse.json).toHaveBeenCalledWith({ error: 'Service not found' });
    });
  });
});
