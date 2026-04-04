/**
 * Tests para signature.ts
 * Cobertura: signParams, verifyWebhookSignature, generateOrderId
 */
import crypto from 'crypto';
import { signParams, verifyWebhookSignature, generateOrderId } from './signature';

// Mock logger
jest.mock('./logger', () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Mock crypto
jest.mock('crypto');

describe('signature', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('signParams', () => {
    const mockSecretKey = 'test-secret-key-123';

    beforeEach(() => {
      const mockHmac = {
        update: jest.fn().mockReturnThis(),
        digest: jest.fn().mockReturnValue('mocked-signature'),
      };

      (crypto.createHmac as jest.Mock).mockReturnValue(mockHmac);
    });

    it('debería firmar parámetros simples correctamente', () => {
      const params = { foo: 'bar', baz: 'qux' };

      const result = signParams(params, mockSecretKey);

      expect(crypto.createHmac).toHaveBeenCalledWith('sha256', mockSecretKey);
      expect(result).toBe('mocked-signature');
    });

    it('debería ordenar las claves alfabéticamente antes de firmar', () => {
      const params = { zebra: 'last', apple: 'first', middle: 'value' };

      signParams(params, mockSecretKey);

      const mockHmac = crypto.createHmac('sha256', mockSecretKey);
      const toSign = 'applefirstmiddlevaluezebralast';
      expect(mockHmac.update).toHaveBeenCalledWith(toSign);
    });

    it('debería manejar parámetros con valores numéricos', () => {
      const params = { amount: 1000, currency: 'CLP' };

      signParams(params, mockSecretKey);

      const mockHmac = crypto.createHmac('sha256', mockSecretKey);
      expect(mockHmac.update).toHaveBeenCalledWith('amount1000currencyCLP');
    });

    it('debería manejar un solo parámetro', () => {
      const params = { single: 'value' };

      signParams(params, mockSecretKey);

      const mockHmac = crypto.createHmac('sha256', mockSecretKey);
      expect(mockHmac.update).toHaveBeenCalledWith('singlevalue');
    });

    it('debería manejar objeto vacío', () => {
      const params = {};

      signParams(params, mockSecretKey);

      const mockHmac = crypto.createHmac('sha256', mockSecretKey);
      expect(mockHmac.update).toHaveBeenCalledWith('');
    });

    it('debería manejar valores vacíos', () => {
      const params = { empty: '', nullish: '' };

      signParams(params, mockSecretKey);

      const mockHmac = crypto.createHmac('sha256', mockSecretKey);
      expect(mockHmac.update).toHaveBeenCalledWith('emptynullish');
    });

    it('debería usar SHA256 como algoritmo de hash', () => {
      const params = { test: 'value' };

      signParams(params, mockSecretKey);

      expect(crypto.createHmac).toHaveBeenCalledWith('sha256', mockSecretKey);
    });

    it('debería retornar el resultado en formato hexadecimal', () => {
      const params = { test: 'value' };

      const result = signParams(params, mockSecretKey);

      const mockHmac = crypto.createHmac('sha256', mockSecretKey);
      expect(mockHmac.digest).toHaveBeenCalledWith('hex');
      expect(result).toBe('mocked-signature');
    });

    it('debería manejar caracteres especiales en valores', () => {
      const params = {
        email: 'test@example.com',
        special: '!@#$%^&*()',
      };

      signParams(params, mockSecretKey);

      expect(crypto.createHmac).toHaveBeenCalled();
    });

    it('debería mantener orden alfabético con mayúsculas/minúsculas', () => {
      const params = { Z: '1', a: '2', A: '3' };

      signParams(params, mockSecretKey);

      const mockHmac = crypto.createHmac('sha256', mockSecretKey);
      // Orden esperado: A, Z, a (ordena por código ASCII)
      expect(mockHmac.update).toHaveBeenCalledWith('A3Z1a2');
    });
  });

  describe('verifyWebhookSignature', () => {
    const mockSecretKey = 'webhook-secret-key';

    beforeEach(() => {
      const mockHmac = {
        update: jest.fn().mockReturnThis(),
        digest: jest.fn().mockReturnValue('computed-signature'),
      };

      (crypto.createHmac as jest.Mock).mockReturnValue(mockHmac);

      // Mock timingSafeEqual
      (crypto.timingSafeEqual as jest.Mock) = jest.fn();
    });

    it('debería verificar firma exitosamente cuando coinciden', () => {
      const payload = { foo: 'bar', status: 'paid' };
      const signature = 'computed-signature';

      (crypto.timingSafeEqual as jest.Mock).mockReturnValue(true);

      const result = verifyWebhookSignature(payload, signature, mockSecretKey);

      expect(crypto.timingSafeEqual).toHaveBeenCalledWith(
        Buffer.from('computed-signature'),
        Buffer.from(signature)
      );
      expect(result).toBe(true);
    });

    it('debería rechazar cuando las firmas no coinciden', () => {
      const payload = { transaction_id: '123', amount: '1000' };
      const signature = 'different-signature';

      (crypto.timingSafeEqual as jest.Mock).mockReturnValue(false);

      const result = verifyWebhookSignature(payload, signature, mockSecretKey);

      expect(result).toBe(false);
    });

    it('debería filtrar valores no string/number del payload', () => {
      const payload = {
        foo: 'bar',
        nested: { object: 'value' },
        array: [1, 2, 3],
        nullValue: null,
        number: 123,
        boolean: true,
      };

      (crypto.timingSafeEqual as jest.Mock).mockReturnValue(true);

      verifyWebhookSignature(payload, 'signature', mockSecretKey);

      // Debería firmar solo foo y number (orden alfabético: foo, number)
      const mockHmac = crypto.createHmac('sha256', mockSecretKey);
      expect(mockHmac.update).toHaveBeenCalledWith('foobarnumber123');
    });

    it('debería manejar payload vacío', () => {
      const payload = {};
      const signature = 'empty-signature';

      (crypto.timingSafeEqual as jest.Mock).mockReturnValue(true);

      const result = verifyWebhookSignature(payload, signature, mockSecretKey);

      expect(result).toBe(true);
    });

    it('debería retornar false cuando timingSafeEqual lanza error', () => {
      const payload = { test: 'value' };
      const signature = 'invalid';

      (crypto.timingSafeEqual as jest.Mock).mockImplementation(() => {
        throw new Error('Buffers different length');
      });

      const result = verifyWebhookSignature(payload, signature, mockSecretKey);

      expect(result).toBe(false);
    });

    it('debería convertir signature a Buffer', () => {
      const payload = { status: 'completed' };
      const signature = 'hex-signature';

      (crypto.timingSafeEqual as jest.Mock).mockReturnValue(true);

      verifyWebhookSignature(payload, signature, mockSecretKey);

      expect(crypto.timingSafeEqual).toHaveBeenCalledWith(
        expect.any(Buffer),
        Buffer.from(signature)
      );
    });

    it('debería mantener orden alfabético en verificación', () => {
      const payload = { z: '1', a: '2' };

      (crypto.timingSafeEqual as jest.Mock).mockReturnValue(true);

      verifyWebhookSignature(payload, 'sig', mockSecretKey);

      const mockHmac = crypto.createHmac('sha256', mockSecretKey);
      expect(mockHmac.update).toHaveBeenCalledWith('a2z1');
    });
  });

  describe('generateOrderId', () => {
    const fixedDate = 1_678_901_234_567; // Timestamp fijo para pruebas

    beforeEach(() => {
      jest.spyOn(Date, 'now').mockReturnValue(fixedDate);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('debería generar un ID con formato correcto', () => {
      const serviceId = 'test-service';
      const orderId = generateOrderId(serviceId);

      expect(orderId).toMatch(/^TEST-SERVICE-\d+-\d{4}$/);
    });

    it('debería convertir serviceId a mayúsculas', () => {
      const serviceId = 'my-service';
      const orderId = generateOrderId(serviceId);

      expect(orderId).toMatch(/^MY-SERVICE-/);
    });

    it('debería incluir timestamp correcto', () => {
      const serviceId = 'svc';
      const orderId = generateOrderId(serviceId);

      expect(orderId).toContain(fixedDate.toString());
    });

    it('debería incluir número aleatorio de 4 dígitos', () => {
      const serviceId = 'svc';

      // Generar múltiples IDs para verificar que la parte aleatoria varía
      const ids = new Set();
      for (let i = 0; i < 100; i++) {
        ids.add(generateOrderId(serviceId));
      }

      // Al menos algunos deberían ser diferentes por el componente aleatorio
      // (aunque con timestamp fijo, solo varia el random)
      expect(ids.size).toBeGreaterThan(1);
    });

    it('debería padding de ceros para números aleatorios pequeños', () => {
      // Forzar Math.random a retornar un valor pequeño
      jest.spyOn(Math, 'random').mockReturnValue(0.0001); // 0.0001 * 10000 = 1

      const serviceId = 'svc';
      const orderId = generateOrderId(serviceId);

      // Debería tener padding de ceros: "0001" no "1"
      expect(orderId).toMatch(/-0001$/);
    });

    it('debería manejar serviceId vacío', () => {
      const orderId = generateOrderId('');

      // Con serviceId vacío, el formato es "-timestamp-random"
      expect(orderId).toMatch(/^-\d+-\d{4}$/);
    });

    it('debería manejar serviceId con caracteres especiales', () => {
      const serviceId = 'test_service-123';
      const orderId = generateOrderId(serviceId);

      expect(orderId).toMatch(/^TEST_SERVICE-123-/);
    });

    it('debería generar IDs únicos', () => {
      const serviceId = 'test';
      const ids = new Set();

      // Restaurar Date.now para obtener timestamps reales
      jest.restoreAllMocks();

      for (let i = 0; i < 1000; i++) {
        ids.add(generateOrderId(serviceId));
      }

      // La mayoría de los IDs deberían ser únicos (debido a timestamp + random)
      // Algunas colisiones son posibles con Math.random()
      expect(ids.size).toBeGreaterThan(950);
    });

    it('debería mantener separadores consistentes', () => {
      const serviceId = 'myservice';
      const orderId = generateOrderId(serviceId);

      const parts = orderId.split('-');
      expect(parts).toHaveLength(3);
      expect(parts[0]).toBe('MYSERVICE');
      expect(parts[1]).toMatch(/^\d+$/);
      expect(parts[2]).toMatch(/^\d{4}$/);
    });

    it('debería manejar serviceId con números', () => {
      const serviceId = 'service123';
      const orderId = generateOrderId(serviceId);

      expect(orderId).toMatch(/^SERVICE123-/);
    });

    it('debería manejar serviceId solo con números', () => {
      const serviceId = '12345';
      const orderId = generateOrderId(serviceId);

      expect(orderId).toMatch(/^12345-/);
    });
  });

  describe('integración de funciones de firma', () => {
    it('debería firmar y verificar correctamente el mismo payload', () => {
      const payload = { amount: '1000', currency: 'CLP' };
      const secretKey = 'integration-test-key';

      const mockHmac = {
        update: jest.fn().mockReturnThis(),
        digest: jest.fn().mockReturnValue('consistent-signature'),
      };

      (crypto.createHmac as jest.Mock).mockReturnValue(mockHmac);
      (crypto.timingSafeEqual as jest.Mock).mockReturnValue(true);

      const signature = signParams(payload, secretKey);
      const isValid = verifyWebhookSignature(payload, signature, secretKey);

      expect(isValid).toBe(true);
    });

    it('debería generar orderId único para firmas diferentes', () => {
      const serviceIds = ['service-a', 'service-b', 'service-c'];
      const orderIds = serviceIds.map((id) => generateOrderId(id));

      // Los prefijos deberían ser diferentes
      expect(orderIds[0]).toMatch(/^SERVICE-A-/);
      expect(orderIds[1]).toMatch(/^SERVICE-B-/);
      expect(orderIds[2]).toMatch(/^SERVICE-C-/);

      // Deberían ser únicos
      const uniqueIds = new Set(orderIds);
      expect(uniqueIds.size).toBe(3);
    });
  });
});
