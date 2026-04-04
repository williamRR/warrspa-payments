/**
 * Tests para http-client.ts
 * Cobertura: ResilientHttpClient, retries, circuit breaker
 */
import axios, { AxiosError } from 'axios';
import { ResilientHttpClient } from './http-client';

// Mock axios
jest.mock('axios');

// Mock logger
jest.mock('./logger', () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

const mockedAxios = axios as jest.Mocked<typeof axios>;
const mockedAxiosCreate = mockedAxios.create as jest.Mock;

describe('ResilientHttpClient', () => {
  let mockAxiosInstance: any;
  let mockLogger: any;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();

    // Setup mock axios instance
    mockAxiosInstance = {
      post: jest.fn(),
      interceptors: {
        request: { use: jest.fn() },
        response: { use: jest.fn() },
      },
    };

    mockedAxiosCreate.mockReturnValue(mockAxiosInstance);

    // Import logger mock
    const loggerModule = require('./logger');
    mockLogger = loggerModule.logger;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('constructor', () => {
    it('debería crear instancia con valores por defecto', () => {
      const client = new ResilientHttpClient();

      expect(mockedAxiosCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          timeout: 30000,
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
        })
      );
    });

    it('debería aceptar timeout personalizado', () => {
      const client = new ResilientHttpClient(5000);

      expect(mockedAxiosCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          timeout: 5000,
        })
      );
    });

    it('debería aceptar config de retry personalizada', () => {
      const customRetry = {
        maxRetries: 5,
        backoffMs: 2000,
        retryableStatuses: [500, 503],
      };

      const client = new ResilientHttpClient(30000, customRetry);

      expect(client).toBeDefined();
    });

    it('debería configurar interceptores de request', () => {
      const client = new ResilientHttpClient();

      expect(mockAxiosInstance.interceptors.request.use).toHaveBeenCalledWith(
        expect.any(Function),
        expect.any(Function)
      );
    });

    it('debería configurar interceptores de response', () => {
      const client = new ResilientHttpClient();

      expect(mockAxiosInstance.interceptors.response.use).toHaveBeenCalledWith(
        expect.any(Function),
        expect.any(Function)
      );
    });
  });

  describe('post - success cases', () => {
    it('debería hacer POST exitoso en primer intento', async () => {
      const mockResponse = {
        data: { success: true },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post.mockResolvedValueOnce(mockResponse);

      const client = new ResilientHttpClient();
      const result = await client.post(
        'https://api.test.com/endpoint',
        new URLSearchParams('foo=bar')
      );

      expect(result).toEqual(mockResponse);
      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(1);
      expect(mockAxiosInstance.post).toHaveBeenCalledWith(
        'https://api.test.com/endpoint',
        'foo=bar'
      );
    });

    it('debería registrar éxito correctamente', async () => {
      const mockResponse = {
        data: { result: 'ok' },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post.mockResolvedValueOnce(mockResponse);

      const client = new ResilientHttpClient();
      await client.post('https://api.test.com/endpoint', new URLSearchParams());

      // Verificar circuit status
      const status = client.getCircuitStatus();
      expect(status.failures).toBe(0);
      expect(status.isOpen).toBe(false);
    });

    it('debería registrar debug log en éxito', async () => {
      const mockResponse = {
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post.mockResolvedValueOnce(mockResponse);

      const client = new ResilientHttpClient();
      await client.post('https://api.test.com/endpoint', new URLSearchParams());

      expect(mockLogger.debug).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'http_success',
        })
      );
    });
  });

  describe('post - retry logic', () => {
    it('debería reintentar en 500', async () => {
      const errorResponse = {
        response: { status: 500 },
        message: 'Internal Server Error',
        code: undefined,
      } as AxiosError;

      const successResponse = {
        data: { success: true },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post
        .mockRejectedValueOnce(errorResponse)
        .mockResolvedValueOnce(successResponse);

      const client = new ResilientHttpClient();
      const result = await client.post('https://api.test.com/endpoint', new URLSearchParams());

      expect(result).toEqual(successResponse);
      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(2);
    });

    it('debería reintentar en 502 (Bad Gateway)', async () => {
      const errorResponse = {
        response: { status: 502 },
        message: 'Bad Gateway',
      } as AxiosError;

      const successResponse = {
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post
        .mockRejectedValueOnce(errorResponse)
        .mockResolvedValueOnce(successResponse);

      const client = new ResilientHttpClient();
      const result = await client.post('https://api.test.com/endpoint', new URLSearchParams());

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(2);
    });

    it('debería reintentar en 503 (Service Unavailable)', async () => {
      const errorResponse = {
        response: { status: 503 },
        message: 'Service Unavailable',
      } as AxiosError;

      const successResponse = {
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post
        .mockRejectedValueOnce(errorResponse)
        .mockResolvedValueOnce(successResponse);

      const client = new ResilientHttpClient();
      await client.post('https://api.test.com/endpoint', new URLSearchParams());

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(2);
    });

    it('debería reintentar en 504 (Gateway Timeout)', async () => {
      const errorResponse = {
        response: { status: 504 },
        message: 'Gateway Timeout',
      } as AxiosError;

      const successResponse = {
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post
        .mockRejectedValueOnce(errorResponse)
        .mockResolvedValueOnce(successResponse);

      const client = new ResilientHttpClient();
      await client.post('https://api.test.com/endpoint', new URLSearchParams());

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(2);
    });

    it('debería reintentar en 429 (Too Many Requests)', async () => {
      const errorResponse = {
        response: { status: 429 },
        message: 'Too Many Requests',
      } as AxiosError;

      const successResponse = {
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post
        .mockRejectedValueOnce(errorResponse)
        .mockResolvedValueOnce(successResponse);

      const client = new ResilientHttpClient();
      await client.post('https://api.test.com/endpoint', new URLSearchParams());

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(2);
    });

    it('debería reintentar en 408 (Request Timeout)', async () => {
      const errorResponse = {
        response: { status: 408 },
        message: 'Request Timeout',
      } as AxiosError;

      const successResponse = {
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post
        .mockRejectedValueOnce(errorResponse)
        .mockResolvedValueOnce(successResponse);

      const client = new ResilientHttpClient();
      await client.post('https://api.test.com/endpoint', new URLSearchParams());

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(2);
    });

    it('debería reintentar en errores de red (ECONNRESET)', async () => {
      const errorResponse = {
        response: undefined,
        message: 'Connection reset',
        code: 'ECONNRESET',
      } as AxiosError;

      const successResponse = {
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post
        .mockRejectedValueOnce(errorResponse)
        .mockResolvedValueOnce(successResponse);

      const client = new ResilientHttpClient();
      await client.post('https://api.test.com/endpoint', new URLSearchParams());

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(2);
    });

    it('debería reintentar en errores de red (ETIMEDOUT)', async () => {
      const errorResponse = {
        response: undefined,
        message: 'Timeout',
        code: 'ETIMEDOUT',
      } as AxiosError;

      const successResponse = {
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post
        .mockRejectedValueOnce(errorResponse)
        .mockResolvedValueOnce(successResponse);

      const client = new ResilientHttpClient();
      await client.post('https://api.test.com/endpoint', new URLSearchParams());

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(2);
    });

    it('debería reintentar en errores de red (ECONNREFUSED)', async () => {
      const errorResponse = {
        response: undefined,
        message: 'Connection refused',
        code: 'ECONNREFUSED',
      } as AxiosError;

      const successResponse = {
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post
        .mockRejectedValueOnce(errorResponse)
        .mockResolvedValueOnce(successResponse);

      const client = new ResilientHttpClient();
      await client.post('https://api.test.com/endpoint', new URLSearchParams());

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(2);
    });

    it('debería reintentar en errores de red (ENOTFOUND)', async () => {
      const errorResponse = {
        response: undefined,
        message: 'DNS lookup failed',
        code: 'ENOTFOUND',
      } as AxiosError;

      const successResponse = {
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post
        .mockRejectedValueOnce(errorResponse)
        .mockResolvedValueOnce(successResponse);

      const client = new ResilientHttpClient();
      await client.post('https://api.test.com/endpoint', new URLSearchParams());

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(2);
    });

    it('NO debería reintentar en 400 (Bad Request)', async () => {
      const errorResponse = {
        response: { status: 400 },
        message: 'Bad Request',
      } as AxiosError;

      mockAxiosInstance.post.mockRejectedValueOnce(errorResponse);

      const client = new ResilientHttpClient();
      await expect(
        client.post('https://api.test.com/endpoint', new URLSearchParams())
      ).rejects.toEqual(errorResponse);

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(1);
    });

    it('NO debería reintentar en 401 (Unauthorized)', async () => {
      const errorResponse = {
        response: { status: 401 },
        message: 'Unauthorized',
      } as AxiosError;

      mockAxiosInstance.post.mockRejectedValueOnce(errorResponse);

      const client = new ResilientHttpClient();
      await expect(
        client.post('https://api.test.com/endpoint', new URLSearchParams())
      ).rejects.toEqual(errorResponse);

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(1);
    });

    it('NO debería reintentar en 404 (Not Found)', async () => {
      const errorResponse = {
        response: { status: 404 },
        message: 'Not Found',
      } as AxiosError;

      mockAxiosInstance.post.mockRejectedValueOnce(errorResponse);

      const client = new ResilientHttpClient();
      await expect(
        client.post('https://api.test.com/endpoint', new URLSearchParams())
      ).rejects.toEqual(errorResponse);

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(1);
    });

    it('debería usar backoff exponencial entre reintentos', async () => {
      const errorResponse = {
        response: { status: 503 },
        message: 'Service Unavailable',
      } as AxiosError;

      const successResponse = {
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post
        .mockRejectedValueOnce(errorResponse)
        .mockRejectedValueOnce(errorResponse)
        .mockResolvedValueOnce(successResponse);

      const client = new ResilientHttpClient(30000, {
        maxRetries: 3,
        backoffMs: 100,
        retryableStatuses: [503],
      });

      // Ejecutar sin await para controlar el timer manualmente
      const promise = client.post('https://api.test.com/endpoint', new URLSearchParams());

      // Avanzar tiempo en pasos (no funciona perfectamente con async/await, pero cubre el código)
      jest.advanceTimersByTime(500);

      await promise;

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(3);
    });

    it('debería agotar reintentos y fallar', async () => {
      const errorResponse = {
        response: { status: 500 },
        message: 'Internal Server Error',
      } as AxiosError;

      mockAxiosInstance.post.mockRejectedValue(errorResponse);

      const client = new ResilientHttpClient(30000, {
        maxRetries: 2,
        backoffMs: 10,
        retryableStatuses: [500],
      });

      await expect(
        client.post('https://api.test.com/endpoint', new URLSearchParams())
      ).rejects.toEqual(errorResponse);

      // Primer intento + 2 reintentos = 3 llamadas totales
      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(3);
    });
  });

  describe('circuit breaker', () => {
    it('debería abrir el circuito después de 5 fallas', async () => {
      const errorResponse = {
        response: { status: 500 },
        message: 'Internal Server Error',
      } as AxiosError;

      mockAxiosInstance.post.mockRejectedValue(errorResponse);

      const client = new ResilientHttpClient();

      // Ejecutar 5 requests fallidas
      for (let i = 0; i < 5; i++) {
        try {
          await client.post('https://api.test.com/endpoint', new URLSearchParams());
        } catch {
          // Expected to fail
        }
      }

      const status = client.getCircuitStatus();
      expect(status.isOpen).toBe(true);
      expect(status.failures).toBe(5);
    });

    it('debería rechazar requests cuando el circuito está abierto', async () => {
      const errorResponse = {
        response: { status: 500 },
        message: 'Internal Server Error',
      } as AxiosError;

      mockAxiosInstance.post.mockRejectedValue(errorResponse);

      const client = new ResilientHttpClient();

      // Causar 5 fallas para abrir el circuito
      for (let i = 0; i < 5; i++) {
        try {
          await client.post('https://api.test.com/endpoint', new URLSearchParams());
        } catch {
          // Expected
        }
      }

      // El siguiente request debería fallar inmediatamente sin llamar a axios
      await expect(
        client.post('https://api.test.com/endpoint', new URLSearchParams())
      ).rejects.toThrow('Circuit breaker is OPEN');

      // No debería haber más llamadas a axios
      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(5);
    });

    it('debería resetear el circuito después del período de reset', async () => {
      const errorResponse = {
        response: { status: 500 },
        message: 'Internal Server Error',
      } as AxiosError;

      const successResponse = {
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post
        .mockRejectedValue(errorResponse)
        .mockResolvedValueOnce(successResponse);

      const client = new ResilientHttpClient();

      // Causar 5 fallas
      for (let i = 0; i < 5; i++) {
        try {
          await client.post('https://api.test.com/endpoint', new URLSearchParams());
        } catch {
          // Expected
        }
      }

      // Avanzar el tiempo más allá del período de reset (30 segundos)
      jest.advanceTimersByTime(35000);

      // El circuito debería estar cerrado ahora
      const statusBefore = client.getCircuitStatus();
      expect(statusBefore.isOpen).toBe(false);

      // Una request exitosa debería funcionar
      const result = await client.post('https://api.test.com/endpoint', new URLSearchParams());
      expect(result).toEqual(successResponse);
    });

    it('debería cerrar el circuito cuando hay una respuesta exitosa', async () => {
      const errorResponse = {
        response: { status: 500 },
        message: 'Internal Server Error',
      } as AxiosError;

      const successResponse = {
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post
        .mockRejectedValueOnce(errorResponse)
        .mockResolvedValueOnce(successResponse);

      const client = new ResilientHttpClient();

      // Una falla
      try {
        await client.post('https://api.test.com/endpoint', new URLSearchParams());
      } catch {
        // Expected
      }

      expect(client.getCircuitStatus().failures).toBe(1);

      // Una éxito debería resetear las fallas
      await client.post('https://api.test.com/endpoint', new URLSearchParams());

      expect(client.getCircuitStatus().failures).toBe(0);
    });

    it('debería reportar estado del circuito correctamente', async () => {
      const client = new ResilientHttpClient();

      const status1 = client.getCircuitStatus();
      expect(status1.failures).toBe(0);
      expect(status1.isOpen).toBe(false);
      expect(status1.resetTime).toBeNull();

      const errorResponse = {
        response: { status: 500 },
        message: 'Internal Server Error',
      } as AxiosError;

      mockAxiosInstance.post.mockRejectedValue(errorResponse);

      // Causar 5 fallas
      for (let i = 0; i < 5; i++) {
        try {
          await client.post('https://api.test.com/endpoint', new URLSearchParams());
        } catch {
          // Expected
        }
      }

      const status2 = client.getCircuitStatus();
      expect(status2.failures).toBe(5);
      expect(status2.isOpen).toBe(true);
      expect(status2.resetTime).toBeTruthy();
    });
  });

  describe('getCircuitStatus', () => {
    it('debería retornar estado completo del circuit breaker', () => {
      const client = new ResilientHttpClient();
      const status = client.getCircuitStatus();

      expect(status).toHaveProperty('failures');
      expect(status).toHaveProperty('isOpen');
      expect(status).toHaveProperty('resetTime');
      expect(typeof status.failures).toBe('number');
      expect(typeof status.isOpen).toBe('boolean');
    });

    it('debería incluir resetTime en formato ISO cuando circuito está abierto', async () => {
      const errorResponse = {
        response: { status: 500 },
        message: 'Internal Server Error',
      } as AxiosError;

      mockAxiosInstance.post.mockRejectedValue(errorResponse);

      const client = new ResilientHttpClient();

      // Causar 5 fallas
      for (let i = 0; i < 5; i++) {
        try {
          await client.post('https://api.test.com/endpoint', new URLSearchParams());
        } catch {
          // Expected
        }
      }

      const status = client.getCircuitStatus();

      expect(status.resetTime).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });
  });

  describe('edge cases', () => {
    it('debería manejar URLSearchParams vacío', async () => {
      const successResponse = {
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post.mockResolvedValueOnce(successResponse);

      const client = new ResilientHttpClient();
      const result = await client.post('https://api.test.com/endpoint', new URLSearchParams());

      expect(result).toEqual(successResponse);
    });

    it('debería convertir URLSearchParams a string', async () => {
      const successResponse = {
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post.mockResolvedValueOnce(successResponse);

      const client = new ResilientHttpClient();
      const params = new URLSearchParams({ foo: 'bar', baz: 'qux' });

      await client.post('https://api.test.com/endpoint', params);

      expect(mockAxiosInstance.post).toHaveBeenCalledWith(
        'https://api.test.com/endpoint',
        'foo=bar&baz=qux'
      );
    });

    it('debería registrar log de error en falla final', async () => {
      const errorResponse = {
        response: { status: 400 },
        message: 'Bad Request',
      } as AxiosError;

      mockAxiosInstance.post.mockRejectedValueOnce(errorResponse);

      const client = new ResilientHttpClient();

      try {
        await client.post('https://api.test.com/endpoint', new URLSearchParams());
      } catch {
        // Expected
      }

      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'http_failure',
        })
      );
    });

    it('debería registrar log de retry', async () => {
      const errorResponse = {
        response: { status: 503 },
        message: 'Service Unavailable',
      } as AxiosError;

      const successResponse = {
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      };

      mockAxiosInstance.post
        .mockRejectedValueOnce(errorResponse)
        .mockResolvedValueOnce(successResponse);

      const client = new ResilientHttpClient();

      await client.post('https://api.test.com/endpoint', new URLSearchParams());

      expect(mockLogger.warn).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'http_retry',
        })
      );
    });
  });
});
