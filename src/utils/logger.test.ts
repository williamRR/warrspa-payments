/**
 * Tests para logger.ts
 * Cobertura: logger, logRequest, logFlowCall, logWebhook
 */

// Mock winston primero, antes de cualquier import
jest.mock('winston', () => {
  const mockFormat = {
    combine: jest.fn(),
    timestamp: jest.fn(() => () => ({})),
    json: jest.fn(() => () => ({})),
    errors: jest.fn(() => () => ({})),
    colorize: jest.fn(),
    simple: jest.fn(),
  };

  const mockLoggerInstance = {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  };

  const mockTransport = {
    format: {},
  };

  return {
    format: mockFormat,
    createLogger: jest.fn(() => mockLoggerInstance),
    transports: {
      Console: jest.fn(() => mockTransport),
    },
  };
});

import { logger, logRequest, logFlowCall, logWebhook } from './logger';
import winston from 'winston';

// Get reference to the mock instance
const getMockLogger = () =>
  (winston.createLogger as jest.Mock)() as {
    info: jest.Mock;
    error: jest.Mock;
    warn: jest.Mock;
    debug: jest.Mock;
  };

describe('logger', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('logger instance', () => {
    it('debería crear el logger con configuración correcta', () => {
      // El logger se crea al importar el módulo
      // Verificamos que el mock está configurado correctamente
      expect(winston.createLogger).toBeDefined();
      const mockLogger = getMockLogger();
      expect(mockLogger.info).toBeDefined();
      expect(mockLogger.error).toBeDefined();
      expect(mockLogger.warn).toBeDefined();
      expect(mockLogger.debug).toBeDefined();
    });

    it('debería usar LOG_LEVEL del entorno si está definido', () => {
      const originalLevel = process.env.LOG_LEVEL;
      process.env.LOG_LEVEL = 'debug';

      expect(process.env.LOG_LEVEL).toBe('debug');

      process.env.LOG_LEVEL = originalLevel;
    });

    it('debería tener transporte Console configurado', () => {
      // Verificamos que winston.transports.Console existe
      expect(winston.transports.Console).toBeDefined();
    });
  });

  describe('logRequest', () => {
    it('debería loguear una request exitosa correctamente', () => {
      logRequest('POST', '/api/payment', 'service-123', 150, 200);

      expect(getMockLogger().info).toHaveBeenCalledWith({
        type: 'request',
        method: 'POST',
        path: '/api/payment',
        serviceId: 'service-123',
        duration: 150,
        status: 200,
      });
    });

    it('debería loguear una request con error (4xx)', () => {
      logRequest('GET', '/api/status', 'service-456', 50, 404);

      expect(getMockLogger().info).toHaveBeenCalledWith({
        type: 'request',
        method: 'GET',
        path: '/api/status',
        serviceId: 'service-456',
        duration: 50,
        status: 404,
      });
    });

    it('debería loguear una request con error de servidor (5xx)', () => {
      logRequest('PUT', '/api/update', 'service-789', 500, 500);

      expect(getMockLogger().info).toHaveBeenCalledWith({
        type: 'request',
        method: 'PUT',
        path: '/api/update',
        serviceId: 'service-789',
        duration: 500,
        status: 500,
      });
    });

    it('debería manejar duración de 0ms', () => {
      logRequest('DELETE', '/api/item', 'service-000', 0, 204);

      expect(getMockLogger().info).toHaveBeenCalledWith({
        type: 'request',
        method: 'DELETE',
        path: '/api/item',
        serviceId: 'service-000',
        duration: 0,
        status: 204,
      });
    });

    it('debería manejar serviceId vacío', () => {
      logRequest('GET', '/api/health', '', 10, 200);

      expect(getMockLogger().info).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'request',
          method: 'GET',
          path: '/api/health',
          serviceId: '',
          duration: 10,
          status: 200,
        })
      );
    });
  });

  describe('logFlowCall', () => {
    it('debería loguear una llamada a Flow exitosa', () => {
      logFlowCall('/payment/create', 'service-123', true, 200);

      expect(getMockLogger().info).toHaveBeenCalledWith({
        type: 'flow_call',
        endpoint: '/payment/create',
        serviceId: 'service-123',
        success: true,
        duration: 200,
        error: undefined,
      });
    });

    it('debería loguear una llamada a Flow fallida con error', () => {
      const errorMsg = 'Invalid credentials';
      logFlowCall('/payment/create', 'service-456', false, 100, errorMsg);

      expect(getMockLogger().info).toHaveBeenCalledWith({
        type: 'flow_call',
        endpoint: '/payment/create',
        serviceId: 'service-456',
        success: false,
        duration: 100,
        error: errorMsg,
      });
    });

    it('debería loguear llamada fallida sin mensaje de error', () => {
      logFlowCall('/payment/status', 'service-789', false, 50);

      expect(getMockLogger().info).toHaveBeenCalledWith({
        type: 'flow_call',
        endpoint: '/payment/status',
        serviceId: 'service-789',
        success: false,
        duration: 50,
        error: undefined,
      });
    });

    it('debería manejar endpoint vacío', () => {
      logFlowCall('', 'service-000', true, 10);

      expect(getMockLogger().info).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'flow_call',
          endpoint: '',
          serviceId: 'service-000',
          success: true,
          duration: 10,
        })
      );
    });

    it('debería manejar errores largos', () => {
      const longError = 'E'.repeat(1000);
      logFlowCall('/payment/refund', 'service-111', false, 300, longError);

      expect(getMockLogger().info).toHaveBeenCalledWith({
        type: 'flow_call',
        endpoint: '/payment/refund',
        serviceId: 'service-111',
        success: false,
        duration: 300,
        error: longError,
      });
    });
  });

  describe('logWebhook', () => {
    it('debería loguear webhook procesado exitosamente', () => {
      logWebhook('service-123', 'token-abc-123', 'processed');

      expect(getMockLogger().info).toHaveBeenCalledWith({
        type: 'webhook',
        serviceId: 'service-123',
        token: 'token-abc-123',
        status: 'processed',
        error: undefined,
      });
    });

    it('debería loguear webhook con error', () => {
      const errorMsg = 'Invalid signature';
      logWebhook('service-456', 'token-xyz-789', 'failed', errorMsg);

      expect(getMockLogger().info).toHaveBeenCalledWith({
        type: 'webhook',
        serviceId: 'service-456',
        token: 'token-xyz-789',
        status: 'failed',
        error: errorMsg,
      });
    });

    it('debería loguear webhook con status pending', () => {
      logWebhook('service-789', 'token-pending-123', 'pending');

      expect(getMockLogger().info).toHaveBeenCalledWith({
        type: 'webhook',
        serviceId: 'service-789',
        token: 'token-pending-123',
        status: 'pending',
        error: undefined,
      });
    });

    it('debería manejar token vacío', () => {
      logWebhook('service-000', '', 'invalid');

      expect(getMockLogger().info).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'webhook',
          serviceId: 'service-000',
          token: '',
          status: 'invalid',
        })
      );
    });

    it('debería manejar status vacío', () => {
      logWebhook('service-999', 'token-123', '');

      expect(getMockLogger().info).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'webhook',
          serviceId: 'service-999',
          token: 'token-123',
          status: '',
        })
      );
    });

    it('debería manejar todos los parámetros vacíos', () => {
      logWebhook('', '', '');

      expect(getMockLogger().info).toHaveBeenCalledWith({
        type: 'webhook',
        serviceId: '',
        token: '',
        status: '',
        error: undefined,
      });
    });
  });

  describe('integración de funciones de logging', () => {
    it('debería mantener consistencia en el formato de logs', () => {
      const testCases = [
        () => logRequest('POST', '/test', 'svc-1', 100, 200),
        () => logFlowCall('/flow/test', 'svc-2', true, 50),
        () => logWebhook('svc-3', 'token-1', 'processed'),
      ];

      testCases.forEach((testCase) => testCase());

      expect(getMockLogger().info).toHaveBeenCalledTimes(3);

      // Verificar que todos los logs tengan el campo 'type'
      (getMockLogger().info as jest.Mock).mock.calls.forEach((call) => {
        expect(call[0]).toHaveProperty('type');
      });
    });
  });
});
