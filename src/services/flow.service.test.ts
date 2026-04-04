/**
 * Tests para flow.service.ts
 * Cobertura: FlowService, métodos de pago, suscripciones, clientes
 */
import { AxiosResponse } from 'axios';
import { FlowService } from './flow.service';
import { ResilientHttpClient } from '../utils/http-client';
import { PaymentStatus } from '../types';

// Mock ResilientHttpClient
jest.mock('../utils/http-client');
const MockedResilientHttpClient = ResilientHttpClient as jest.MockedClass<
  typeof ResilientHttpClient
>;

// Mock signParams
jest.mock('../utils/signature', () => ({
  signParams: jest.fn(),
}));

// Mock logger
jest.mock('../utils/logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

import { signParams } from '../utils/signature';
import { logger } from '../utils/logger';

describe('FlowService', () => {
  let mockHttpClient: jest.Mocked<ResilientHttpClient>;
  let service: FlowService;
  let mockSignParams: jest.MockedFunction<typeof signParams>;
  let mockLogger: any;

  const mockConfig = {
    apiKey: 'test-api-key',
    secretKey: 'test-secret-key',
    apiUrl: 'https://sandbox.flow.cl/api' as const,
    baseUrl: 'https://test.com',
  };

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup mock http client
    mockHttpClient = {
      post: jest.fn(),
      getCircuitStatus: jest.fn(),
    } as any;
    MockedResilientHttpClient.mockImplementation(() => mockHttpClient);

    mockSignParams = signParams as jest.MockedFunction<typeof signParams>;
    mockLogger = logger;

    service = new FlowService(mockConfig);
  });

  describe('constructor', () => {
    it('should create http client with correct config', () => {
      expect(MockedResilientHttpClient).toHaveBeenCalledWith(
        30000,
        expect.objectContaining({ maxRetries: 3, backoffMs: 1000 })
      );
    });

    it('should accept custom retry config', () => {
      const customConfig = {
        ...mockConfig,
        retryConfig: { maxRetries: 5, backoffMs: 2000 },
      };

      new FlowService(customConfig);

      expect(MockedResilientHttpClient).toHaveBeenCalledWith(
        30000,
        expect.objectContaining({ maxRetries: 5, backoffMs: 2000 })
      );
    });
  });

  describe('buildSignedBody', () => {
    it('should create URLSearchParams with params and signature', () => {
      const params = { apiKey: 'key', amount: 1000 };
      const signature = 'mock-signature';

      mockSignParams.mockReturnValue(signature);

      const result = (service as any).buildSignedBody(params);

      expect(mockSignParams).toHaveBeenCalledWith(params, mockConfig.secretKey);
      expect(result.get('apiKey')).toBe('key');
      expect(result.get('amount')).toBe('1000');
      expect(result.get('s')).toBe(signature);
    });

    it('should handle string and number values', () => {
      const params = { stringVal: 'test', numberVal: 123 };

      mockSignParams.mockReturnValue('sig');

      const result = (service as any).buildSignedBody(params);

      expect(result.get('stringVal')).toBe('test');
      expect(result.get('numberVal')).toBe('123');
    });
  });

  describe('createPayment', () => {
    const mockParams = {
      commerceOrder: 'order-123',
      subject: 'Test Payment',
      currency: 'CLP',
      amount: 10000,
      email: 'test@example.com',
      urlConfirmation: 'https://test.com/confirm',
      urlReturn: 'https://test.com/return',
    };

    const mockResponse: AxiosResponse = {
      data: {
        url: 'https://flow.cl/pay',
        token: 'payment-token-123',
        flowOrder: 12345,
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {} as any,
    };

    beforeEach(() => {
      mockSignParams.mockReturnValue('mock-sig');
      mockHttpClient.post.mockResolvedValue(mockResponse);
      jest.spyOn(Date, 'now').mockReturnValue(1000);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should create payment successfully', async () => {
      const result = await service.createPayment(mockParams);

      expect(mockSignParams).toHaveBeenCalledWith(
        expect.objectContaining({
          apiKey: mockConfig.apiKey,
          commerceOrder: mockParams.commerceOrder,
          subject: mockParams.subject,
          currency: mockParams.currency,
          amount: mockParams.amount,
          email: mockParams.email,
          urlConfirmation: mockParams.urlConfirmation,
          urlReturn: mockParams.urlReturn,
        }),
        mockConfig.secretKey
      );

      expect(mockHttpClient.post).toHaveBeenCalledWith(
        `${mockConfig.apiUrl}/payment/create`,
        expect.any(URLSearchParams)
      );

      expect(result).toEqual(mockResponse.data);
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'flow_payment_created',
          commerceOrder: mockParams.commerceOrder,
          flowOrder: mockResponse.data.flowOrder,
          duration: 0,
        })
      );
    });

    it('should include optional paymentMethod', async () => {
      const paramsWithMethod = { ...mockParams, paymentMethod: 1 };

      await service.createPayment(paramsWithMethod);

      expect(mockSignParams).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentMethod: 1,
        }),
        mockConfig.secretKey
      );
    });

    it('should include optional metadata as JSON string', async () => {
      const paramsWithOptional = {
        ...mockParams,
        optional: { customField: 'value' },
      };

      await service.createPayment(paramsWithOptional);

      expect(mockSignParams).toHaveBeenCalledWith(
        expect.objectContaining({
          optional: JSON.stringify({ customField: 'value' }),
        }),
        mockConfig.secretKey
      );
    });

    it('should log error and throw on failure', async () => {
      const error = new Error('Network error');
      mockHttpClient.post.mockRejectedValue(error);

      await expect(service.createPayment(mockParams)).rejects.toThrow(error);

      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'flow_payment_create_failed',
          commerceOrder: mockParams.commerceOrder,
        })
      );
    });
  });

  describe('createCustomer', () => {
    const mockParams = {
      email: 'customer@example.com',
      name: 'Test Customer',
      externalId: 'ext-123',
    };

    const mockResponse: AxiosResponse = {
      data: {
        customerId: 'customer-123',
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {} as any,
    };

    beforeEach(() => {
      mockSignParams.mockReturnValue('mock-sig');
      mockHttpClient.post.mockResolvedValue(mockResponse);
      jest.spyOn(Date, 'now').mockReturnValue(1000);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should create customer successfully', async () => {
      const result = await service.createCustomer(mockParams);

      expect(mockSignParams).toHaveBeenCalledWith(
        expect.objectContaining({
          apiKey: mockConfig.apiKey,
          name: mockParams.name,
          email: mockParams.email,
          externalId: mockParams.externalId,
        }),
        mockConfig.secretKey
      );

      expect(mockHttpClient.post).toHaveBeenCalledWith(
        `${mockConfig.apiUrl}/customer/create`,
        expect.any(URLSearchParams)
      );

      expect(result).toEqual(mockResponse.data);
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'flow_customer_created',
          email: mockParams.email,
          customerId: mockResponse.data.customerId,
          duration: 0,
        })
      );
    });

    it('should log error and throw on failure', async () => {
      const error = new Error('Customer creation failed');
      mockHttpClient.post.mockRejectedValue(error);

      await expect(service.createCustomer(mockParams)).rejects.toThrow(error);

      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'flow_customer_create_failed',
          email: mockParams.email,
        })
      );
    });
  });

  describe('getPaymentStatus', () => {
    const mockToken = 'payment-token-123';
    const mockResponse: AxiosResponse = {
      data: {
        token: mockToken,
        flowOrder: 12345,
        commerceOrder: 'order-123',
        requestDate: '2024-01-01',
        status: PaymentStatus.PAID,
        subject: 'Test Payment',
        currency: 'CLP',
        amount: 10000,
        payer: 'test@example.com',
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {} as any,
    };

    beforeEach(() => {
      mockSignParams.mockReturnValue('mock-sig');
      mockHttpClient.post.mockResolvedValue(mockResponse);
      jest.spyOn(Date, 'now').mockReturnValue(1000);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should get payment status successfully', async () => {
      const result = await service.getPaymentStatus(mockToken);

      expect(mockSignParams).toHaveBeenCalledWith(
        expect.objectContaining({
          apiKey: mockConfig.apiKey,
          token: mockToken,
        }),
        mockConfig.secretKey
      );

      expect(mockHttpClient.post).toHaveBeenCalledWith(
        `${mockConfig.apiUrl}/payment/getStatus`,
        expect.any(URLSearchParams)
      );

      expect(result).toEqual(mockResponse.data);
      expect(mockLogger.debug).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'flow_payment_status',
          token: mockToken,
          status: PaymentStatus.PAID,
          duration: 0,
        })
      );
    });

    it('should log error and throw on failure', async () => {
      const error = new Error('Status check failed');
      mockHttpClient.post.mockRejectedValue(error);

      await expect(service.getPaymentStatus(mockToken)).rejects.toThrow(error);

      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'flow_payment_status_failed',
          token: mockToken,
        })
      );
    });
  });

  describe('registerCustomer', () => {
    const mockParams = {
      email: 'register@example.com',
      name: 'Register Customer',
      externalId: 'ext-reg-123',
    };

    const mockResponse: AxiosResponse = {
      data: {
        token: 'register-token-123',
        url: 'https://flow.cl/register',
        customerId: 'customer-reg-123',
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {} as any,
    };

    beforeEach(() => {
      mockSignParams.mockReturnValue('mock-sig');
      mockHttpClient.post.mockResolvedValue(mockResponse);
      jest.spyOn(Date, 'now').mockReturnValue(1000);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should register customer successfully with default urlReturn', async () => {
      const result = await service.registerCustomer(mockParams);

      expect(mockSignParams).toHaveBeenCalledWith(
        expect.objectContaining({
          apiKey: mockConfig.apiKey,
          email: mockParams.email,
          name: mockParams.name,
          externalId: mockParams.externalId,
          url_return: `${mockConfig.baseUrl}/flow/register-return`,
        }),
        mockConfig.secretKey
      );

      expect(result).toEqual(mockResponse.data);
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'flow_customer_registered',
          email: mockParams.email,
          duration: 0,
        })
      );
    });

    it('should use custom urlReturn when provided', async () => {
      const paramsWithUrlReturn = {
        ...mockParams,
        urlReturn: 'https://custom-return.com',
      };

      await service.registerCustomer(paramsWithUrlReturn);

      expect(mockSignParams).toHaveBeenCalledWith(
        expect.objectContaining({
          url_return: 'https://custom-return.com',
        }),
        mockConfig.secretKey
      );
    });

    it('should handle optional parameters correctly', async () => {
      const minimalParams = {
        email: 'minimal@example.com',
      };

      await service.registerCustomer(minimalParams);

      expect(mockSignParams).toHaveBeenCalledWith(
        expect.objectContaining({
          apiKey: mockConfig.apiKey,
          email: 'minimal@example.com',
          url_return: `${mockConfig.baseUrl}/flow/register-return`,
        }),
        mockConfig.secretKey
      );
    });

    it('should log error and throw on failure', async () => {
      const error = new Error('Registration failed');
      mockHttpClient.post.mockRejectedValue(error);

      await expect(service.registerCustomer(mockParams)).rejects.toThrow(error);

      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'flow_customer_register_failed',
          email: mockParams.email,
        })
      );
    });
  });

  describe('getCustomerRegisterStatus', () => {
    const mockToken = 'register-token-123';
    const mockResponse: AxiosResponse = {
      data: {
        token: mockToken,
        status: 1,
        customerId: 'customer-123',
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {} as any,
    };

    beforeEach(() => {
      mockSignParams.mockReturnValue('mock-sig');
      mockHttpClient.post.mockResolvedValue(mockResponse);
      jest.spyOn(Date, 'now').mockReturnValue(1000);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should get customer register status successfully', async () => {
      const result = await service.getCustomerRegisterStatus(mockToken);

      expect(mockSignParams).toHaveBeenCalledWith(
        expect.objectContaining({
          apiKey: mockConfig.apiKey,
          token: mockToken,
        }),
        mockConfig.secretKey
      );

      expect(mockHttpClient.post).toHaveBeenCalledWith(
        `${mockConfig.apiUrl}/customer/getRegisterStatus`,
        expect.any(URLSearchParams)
      );

      expect(result).toEqual(mockResponse.data);
      expect(mockLogger.debug).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'flow_customer_status',
          token: mockToken,
          status: 1,
          duration: 0,
        })
      );
    });

    it('should log error and throw on failure', async () => {
      const error = new Error('Status check failed');
      mockHttpClient.post.mockRejectedValue(error);

      await expect(service.getCustomerRegisterStatus(mockToken)).rejects.toThrow(error);

      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'flow_customer_status_failed',
          token: mockToken,
        })
      );
    });
  });

  describe('createSubscription', () => {
    const mockParams = {
      customerId: 'customer-123',
      planId: 'plan-basic',
      trial_period_days: 7,
      start_date: '2024-01-01',
    };

    const mockResponse: AxiosResponse = {
      data: {
        subscriptionId: 'sub-123',
        status: 'active',
        planId: 'plan-basic',
        customerId: 'customer-123',
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {} as any,
    };

    beforeEach(() => {
      mockSignParams.mockReturnValue('mock-sig');
      mockHttpClient.post.mockResolvedValue(mockResponse);
      jest.spyOn(Date, 'now').mockReturnValue(1000);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should create subscription successfully', async () => {
      const result = await service.createSubscription(mockParams);

      expect(mockSignParams).toHaveBeenCalledWith(
        expect.objectContaining({
          apiKey: mockConfig.apiKey,
          planId: mockParams.planId,
          customerId: mockParams.customerId,
          trial_period_days: mockParams.trial_period_days,
          start_date: mockParams.start_date,
        }),
        mockConfig.secretKey
      );

      expect(mockHttpClient.post).toHaveBeenCalledWith(
        `${mockConfig.apiUrl}/subscription/create`,
        expect.any(URLSearchParams)
      );

      expect(result).toEqual(mockResponse.data);
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'flow_subscription_created',
          customerId: mockParams.customerId,
          planId: mockParams.planId,
          subscriptionId: mockResponse.data.subscriptionId,
          duration: 0,
        })
      );
    });

    it('should handle optional parameters', async () => {
      const minimalParams = {
        customerId: 'customer-123',
        planId: 'plan-basic',
      };

      await service.createSubscription(minimalParams);

      expect(mockSignParams).toHaveBeenCalledWith(
        expect.objectContaining({
          apiKey: mockConfig.apiKey,
          planId: minimalParams.planId,
          customerId: minimalParams.customerId,
        }),
        mockConfig.secretKey
      );

      // Should not include optional fields when undefined
      const callArgs = mockSignParams.mock.calls[0][0];
      expect(callArgs.trial_period_days).toBeUndefined();
      expect(callArgs.start_date).toBeUndefined();
    });

    it('should log detailed error on API failure', async () => {
      const error = new Error('Bad Request') as any;
      error.response = {
        status: 400,
        data: { message: 'Invalid plan' },
      };
      mockHttpClient.post.mockRejectedValue(error);

      await expect(service.createSubscription(mockParams)).rejects.toThrow(error);

      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'flow_subscription_create_api_error',
          customerId: mockParams.customerId,
          planId: mockParams.planId,
          status: 400,
          flowError: { message: 'Invalid plan' },
        })
      );

      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'flow_subscription_create_failed',
          customerId: mockParams.customerId,
          planId: mockParams.planId,
        })
      );
    });

    it('should log error and throw on generic failure', async () => {
      const error = new Error('Network error');
      mockHttpClient.post.mockRejectedValue(error);

      await expect(service.createSubscription(mockParams)).rejects.toThrow(error);

      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'flow_subscription_create_failed',
          customerId: mockParams.customerId,
          planId: mockParams.planId,
        })
      );
    });
  });

  describe('buildPaymentUrl', () => {
    it('should build correct payment URL', () => {
      const flowUrl = 'https://flow.cl/pay';
      const token = 'payment-token-123';

      const result = service.buildPaymentUrl(flowUrl, token);

      expect(result).toBe(`${flowUrl}?token=${token}`);
    });
  });

  describe('isPaid', () => {
    it('should return true for PAID status', () => {
      expect(service.isPaid(PaymentStatus.PAID)).toBe(true);
    });

    it('should return false for other statuses', () => {
      expect(service.isPaid(PaymentStatus.PENDING)).toBe(false);
      expect(service.isPaid(PaymentStatus.REJECTED)).toBe(false);
      expect(service.isPaid(PaymentStatus.CANCELLED)).toBe(false);
    });
  });

  describe('getHealthStatus', () => {
    it('should return circuit breaker status', () => {
      const mockStatus = {
        failures: 0,
        isOpen: false,
        resetTime: null,
      };

      mockHttpClient.getCircuitStatus.mockReturnValue(mockStatus);

      const result = service.getHealthStatus();

      expect(result).toEqual(mockStatus);
      expect(mockHttpClient.getCircuitStatus).toHaveBeenCalled();
    });
  });
});
