import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { errorHandler, notFoundHandler } from './error.middleware';
import { logger } from '../utils/logger';

// Mock the logger
jest.mock('../utils/logger');

describe('error.middleware', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();

    // Setup mock request
    mockReq = {
      path: '/test/path',
      method: 'POST',
    };

    // Setup mock response
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    // Setup mock next function
    mockNext = jest.fn();
  });

  describe('errorHandler', () => {
    it('should log error details', () => {
      const testError = new Error('Test error');
      errorHandler(testError, mockReq as Request, mockRes as Response, mockNext);

      expect(logger.error).toHaveBeenCalledWith({
        type: 'error',
        message: 'Test error',
        stack: testError.stack,
        path: '/test/path',
        method: 'POST',
      });
    });

    it('should log error with custom path and method', () => {
      mockReq = { path: '/api/v1/payments', method: 'GET' };
      const testError = new Error('API Error');
      errorHandler(testError, mockReq as Request, mockRes as Response, mockNext);

      expect(logger.error).toHaveBeenCalledWith({
        type: 'error',
        message: 'API Error',
        stack: testError.stack,
        path: '/api/v1/payments',
        method: 'GET',
      });
    });

    describe('Zod validation errors', () => {
      it('should return 400 status for ZodError', () => {
        const zodError = new ZodError([
          {
            code: 'invalid_type',
            expected: 'string',
            received: 'number',
            path: ['email'],
            message: 'Expected string, received number',
          },
        ]);

        errorHandler(zodError, mockReq as Request, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith({
          error: 'Validation error',
          details: [
            {
              path: 'email',
              message: 'Expected string, received number',
            },
          ],
        });
      });

      it('should handle multiple Zod validation errors', () => {
        const zodError = new ZodError([
          {
            code: 'invalid_type',
            expected: 'string',
            received: 'number',
            path: ['email'],
            message: 'Expected string, received number',
          },
          {
            code: 'too_small',
            minimum: 8,
            type: 'string',
            inclusive: true,
            path: ['password'],
            message: 'String must contain at least 8 character(s)',
          },
          {
            code: 'invalid_string',
            validation: 'url',
            path: ['webhookUrl'],
            message: 'Invalid url',
          },
        ]);

        errorHandler(zodError, mockReq as Request, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith({
          error: 'Validation error',
          details: [
            { path: 'email', message: 'Expected string, received number' },
            { path: 'password', message: 'String must contain at least 8 character(s)' },
            { path: 'webhookUrl', message: 'Invalid url' },
          ],
        });
      });

      it('should handle nested path in Zod errors', () => {
        const zodError = new ZodError([
          {
            code: 'invalid_type',
            expected: 'string',
            received: 'undefined',
            path: ['user', 'profile', 'name'],
            message: 'Required',
          },
        ]);

        errorHandler(zodError, mockReq as Request, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith({
          error: 'Validation error',
          details: [{ path: 'user.profile.name', message: 'Required' }],
        });
      });

      it('should handle ZodError with empty errors array', () => {
        const zodError = new ZodError([]);

        errorHandler(zodError, mockReq as Request, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith({
          error: 'Validation error',
          details: [],
        });
      });
    });

    describe('Circuit breaker errors', () => {
      it('should return 503 status for circuit breaker errors', () => {
        const circuitError = new Error('Circuit breaker is OPEN for Flow API');

        errorHandler(circuitError, mockReq as Request, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(503);
        expect(mockRes.json).toHaveBeenCalledWith({
          error: 'Service unavailable',
          message: 'Flow API is temporarily unavailable. Please try again later.',
        });
      });

      it('should detect circuit breaker error with different message', () => {
        const circuitError = new Error('Circuit breaker is OPEN - service timeout');

        errorHandler(circuitError, mockReq as Request, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(503);
        expect(mockRes.json).toHaveBeenCalledWith({
          error: 'Service unavailable',
          message: 'Flow API is temporarily unavailable. Please try again later.',
        });
      });

      it('should detect circuit breaker error case-insensitively', () => {
        const circuitError = new Error('Circuit breaker is OPEN');

        errorHandler(circuitError, mockReq as Request, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(503);
      });

      it('should handle generic error with similar message but not circuit breaker', () => {
        const error = new Error('The circuit is broken but not circuit breaker is OPEN');

        errorHandler(error, mockReq as Request, mockRes as Response, mockNext);

        // Should return 500, not 503
        expect(mockRes.status).toHaveBeenCalledWith(500);
      });
    });

    describe('Generic errors', () => {
      it('should return 500 status for generic errors in production', () => {
        const originalEnv = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';

        const genericError = new Error('Something went wrong');

        errorHandler(genericError, mockReq as Request, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(500);
        expect(mockRes.json).toHaveBeenCalledWith({
          error: 'Internal server error',
          message: 'Something went wrong',
        });

        process.env.NODE_ENV = originalEnv;
      });

      it('should return error message in development mode', () => {
        const originalEnv = process.env.NODE_ENV;
        process.env.NODE_ENV = 'development';

        const devError = new Error('Development error details');

        errorHandler(devError, mockReq as Request, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(500);
        expect(mockRes.json).toHaveBeenCalledWith({
          error: 'Internal server error',
          message: 'Development error details',
        });

        process.env.NODE_ENV = originalEnv;
      });

      it('should hide error message when NODE_ENV is not development', () => {
        const originalEnv = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';

        const prodError = new Error('Sensitive error details');

        errorHandler(prodError, mockReq as Request, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(500);
        expect(mockRes.json).toHaveBeenCalledWith({
          error: 'Internal server error',
          message: 'Something went wrong',
        });

        process.env.NODE_ENV = originalEnv;
      });

      it('should handle undefined NODE_ENV (default to production behavior)', () => {
        const originalEnv = process.env.NODE_ENV;
        delete process.env.NODE_ENV;

        const error = new Error('Error details');

        errorHandler(error, mockReq as Request, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(500);
        expect(mockRes.json).toHaveBeenCalledWith({
          error: 'Internal server error',
          message: 'Something went wrong',
        });

        process.env.NODE_ENV = originalEnv;
      });

      it('should handle error without message', () => {
        const error = new Error();
        // @ts-ignore - testing edge case
        error.message = undefined;

        errorHandler(error, mockReq as Request, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(500);
        expect(mockRes.json).toHaveBeenCalledWith({
          error: 'Internal server error',
          message: 'Something went wrong',
        });
      });

      it('should handle error with empty message', () => {
        const error = new Error('');

        errorHandler(error, mockReq as Request, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(500);
        expect(mockRes.json).toHaveBeenCalledWith({
          error: 'Internal server error',
          message: 'Something went wrong',
        });
      });

      it('should handle errors with stack traces', () => {
        const error = new Error('Error with stack');
        const stack = 'Error: Error with stack\n    at test.js:10:15';

        errorHandler(error, mockReq as Request, mockRes as Response, mockNext);

        expect(logger.error).toHaveBeenCalledWith(
          expect.objectContaining({
            stack: error.stack,
          })
        );
      });

      it('should handle errors without stack traces', () => {
        const error = new Error('Error without stack');
        // @ts-ignore - testing edge case
        error.stack = undefined;

        errorHandler(error, mockReq as Request, mockRes as Response, mockNext);

        expect(logger.error).toHaveBeenCalledWith(
          expect.objectContaining({
            message: 'Error without stack',
          })
        );
      });
    });

    describe('Edge cases', () => {
      it('should handle error with null message', () => {
        const error = new Error('test');
        // @ts-ignore
        error.message = null;

        errorHandler(error, mockReq as Request, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(500);
      });

      it('should handle error with undefined message property', () => {
        const error = {} as Error;
        // Mock the message property
        Object.defineProperty(error, 'message', {
          get: jest.fn(() => undefined),
          configurable: true,
        });

        errorHandler(error, mockReq as Request, mockRes as Response, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(500);
      });

      it('should prioritize ZodError over circuit breaker detection', () => {
        const zodError = new ZodError([
          {
            code: 'invalid_type',
            expected: 'string',
            received: 'number',
            path: ['field'],
            message: 'Invalid',
          },
        ]);

        errorHandler(zodError, mockReq as Request, mockRes as Response, mockNext);

        // Should be 400 (ZodError), not 503 (circuit breaker)
        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });

    describe('Request context', () => {
      it('should include request path in log', () => {
        mockReq = { path: '/custom/path', method: 'PUT' };
        const error = new Error('Test');

        errorHandler(error, mockReq as Request, mockRes as Response, mockNext);

        expect(logger.error).toHaveBeenCalledWith(
          expect.objectContaining({
            path: '/custom/path',
          })
        );
      });

      it('should include request method in log', () => {
        mockReq = { path: '/', method: 'DELETE' };
        const error = new Error('Test');

        errorHandler(error, mockReq as Request, mockRes as Response, mockNext);

        expect(logger.error).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'DELETE',
          })
        );
      });

      it('should handle request with undefined path', () => {
        mockReq = { path: undefined, method: 'GET' };
        const error = new Error('Test');

        errorHandler(error, mockReq as Request, mockRes as Response, mockNext);

        expect(logger.error).toHaveBeenCalledWith(
          expect.objectContaining({
            path: undefined,
          })
        );
      });

      it('should handle request with undefined method', () => {
        mockReq = { path: '/test', method: undefined };
        const error = new Error('Test');

        errorHandler(error, mockReq as Request, mockRes as Response, mockNext);

        expect(logger.error).toHaveBeenCalledWith(
          expect.objectContaining({
            method: undefined,
          })
        );
      });
    });
  });

  describe('notFoundHandler', () => {
    let mockReq: Partial<Request>;
    let mockRes: Partial<Response>;

    beforeEach(() => {
      mockReq = {
        path: '/non-existent-route',
      };

      mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
      };
    });

    it('should return 404 status', () => {
      notFoundHandler(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(404);
    });

    it('should return error object with path', () => {
      notFoundHandler(mockReq as Request, mockRes as Response);

      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Not found',
        path: '/non-existent-route',
      });
    });

    it('should handle different paths', () => {
      mockReq = { path: '/api/v1/unknown' };

      notFoundHandler(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Not found',
        path: '/api/v1/unknown',
      });
    });

    it('should handle root path', () => {
      mockReq = { path: '/' };

      notFoundHandler(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Not found',
        path: '/',
      });
    });

    it('should handle empty string path', () => {
      mockReq = { path: '' };

      notFoundHandler(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Not found',
        path: '',
      });
    });

    it('should handle complex paths with query strings', () => {
      mockReq = { path: '/api/search?q=test&limit=10' };

      notFoundHandler(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Not found',
        path: '/api/search?q=test&limit=10',
      });
    });

    it('should handle paths with special characters', () => {
      mockReq = { path: '/api/v1/items/123-abc_def' };

      notFoundHandler(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Not found',
        path: '/api/v1/items/123-abc_def',
      });
    });

    it('should handle undefined path', () => {
      mockReq = { path: undefined };

      notFoundHandler(mockReq as Request, mockRes as Response);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Not found',
        path: undefined,
      });
    });

    it('should not log anything (status is enough)', () => {
      notFoundHandler(mockReq as Request, mockRes as Response);

      expect(logger.error).not.toHaveBeenCalled();
      expect(logger.info).not.toHaveBeenCalled();
    });
  });

  describe('integration scenarios', () => {
    let mockReq: Partial<Request>;
    let mockRes: Partial<Response>;
    let mockNext: NextFunction;

    beforeEach(() => {
      jest.clearAllMocks();

      mockReq = {
        path: '/api/test',
        method: 'POST',
      };

      mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
      };

      mockNext = jest.fn();
    });

    it('should handle complete error handling workflow', () => {
      // Test error flow
      const error = new Error('Database connection failed');

      errorHandler(error, mockReq as Request, mockRes as Response, mockNext);

      expect(logger.error).toHaveBeenCalledTimes(1);
      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledTimes(1);
    });

    it('should handle not found with different HTTP methods', () => {
      const methods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];

      methods.forEach((method) => {
        mockReq = { path: `/api/${method.toLowerCase()}`, method: method as any };

        notFoundHandler(mockReq as Request, mockRes as Response);

        expect(mockRes.status).toHaveBeenCalledWith(404);
      });

      expect(mockRes.status).toHaveBeenCalledTimes(methods.length);
    });
  });
});
