# Deploy a Vercel + CI + Tests Exhaustivos - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:headless-agents-workflow to implement this plan. Claude planifica y orquesta, agents headless ejecutan tareas repetitivas (escribir tests, configurar archivos), review entre tasks. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrar el servicio flow-wrapper de Docker/Fedora a Vercel serverless, agregar tests exhaustivos con 90%+ cobertura, e integrar CI completo del repo .github.

**Architecture:** Vercel maneja deploy automático (preview en PRs, production en main), GitHub Actions ejecuta CI completo (lint → test/security → sonarqube) como quality gate, Jest + Supertest para tests exhaustivos.

**Tech Stack:** Vercel (serverless), GitHub Actions (reusable workflows), Jest + Supertest, ts-jest, ESLint, Prettier, SonarQube.

---

## Phase 1: Configuración Base de Tests

### Task 1: Configurar Jest

**Files:**
- Create: `jest.config.js`
- Create: `jest.setup.js`
- Modify: `package.json`

- [ ] **Step 1: Create jest.config.js**

```javascript
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/*.test.ts'],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
    '!src/index.ts',
  ],
  coverageThreshold: {
    global: {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
  },
  coverageReporters: ['text', 'lcov', 'html'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  verbose: true,
};
```

- [ ] **Step 2: Create jest.setup.js**

```javascript
// Mock de variables de entorno para tests
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'error';

// Mock de winston para evitar logs en tests
jest.mock('winston', () => ({
  createLogger: jest.fn(() => ({
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  })),
  format: {
    combine: jest.fn(),
    timestamp: jest.fn(),
    json: jest.fn(),
    errors: jest.fn(),
    colorize: jest.fn(),
    simple: jest.fn(),
  },
  transports: {
    Console: jest.fn(),
  },
}));

// Timeout global para async operations
jest.setTimeout(10000);
```

- [ ] **Step 3: Add test scripts to package.json**

Run: `cat package.json` (to read current content)
Add to scripts section:
```json
"test": "jest",
"test:watch": "jest --watch",
"test:coverage": "jest --coverage",
"test:ci": "jest --ci --coverage --maxWorkers=2"
```

- [ ] **Step 4: Install Jest dependencies**

Run: `npm install --save-dev jest ts-jest @types/jest supertest @types/supertester`
Expected: Packages installed successfully

- [ ] **Step 5: Verify Jest config**

Run: `npm test -- --passWithNoTests`
Expected: "No tests found" (config is working)

- [ ] **Step 6: Commit**

Run: `git add jest.config.js jest.setup.js package.json package-lock.json && git commit -m "test: configure Jest with coverage threshold"`

---

### Task 2: Configurar ESLint y Prettier

**Files:**
- Create: `.eslintrc.js`
- Create: `.prettierrc`
- Modify: `package.json`

- [ ] **Step 1: Create .eslintrc.js**

```javascript
module.exports = {
  parser: '@typescript-eslint/parser',
  parserOptions: {
    project: 'tsconfig.json',
    tsconfigRootDir: __dirname,
    sourceType: 'module',
  },
  plugins: ['@typescript-eslint'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
  ],
  root: true,
  env: {
    node: true,
    jest: true,
  },
  ignorePatterns: ['.eslintrc.js', 'dist'],
  rules: {
    '@typescript-eslint/interface-name-prefix': 'off',
    '@typescript-eslint/explicit-function-return-type': 'off',
    '@typescript-eslint/explicit-module-boundary-types': 'off',
    '@typescript-eslint/no-explicit-any': 'warn',
  },
};
```

- [ ] **Step 2: Create .prettierrc**

```json
{
  "singleQuote": true,
  "trailingComma": "es5",
  "tabWidth": 2,
  "semi": true,
  "printWidth": 100
}
```

- [ ] **Step 3: Add lint scripts to package.json**

Add to scripts section:
```json
"lint": "eslint src --ext .ts",
"lint:fix": "eslint src --ext .ts --fix",
"format": "prettier --write \"src/**/*.ts\"",
"format:check": "prettier --check \"src/**/*.ts\""
```

- [ ] **Step 4: Install ESLint and Prettier dependencies**

Run: `npm install --save-dev prettier eslint-config-prettier eslint-plugin-prettier`
Expected: Packages installed successfully

- [ ] **Step 5: Verify linting**

Run: `npm run lint`
Expected: ESLint runs without errors (may have warnings)

- [ ] **Step 6: Commit**

Run: `git add .eslintrc.js .prettierrc package.json package-lock.json && git commit -m "config: add ESLint and Prettier configuration"`

---

### Task 3: Configurar SonarQube

**Files:**
- Create: `sonar-project.properties`

- [ ] **Step 1: Create sonar-project.properties**

```properties
sonar.projectKey=flow-wrapper
sonar.organization=williamrr
sonar.sources=src
sonar.tests=src
sonar.test.inclusions=**/*.test.ts
sonar.coverage.jacoco.xmlReportPaths=coverage/lcov.info
sonar.testExecutionReportPaths=coverage/test-report.xml
sonar.typescript.lcov.reportPaths=coverage/lcov.info
sonar.sourceEncoding=UTF-8
```

- [ ] **Step 2: Commit**

Run: `git add sonar-project.properties && git commit -m "config: add SonarQube configuration"`

---

## Phase 2: Eliminar Redis

### Task 4: Remover dependencia de Redis

**Files:**
- Modify: `package.json`
- Modify: `src/types/index.ts`
- Modify: `.env.example`

- [ ] **Step 1: Remove ioredis from package.json**

Run: `npm uninstall ioredis`
Expected: Package removed successfully

- [ ] **Step 2: Remove redisUrl from types**

In `src/types/index.ts`, remove line 119: `redisUrl?: string;`

- [ ] **Step 3: Remove Redis from .env.example**

Remove lines 35-36 from `.env.example`:
```
# Opcional: Redis para cache y colas
# REDIS_URL=redis://localhost:6379
```

- [ ] **Step 4: Commit**

Run: `git add package.json package-lock.json src/types/index.ts .env.example && git commit -m "refactor: remove Redis dependency (not used)"`

---

## Phase 3: Tests de Utilidades

### Task 5: Tests del Logger

**Files:**
- Create: `src/utils/logger.test.ts`

- [ ] **Step 1: Create logger.test.ts**

```typescript
import { logger, logRequest, logFlowCall, logWebhook } from './logger';

describe('Logger', () => {
  it('should export logger instance', () => {
    expect(logger).toBeDefined();
    expect(typeof logger.info).toBe('function');
    expect(typeof logger.error).toBe('function');
    expect(typeof logger.warn).toBe('function');
    expect(typeof logger.debug).toBe('function');
  });

  it('should log request data', () => {
    expect(() => logRequest('POST', '/api/test', 'service-1', 100, 200)).not.toThrow();
  });

  it('should log Flow call', () => {
    expect(() => logFlowCall('/payment/create', 'service-1', true, 500)).not.toThrow();
    expect(() => logFlowCall('/payment/create', 'service-1', false, 500, 'timeout')).not.toThrow();
  });

  it('should log webhook event', () => {
    expect(() => logWebhook('service-1', 'token-123', 'paid')).not.toThrow();
    expect(() => logWebhook('service-1', 'token-123', 'failed', 'invalid')).not.toThrow();
  });
});
```

- [ ] **Step 2: Run test**

Run: `npm test -- logger.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 3: Commit**

Run: `git add src/utils/logger.test.ts && git commit -m "test: add logger tests"`

---

### Task 6: Tests de Signature

**Files:**
- Create: `src/utils/signature.test.ts`

- [ ] **Step 1: Create signature.test.ts**

```typescript
import { signParams, verifyWebhookSignature, generateOrderId } from './signature';

describe('signParams', () => {
  const secretKey = 'test-secret-key';

  it('should sign parameters correctly', () => {
    const params = { amount: 1000, currency: 'CLP', orderId: '123' };
    const signature = signParams(params, secretKey);

    expect(signature).toBeDefined();
    expect(typeof signature).toBe('string');
    expect(signature.length).toBe(64); // SHA256 hex length
  });

  it('should produce consistent signatures for same input', () => {
    const params = { amount: 1000, currency: 'CLP' };
    const sig1 = signParams(params, secretKey);
    const sig2 = signParams(params, secretKey);

    expect(sig1).toBe(sig2);
  });

  it('should handle different parameter orders', () => {
    const params1 = { b: 2, a: 1 };
    const params2 = { a: 1, b: 2 };
    const sig1 = signParams(params1, secretKey);
    const sig2 = signParams(params2, secretKey);

    expect(sig1).toBe(sig2);
  });

  it('should handle number values', () => {
    const params = { amount: 1000 };
    const signature = signParams(params, secretKey);

    expect(signature).toBeDefined();
  });
});

describe('verifyWebhookSignature', () => {
  const secretKey = 'test-secret-key';

  it('should verify valid signature', () => {
    const params = { token: 'abc123', status: '2' };
    const signature = signParams(params, secretKey);

    const isValid = verifyWebhookSignature(params, signature, secretKey);
    expect(isValid).toBe(true);
  });

  it('should reject invalid signature', () => {
    const params = { token: 'abc123', status: '2' };
    const wrongSignature = 'invalid-signature';

    const isValid = verifyWebhookSignature(params, wrongSignature, secretKey);
    expect(isValid).toBe(false);
  });

  it('should handle empty payload', () => {
    const params = {};
    const signature = signParams(params, secretKey);

    const isValid = verifyWebhookSignature(params, signature, secretKey);
    expect(isValid).toBe(true);
  });
});

describe('generateOrderId', () => {
  it('should generate order ID with service prefix', () => {
    const orderId = generateOrderId('myservice');
    expect(orderId).toMatch(/^MYSERVICE-\d+-\d{4}$/);
  });

  it('should generate unique order IDs', () => {
    const id1 = generateOrderId('service');
    const id2 = generateOrderId('service');

    expect(id1).not.toBe(id2);
  });

  it('should uppercase service ID', () => {
    const orderId = generateOrderId('myservice');
    expect(orderId).toContain('MYSERVICE');
  });
});
```

- [ ] **Step 2: Run test**

Run: `npm test -- signature.test.ts`
Expected: PASS (10 tests)

- [ ] **Step 3: Commit**

Run: `git add src/utils/signature.test.ts && git commit -m "test: add signature utility tests"`

---

### Task 7: Tests del HTTP Client

**Files:**
- Create: `src/utils/http-client.test.ts`

- [ ] **Step 1: Create http-client.test.ts**

```typescript
import { ResilientHttpClient } from './http-client';
import axios from 'axios';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('ResilientHttpClient', () => {
  let client: ResilientHttpClient;

  beforeEach(() => {
    jest.clearAllMocks();
    client = new ResilientHttpClient(5000, { maxRetries: 2, backoffMs: 100 });
  });

  it('should create axios instance with timeout', () => {
    expect(mockedAxios.create).toHaveBeenCalledWith(
      expect.objectContaining({ timeout: 5000 })
    );
  });

  it('should successfully post data', async () => {
    const mockResponse = { data: { success: true }, status: 200 };
    mockedAxios.create.mockReturnValueOnce({
      post: jest.fn().mockResolvedValueOnce(mockResponse),
      interceptors: {
        request: { use: jest.fn() },
        response: { use: jest.fn() },
      },
    } as any);

    const testClient = new ResilientHttpClient();
    const data = new URLSearchParams({ test: 'value' });

    await expect(testClient.post('http://test.com', data)).resolves.toEqual(mockResponse);
  });

  it('should throw on circuit breaker open', async () => {
    const testClient = new ResilientHttpClient();

    // Force circuit open
    for (let i = 0; i < 10; i++) {
      try {
        await testClient.post('http://test.com', new URLSearchParams());
      } catch (e) {
        // Expected to fail
      }
    }

    // Now circuit should be open
    await expect(testClient.post('http://test.com', new URLSearchParams()))
      .rejects.toThrow('Circuit breaker is OPEN');
  });

  it('should return circuit status', () => {
    const status = client.getCircuitStatus();

    expect(status).toHaveProperty('failures');
    expect(status).toHaveProperty('isOpen');
    expect(status).toHaveProperty('resetTime');
  });
});
```

- [ ] **Step 2: Run test**

Run: `npm test -- http-client.test.ts`
Expected: PASS (5 tests)

- [ ] **Step 3: Commit**

Run: `git add src/utils/http-client.test.ts && git commit -m "test: add HTTP client tests"`

---

## Phase 4: Tests del Registry

### Task 8: Tests del Service Registry

**Files:**
- Create: `src/registry/service.registry.test.ts`

- [ ] **Step 1: Create service.registry.test.ts**

```typescript
import { serviceRegistry } from './service.registry';
import { FlowConfig, SaaSConfig } from '../types';

describe('ServiceRegistry', () => {
  const mockFlowConfig: FlowConfig = {
    apiKey: 'test-api-key',
    secretKey: 'test-secret-key',
    apiUrl: 'https://sandbox.flow.cl/api',
    baseUrl: 'http://localhost:3000',
  };

  const mockSaaSConfig: SaaSConfig = {
    serviceId: 'test-saas',
    name: 'Test SaaS',
    webhookUrl: 'http://localhost:3001/webhooks/payment',
    baseUrl: 'http://localhost:3001',
  };

  beforeEach(() => {
    // Reset registry state
    const registry = serviceRegistry as any;
    registry.saasServices.clear();
    registry.flowConfig = null;
  });

  describe('setFlowConfig', () => {
    it('should set Flow configuration', () => {
      serviceRegistry.setFlowConfig(mockFlowConfig);
      const config = serviceRegistry.getFlowConfig();

      expect(config).toEqual(mockFlowConfig);
    });

    it('should throw error when getting config before setting', () => {
      expect(() => serviceRegistry.getFlowConfig()).toThrow('Flow config not set');
    });
  });

  describe('registerSaaS', () => {
    it('should register SaaS configuration', () => {
      serviceRegistry.registerSaaS(mockSaaSConfig);
      const config = serviceRegistry.getSaaS('test-saas');

      expect(config).toEqual(mockSaaSConfig);
    });

    it('should return undefined for non-existent service', () => {
      const config = serviceRegistry.getSaaS('non-existent');

      expect(config).toBeUndefined();
    });
  });

  describe('getAllSaaS', () => {
    it('should return all registered SaaS', () => {
      serviceRegistry.registerSaaS(mockSaaSConfig);
      serviceRegistry.registerSaaS({
        serviceId: 'another-saas',
        name: 'Another SaaS',
        webhookUrl: 'http://localhost:3002/webhooks',
        baseUrl: 'http://localhost:3002',
      });

      const all = serviceRegistry.getAllSaaS();

      expect(all).toHaveLength(2);
    });

    it('should return empty array when no services registered', () => {
      const all = serviceRegistry.getAllSaaS();

      expect(all).toEqual([]);
    });
  });

  describe('validateServiceId', () => {
    it('should return true for valid service ID', () => {
      serviceRegistry.registerSaaS(mockSaaSConfig);

      expect(serviceRegistry.validateServiceId('test-saas')).toBe(true);
    });

    it('should return false for invalid service ID', () => {
      expect(serviceRegistry.validateServiceId('invalid')).toBe(false);
    });
  });
});
```

- [ ] **Step 2: Run test**

Run: `npm test -- service.registry.test.ts`
Expected: PASS (10 tests)

- [ ] **Step 3: Commit**

Run: `git add src/registry/service.registry.test.ts && git commit -m "test: add service registry tests"`

---

## Phase 5: Tests de Middleware

### Task 9: Tests del Error Middleware

**Files:**
- Create: `src/middleware/error.middleware.test.ts`

- [ ] **Step 1: Create error.middleware.test.ts**

```typescript
import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { errorHandler, notFoundHandler } from './error.middleware';

describe('errorHandler', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    mockReq = { path: '/test', method: 'GET' };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    mockNext = jest.fn();
  });

  it('should handle generic errors', () => {
    const error = new Error('Test error');

    errorHandler(error, mockReq as Request, mockRes as Response, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(500);
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: 'Internal server error',
      })
    );
  });

  it('should handle Zod validation errors', () => {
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
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: 'Validation error',
        details: expect.arrayContaining([
          expect.objectContaining({
            path: 'email',
          }),
        ]),
      })
    );
  });

  it('should handle circuit breaker errors', () => {
    const error = new Error('Circuit breaker is OPEN - too many failures');

    errorHandler(error, mockReq as Request, mockRes as Response, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(503);
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: 'Service unavailable',
      })
    );
  });
});

describe('notFoundHandler', () => {
  it('should return 404 for unknown routes', () => {
    const mockReq = { path: '/unknown' } as Partial<Request>;
    const mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    } as Partial<Response>;

    notFoundHandler(mockReq as Request, mockRes as Response);

    expect(mockRes.status).toHaveBeenCalledWith(404);
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: 'Not found',
        path: '/unknown',
      })
    );
  });
});
```

- [ ] **Step 2: Run test**

Run: `npm test -- error.middleware.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 3: Commit**

Run: `git add src/middleware/error.middleware.test.ts && git commit -m "test: add error middleware tests"`

---

## Phase 6: Tests de Servicios

### Task 10: Tests del Flow Service

**Files:**
- Create: `src/services/flow.service.test.ts`

- [ ] **Step 1: Create flow.service.test.ts**

```typescript
import { FlowService } from './flow.service';
import { FlowConfig } from '../types';
import { ResilientHttpClient } from '../utils/http-client';

jest.mock('../utils/http-client');
jest.mock('../utils/logger');

const MockedHttpClient = ResilientHttpClient as jest.MockedClass<typeof ResilientHttpClient>;

describe('FlowService', () => {
  let service: FlowService;
  let mockHttpClient: jest.Mocked<ResilientHttpClient>;

  const mockConfig: FlowConfig = {
    apiKey: 'test-api-key',
    secretKey: 'test-secret-key',
    apiUrl: 'https://sandbox.flow.cl/api',
    baseUrl: 'http://localhost:3000',
    retryConfig: { maxRetries: 3, backoffMs: 1000 },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockHttpClient = {
      post: jest.fn().mockResolvedValue({ data: { token: 'test-token', url: 'http://flow.cl', flowOrder: 123 } }),
      getCircuitStatus: jest.fn().mockReturnValue({ isOpen: false, failures: 0, resetTime: null }),
    } as any;

    MockedHttpClient.mockImplementation(() => mockHttpClient);
    service = new FlowService(mockConfig);
  });

  describe('createPayment', () => {
    it('should create payment successfully', async () => {
      const params = {
        commerceOrder: 'ORD-123',
        subject: 'Test Payment',
        currency: 'CLP',
        amount: 1000,
        email: 'test@example.com',
        urlConfirmation: 'http://localhost:3000/webhook',
        urlReturn: 'http://localhost:3000/return',
      };

      const result = await service.createPayment(params);

      expect(result).toHaveProperty('token');
      expect(result).toHaveProperty('flowOrder');
      expect(mockHttpClient.post).toHaveBeenCalled();
    });

    it('should handle errors', async () => {
      mockHttpClient.post.mockRejectedValue(new Error('API Error'));

      const params = {
        commerceOrder: 'ORD-123',
        subject: 'Test Payment',
        currency: 'CLP',
        amount: 1000,
        email: 'test@example.com',
        urlConfirmation: 'http://localhost:3000/webhook',
        urlReturn: 'http://localhost:3000/return',
      };

      await expect(service.createPayment(params)).rejects.toThrow();
    });
  });

  describe('getPaymentStatus', () => {
    it('should get payment status', async () => {
      mockHttpClient.post.mockResolvedValue({
        data: { token: 'test-token', status: 2, commerceOrder: 'ORD-123' }
      });

      const status = await service.getPaymentStatus('test-token');

      expect(status).toHaveProperty('status', 2);
      expect(mockHttpClient.post).toHaveBeenCalledWith(
        expect.stringContaining('getStatus'),
        expect.anything()
      );
    });
  });

  describe('buildPaymentUrl', () => {
    it('should build payment URL with token', () => {
      const url = service.buildPaymentUrl('http://flow.cl/pay', 'test-token');

      expect(url).toBe('http://flow.cl/pay?token=test-token');
    });
  });

  describe('isPaid', () => {
    it('should return true for paid status', () => {
      expect(service.isPaid(2)).toBe(true);
    });

    it('should return false for other statuses', () => {
      expect(service.isPaid(1)).toBe(false);
      expect(service.isPaid(3)).toBe(false);
    });
  });

  describe('getHealthStatus', () => {
    it('should return circuit status', () => {
      const status = service.getHealthStatus();

      expect(mockHttpClient.getCircuitStatus).toHaveBeenCalled();
      expect(status).toHaveProperty('isOpen');
    });
  });
});
```

- [ ] **Step 2: Run test**

Run: `npm test -- flow.service.test.ts`
Expected: PASS (8 tests)

- [ ] **Step 3: Commit**

Run: `git add src/services/flow.service.test.ts && git commit -m "test: add Flow service tests"`

---

## Phase 7: Tests de Controllers

### Task 11: Tests del Flow Controller

**Files:**
- Create: `src/controllers/flow.controller.test.ts`

- [ ] **Step 1: Create flow.controller.test.ts**

```typescript
import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import axios from 'axios';
import {
  serviceMiddleware,
  createPaymentHandler,
  webhookConfirmHandler,
  getPaymentStatusHandler,
  healthHandler,
} from './flow.controller';
import { serviceRegistry } from '../registry/service.registry';
import { FlowConfig, SaaSConfig } from '../types';

jest.mock('../services/flow.service');
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('serviceMiddleware', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    mockReq = { headers: {} };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    mockNext = jest.fn();

    // Reset registry
    (serviceRegistry as any).saasServices.clear();
  });

  it('should validate service ID from header', () => {
    const mockConfig: SaaSConfig = {
      serviceId: 'test-service',
      name: 'Test',
      webhookUrl: 'http://test.com/webhook',
      baseUrl: 'http://test.com',
    };
    serviceRegistry.registerSaaS(mockConfig);

    mockReq.headers = { 'x-service-id': 'test-service' };

    serviceMiddleware(mockReq as Request, mockRes as Response, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect((mockReq as any).serviceId).toBe('test-service');
  });

  it('should reject invalid service ID', () => {
    mockReq.headers = { 'x-service-id': 'invalid' };

    serviceMiddleware(mockReq as Request, mockRes as Response, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('should reject missing service ID', () => {
    serviceMiddleware(mockReq as Request, mockRes as Response, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(400);
    expect(mockNext).not.toHaveBeenCalled();
  });
});

describe('healthHandler', () => {
  it('should return health status', () => {
    const mockReq = {} as Partial<Request>;
    const mockRes = {
      json: jest.fn().mockReturnThis(),
    } as Partial<Response>;

    healthHandler(mockReq as Request, mockRes as Response);

    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'healthy',
        timestamp: expect.any(String),
      })
    );
  });
});

describe('getPaymentStatusHandler', () => {
  it('should return 400 for missing token', async () => {
    const mockReq = { query: {} } as Partial<Request>;
    const mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    } as Partial<Response>;
    const mockNext = jest.fn();

    await getPaymentStatusHandler(mockReq as Request, mockRes as Response, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(400);
  });
});
```

- [ ] **Step 2: Run test**

Run: `npm test -- flow.controller.test.ts`
Expected: PASS (6 tests)

- [ ] **Step 3: Commit**

Run: `git add src/controllers/flow.controller.test.ts && git commit -m "test: add flow controller tests"`

---

## Phase 8: Tests de Rutas

### Task 12: Tests de Rutas

**Files:**
- Create: `src/routes/routes.test.ts`

- [ ] **Step 1: Create routes.test.ts**

```typescript
import request from 'supertest';
import express from 'express';
import routes from './index';

describe('Routes', () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/v1', routes);
  });

  it('should have health endpoint', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('status');
  });

  it('should have service health endpoint', async () => {
    const response = await request(app).get('/api/v1/health/test-service');

    expect(response.status).toBe(404); // Service not registered
  });

  it('should have payment status endpoint', async () => {
    const response = await request(app).get('/api/v1/payments/status');

    expect(response.status).toBe(401); // Missing service ID
  });

  it('should have webhook endpoint', async () => {
    const response = await request(app)
      .post('/api/v1/webhooks/confirm')
      .send({});

    expect(response.status).toBe(200); // Webhook always returns OK
  });
});
```

- [ ] **Step 2: Run test**

Run: `npm test -- routes.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 3: Commit**

Run: `git add src/routes/routes.test.ts && git commit -m "test: add routes tests"`

---

## Phase 9: Configuración de Vercel

### Task 13: Actualizar configuración de Vercel

**Files:**
- Modify: `vercel.json`

- [ ] **Step 1: Update vercel.json**

```json
{
  "version": 2,
  "builds": [
    {
      "src": "src/index.ts",
      "use": "@vercel/node"
    }
  ],
  "routes": [
    {
      "src": "/(.*)",
      "dest": "src/index.ts"
    }
  ],
  "env": {
    "NODE_ENV": "production"
  }
}
```

- [ ] **Step 2: Update .env.example**

Add to `.env.example`:
```
# Vercel Configuration
VERCEL=1
```

- [ ] **Step 3: Commit**

Run: `git add vercel.json .env.example && git commit -m "config: update Vercel configuration"`

---

### Task 14: Configurar build en Vercel

**Files:**
- Create: `vercel-build.sh` (optional, for local testing)

- [ ] **Step 1: Ensure build script exists in package.json**

Verify `package.json` has:
```json
"build": "tsc"
```

- [ ] **Step 2: Test build locally**

Run: `npm run build`
Expected: `dist/` directory created with compiled JS

- [ ] **Step 3: Commit if any changes**

Run: `git add package.json && git commit -m "chore: ensure build script is configured"`

---

## Phase 10: Configuración de CI

### Task 15: Crear workflow de CI

**Files:**
- Create: `.github/workflows/ci.yml`
- Delete: `.github/workflows/deploy.yml`

- [ ] **Step 1: Create .github/workflows/ci.yml**

```yaml
name: CI

on:
  push:
    branches: [main, develop]
  pull_request:

jobs:
  ci:
    uses: WARRSPA-INDUSTRIES/.github/.github/workflows/ci.yml@main
    with:
      node-version: '20'
      run-e2e: false
      sonar-project-key: 'flow-wrapper'
      deploy-target: 'none'
    secrets:
      SNYK_TOKEN: ${{ secrets.SNYK_TOKEN }}
      SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}
```

- [ ] **Step 2: Delete old deploy workflow**

Run: `rm .github/workflows/deploy.yml`

- [ ] **Step 3: Commit**

Run: `git add .github/workflows/ci.yml && git rm .github/workflows/deploy.yml && git commit -m "ci: add GitHub Actions CI workflow, remove Docker deploy"`

---

### Task 16: Eliminar archivos de Docker

**Files:**
- Delete: `Dockerfile`
- Delete: `docker-compose.yml`

- [ ] **Step 1: Remove Docker files**

Run: `rm Dockerfile docker-compose.yml`

- [ ] **Step 2: Commit**

Run: `git add -A && git commit -m "chore: remove Docker files (migrating to Vercel)"`

---

## Phase 11: Verificación Final

### Task 17: Ejecutar tests completos

- [ ] **Step 1: Run all tests with coverage**

Run: `npm run test:coverage`
Expected: All tests pass with 90%+ coverage

- [ ] **Step 2: Check coverage report**

Run: `cat coverage/lcov.info/index.html` (or open in browser)
Expected: Coverage report shows 90%+ across all metrics

- [ ] **Step 3: Run lint**

Run: `npm run lint`
Expected: No errors (warnings acceptable)

- [ ] **Step 4: Build project**

Run: `npm run build`
Expected: Successful build, dist/ directory created

---

### Task 18: Verificar configuración CI

- [ ] **Step 1: Verify GitHub Actions workflow syntax**

Run: `cat .github/workflows/ci.yml`
Expected: Valid YAML, correct reference to reusable workflow

- [ ] **Step 2: Verify Vercel configuration**

Run: `cat vercel.json`
Expected: Valid JSON, correct build configuration

- [ ] **Step 3: Create summary checklist**

Create a verification summary:

```
✓ Jest configured with 90% coverage threshold
✓ All test files created (8 test files)
✓ ESLint and Prettier configured
✓ SonarQube properties configured
✓ Redis dependency removed
✓ Vercel configuration updated
✓ GitHub Actions CI workflow created
✓ Docker files removed
✓ All tests passing locally
✓ Build successful
```

- [ ] **Step 4: Final commit**

Run: `git add -A && git commit -m "test: complete test suite with 90%+ coverage"`

---

## Verification

### End-to-End Testing

1. **Tests:** `npm test` - All tests pass with 90%+ coverage
2. **Coverage:** `npm run test:coverage` - Coverage report generated
3. **Lint:** `npm run lint` - No critical errors
4. **Build:** `npm run build` - Successful compilation
5. **CI:** Push to branch - GitHub Actions executes CI pipeline
6. **Vercel:** Connect repo to Vercel - Deploy automatic on push to main
7. **Production:** Verify service responds correctly at Vercel URL

### Files Summary

**Created (15 files):**
- jest.config.js, jest.setup.js
- .eslintrc.js, .prettierrc
- sonar-project.properties
- src/utils/*.test.ts (3 files)
- src/registry/service.registry.test.ts
- src/middleware/error.middleware.test.ts
- src/services/flow.service.test.ts
- src/controllers/flow.controller.test.ts
- src/routes/routes.test.ts
- .github/workflows/ci.yml

**Modified (4 files):**
- package.json (scripts, dependencies)
- vercel.json (updated config)
- src/types/index.ts (removed redisUrl)
- .env.example (removed Redis, added Vercel vars)

**Deleted (3 files):**
- .github/workflows/deploy.yml
- Dockerfile
- docker-compose.yml
