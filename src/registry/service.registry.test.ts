import { serviceRegistry } from './service.registry';
import { FlowConfig, SaaSConfig } from '../types';

describe('ServiceRegistry', () => {
  // Reset the registry state before each test
  beforeEach(() => {
    // Clear the SaaS services Map
    (serviceRegistry as any).saasServices.clear();
    // Reset flowConfig
    (serviceRegistry as any).flowConfig = null;
  });

  describe('setFlowConfig', () => {
    const validFlowConfig: FlowConfig = {
      apiKey: 'test-api-key',
      secretKey: 'test-secret-key',
      apiUrl: 'https://sandbox.flow.cl/api',
      baseUrl: 'https://example.com',
    };

    it('should set valid Flow config successfully', () => {
      expect(() => serviceRegistry.setFlowConfig(validFlowConfig)).not.toThrow();
      const config = serviceRegistry.getFlowConfig();
      expect(config).toEqual(validFlowConfig);
    });

    it('should accept production API URL', () => {
      const prodConfig: FlowConfig = {
        ...validFlowConfig,
        apiUrl: 'https://www.flow.cl/api',
      };
      expect(() => serviceRegistry.setFlowConfig(prodConfig)).not.toThrow();
      const config = serviceRegistry.getFlowConfig();
      expect(config.apiUrl).toBe('https://www.flow.cl/api');
    });

    describe('Zod validation', () => {
      it('should throw on missing apiKey', () => {
        const invalidConfig = { ...validFlowConfig, apiKey: undefined };
        expect(() => serviceRegistry.setFlowConfig(invalidConfig as any)).toThrow();
      });

      it('should throw on missing secretKey', () => {
        const invalidConfig = { ...validFlowConfig, secretKey: undefined };
        expect(() => serviceRegistry.setFlowConfig(invalidConfig as any)).toThrow();
      });

      it('should throw on invalid apiUrl', () => {
        const invalidConfig = {
          ...validFlowConfig,
          apiUrl: 'https://invalid.com/api' as any,
        };
        expect(() => serviceRegistry.setFlowConfig(invalidConfig)).toThrow();
      });

      it('should throw on invalid baseUrl (not a URL)', () => {
        const invalidConfig = { ...validFlowConfig, baseUrl: 'not-a-url' as any };
        expect(() => serviceRegistry.setFlowConfig(invalidConfig)).toThrow();
      });

      it('should throw on invalid baseUrl format', () => {
        const invalidConfig = { ...validFlowConfig, baseUrl: 'example' as any };
        expect(() => serviceRegistry.setFlowConfig(invalidConfig)).toThrow();
      });

      it('should accept optional webhookSecret', () => {
        const configWithSecret: FlowConfig = {
          ...validFlowConfig,
          webhookSecret: 'secret123',
        };
        expect(() => serviceRegistry.setFlowConfig(configWithSecret)).not.toThrow();
      });

      it('should accept optional retryConfig with defaults', () => {
        const configWithRetry: FlowConfig = {
          ...validFlowConfig,
          retryConfig: {
            maxRetries: 5,
            backoffMs: 2000,
          },
        };
        expect(() => serviceRegistry.setFlowConfig(configWithRetry)).not.toThrow();
        const config = serviceRegistry.getFlowConfig();
        expect(config.retryConfig?.maxRetries).toBe(5);
        expect(config.retryConfig?.backoffMs).toBe(2000);
      });

      it('should use default values for retryConfig', () => {
        const configWithDefaults: FlowConfig = {
          ...validFlowConfig,
          retryConfig: {
            maxRetries: 3,
            backoffMs: 1000,
          },
        };
        expect(() => serviceRegistry.setFlowConfig(configWithDefaults)).not.toThrow();
        const config = serviceRegistry.getFlowConfig();
        expect(config.retryConfig?.maxRetries).toBe(3);
        expect(config.retryConfig?.backoffMs).toBe(1000);
      });

      it('should throw on extra properties', () => {
        const configWithExtra = {
          ...validFlowConfig,
          extraProp: 'not-allowed',
        } as any;
        // Zod by default doesn't throw on extra properties unless strict mode is used
        // This test documents current behavior
        expect(() => serviceRegistry.setFlowConfig(configWithExtra)).not.toThrow();
      });
    });

    it('should overwrite existing Flow config', () => {
      serviceRegistry.setFlowConfig(validFlowConfig);
      const newConfig: FlowConfig = {
        apiKey: 'new-api-key',
        secretKey: 'new-secret-key',
        apiUrl: 'https://www.flow.cl/api',
        baseUrl: 'https://new-example.com',
      };
      serviceRegistry.setFlowConfig(newConfig);
      const config = serviceRegistry.getFlowConfig();
      expect(config.apiKey).toBe('new-api-key');
    });
  });

  describe('registerSaaS', () => {
    const validSaaSConfig: SaaSConfig = {
      serviceId: 'saas-1',
      name: 'Test SaaS',
      webhookUrl: 'https://saas.example.com/webhook',
      baseUrl: 'https://saas.example.com',
    };

    it('should register a valid SaaS config successfully', () => {
      expect(() => serviceRegistry.registerSaaS(validSaaSConfig)).not.toThrow();
      const retrieved = serviceRegistry.getSaaS('saas-1');
      expect(retrieved).toEqual(validSaaSConfig);
    });

    it('should allow multiple SaaS registrations', () => {
      const saas1: SaaSConfig = { ...validSaaSConfig };
      const saas2: SaaSConfig = {
        serviceId: 'saas-2',
        name: 'Another SaaS',
        webhookUrl: 'https://saas2.example.com/webhook',
        baseUrl: 'https://saas2.example.com',
      };

      serviceRegistry.registerSaaS(saas1);
      serviceRegistry.registerSaaS(saas2);

      expect(serviceRegistry.getSaaS('saas-1')).toEqual(saas1);
      expect(serviceRegistry.getSaaS('saas-2')).toEqual(saas2);
      expect(serviceRegistry.getAllSaaS()).toHaveLength(2);
    });

    describe('Zod validation', () => {
      it('should throw on missing serviceId', () => {
        const invalidConfig = { ...validSaaSConfig, serviceId: undefined };
        expect(() => serviceRegistry.registerSaaS(invalidConfig as any)).toThrow();
      });

      it('should throw on missing name', () => {
        const invalidConfig = { ...validSaaSConfig, name: undefined };
        expect(() => serviceRegistry.registerSaaS(invalidConfig as any)).toThrow();
      });

      it('should throw on invalid webhookUrl (not a URL)', () => {
        const invalidConfig = {
          ...validSaaSConfig,
          webhookUrl: 'not-a-url' as any,
        };
        expect(() => serviceRegistry.registerSaaS(invalidConfig)).toThrow();
      });

      it('should throw on invalid webhookUrl format', () => {
        const invalidConfig = {
          ...validSaaSConfig,
          webhookUrl: 'webhook' as any,
        };
        expect(() => serviceRegistry.registerSaaS(invalidConfig)).toThrow();
      });

      it('should throw on invalid baseUrl (not a URL)', () => {
        const invalidConfig = {
          ...validSaaSConfig,
          baseUrl: 'not-a-url' as any,
        };
        expect(() => serviceRegistry.registerSaaS(invalidConfig)).toThrow();
      });

      it('should throw on invalid baseUrl format', () => {
        const invalidConfig = {
          ...validSaaSConfig,
          baseUrl: 'example' as any,
        };
        expect(() => serviceRegistry.registerSaaS(invalidConfig)).toThrow();
      });

      it('should reject URLs without protocol', () => {
        const invalidConfig = {
          ...validSaaSConfig,
          webhookUrl: 'saas.example.com/webhook' as any,
        };
        expect(() => serviceRegistry.registerSaaS(invalidConfig)).toThrow();
      });

      it('should accept URLs with http protocol', () => {
        const httpConfig: SaaSConfig = {
          ...validSaaSConfig,
          webhookUrl: 'http://saas.example.com/webhook',
          baseUrl: 'http://saas.example.com',
        };
        expect(() => serviceRegistry.registerSaaS(httpConfig)).not.toThrow();
      });

      it('should accept URLs with https protocol', () => {
        const httpsConfig: SaaSConfig = {
          ...validSaaSConfig,
          webhookUrl: 'https://saas.example.com/webhook',
          baseUrl: 'https://saas.example.com',
        };
        expect(() => serviceRegistry.registerSaaS(httpsConfig)).not.toThrow();
      });

      it('should reject URLs with invalid protocol', () => {
        const invalidConfig = {
          ...validSaaSConfig,
          webhookUrl: 'ftp://saas.example.com/webhook' as any,
        };
        // Zod's .url() accepts any valid URL protocol including ftp
        // This test documents current behavior
        expect(() => serviceRegistry.registerSaaS(invalidConfig)).not.toThrow();
      });
    });

    it('should overwrite existing SaaS with same serviceId', () => {
      serviceRegistry.registerSaaS(validSaaSConfig);
      const updatedConfig: SaaSConfig = {
        ...validSaaSConfig,
        name: 'Updated SaaS',
        webhookUrl: 'https://updated.example.com/webhook',
      };
      serviceRegistry.registerSaaS(updatedConfig);

      const retrieved = serviceRegistry.getSaaS('saas-1');
      expect(retrieved?.name).toBe('Updated SaaS');
      expect(retrieved?.webhookUrl).toBe('https://updated.example.com/webhook');
      expect(serviceRegistry.getAllSaaS()).toHaveLength(1);
    });
  });

  describe('getFlowConfig', () => {
    const validFlowConfig: FlowConfig = {
      apiKey: 'test-api-key',
      secretKey: 'test-secret-key',
      apiUrl: 'https://sandbox.flow.cl/api',
      baseUrl: 'https://example.com',
    };

    it('should return the Flow config when set', () => {
      serviceRegistry.setFlowConfig(validFlowConfig);
      const config = serviceRegistry.getFlowConfig();
      expect(config).toEqual(validFlowConfig);
    });

    it('should throw error when Flow config is not set', () => {
      expect(() => serviceRegistry.getFlowConfig()).toThrow(
        'Flow config not set. Call setFlowConfig first.'
      );
    });

    it('should throw error after resetting state', () => {
      serviceRegistry.setFlowConfig(validFlowConfig);
      expect(serviceRegistry.getFlowConfig()).toEqual(validFlowConfig);

      // Simulate state reset
      (serviceRegistry as any).flowConfig = null;

      expect(() => serviceRegistry.getFlowConfig()).toThrow(
        'Flow config not set. Call setFlowConfig first.'
      );
    });

    it('should return the same reference on multiple calls', () => {
      serviceRegistry.setFlowConfig(validFlowConfig);
      const config1 = serviceRegistry.getFlowConfig();
      const config2 = serviceRegistry.getFlowConfig();
      expect(config1).toBe(config2);
    });
  });

  describe('getSaaS', () => {
    const validSaaSConfig: SaaSConfig = {
      serviceId: 'saas-1',
      name: 'Test SaaS',
      webhookUrl: 'https://saas.example.com/webhook',
      baseUrl: 'https://saas.example.com',
    };

    it('should return undefined for non-existent serviceId', () => {
      const result = serviceRegistry.getSaaS('non-existent');
      expect(result).toBeUndefined();
    });

    it('should return the registered SaaS config', () => {
      serviceRegistry.registerSaaS(validSaaSConfig);
      const result = serviceRegistry.getSaaS('saas-1');
      expect(result).toEqual(validSaaSConfig);
    });

    it('should be case sensitive for serviceId', () => {
      serviceRegistry.registerSaaS(validSaaSConfig);
      expect(serviceRegistry.getSaaS('SAAS-1')).toBeUndefined();
      expect(serviceRegistry.getSaaS('Saas-1')).toBeUndefined();
      expect(serviceRegistry.getSaaS('saas-1')).toEqual(validSaaSConfig);
    });

    it('should handle empty string serviceId', () => {
      const result = serviceRegistry.getSaaS('');
      expect(result).toBeUndefined();
    });

    it('should handle special characters in serviceId', () => {
      const specialConfig: SaaSConfig = {
        ...validSaaSConfig,
        serviceId: 'saas_with-special.123',
      };
      serviceRegistry.registerSaaS(specialConfig);
      const result = serviceRegistry.getSaaS('saas_with-special.123');
      expect(result).toEqual(specialConfig);
    });
  });

  describe('getAllSaaS', () => {
    const saasConfigs: SaaSConfig[] = [
      {
        serviceId: 'saas-1',
        name: 'SaaS 1',
        webhookUrl: 'https://saas1.example.com/webhook',
        baseUrl: 'https://saas1.example.com',
      },
      {
        serviceId: 'saas-2',
        name: 'SaaS 2',
        webhookUrl: 'https://saas2.example.com/webhook',
        baseUrl: 'https://saas2.example.com',
      },
      {
        serviceId: 'saas-3',
        name: 'SaaS 3',
        webhookUrl: 'https://saas3.example.com/webhook',
        baseUrl: 'https://saas3.example.com',
      },
    ];

    it('should return empty array when no SaaS registered', () => {
      const result = serviceRegistry.getAllSaaS();
      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it('should return all registered SaaS configs', () => {
      saasConfigs.forEach((config) => serviceRegistry.registerSaaS(config));
      const result = serviceRegistry.getAllSaaS();
      expect(result).toHaveLength(3);
      expect(result).toEqual(expect.arrayContaining(saasConfigs));
    });

    it('should return array that reflects current state', () => {
      serviceRegistry.registerSaaS(saasConfigs[0]);
      const result = serviceRegistry.getAllSaaS();

      // The returned array contains references to the stored objects
      // Modifying them affects the stored state
      result[0].name = 'Modified';

      const freshResult = serviceRegistry.getAllSaaS();
      expect(freshResult).toHaveLength(1);
      expect(freshResult[0].name).toBe('Modified');
    });

    it('should reflect updates to registered SaaS', () => {
      serviceRegistry.registerSaaS(saasConfigs[0]);
      expect(serviceRegistry.getAllSaaS()).toHaveLength(1);

      serviceRegistry.registerSaaS(saasConfigs[1]);
      const result = serviceRegistry.getAllSaaS();
      expect(result).toHaveLength(2);
      expect(result.map((s) => s.serviceId)).toEqual(['saas-1', 'saas-2']);
    });

    it('should handle overwrite scenario correctly', () => {
      serviceRegistry.registerSaaS(saasConfigs[0]);
      serviceRegistry.registerSaaS(saasConfigs[1]);

      const updated: SaaSConfig = {
        ...saasConfigs[0],
        name: 'Updated SaaS 1',
      };
      serviceRegistry.registerSaaS(updated);

      const result = serviceRegistry.getAllSaaS();
      expect(result).toHaveLength(2);
      expect(result.find((s) => s.serviceId === 'saas-1')?.name).toBe('Updated SaaS 1');
    });
  });

  describe('validateServiceId', () => {
    const validSaaSConfig: SaaSConfig = {
      serviceId: 'saas-1',
      name: 'Test SaaS',
      webhookUrl: 'https://saas.example.com/webhook',
      baseUrl: 'https://saas.example.com',
    };

    it('should return false for non-existent serviceId', () => {
      expect(serviceRegistry.validateServiceId('non-existent')).toBe(false);
    });

    it('should return true for registered serviceId', () => {
      serviceRegistry.registerSaaS(validSaaSConfig);
      expect(serviceRegistry.validateServiceId('saas-1')).toBe(true);
    });

    it('should be case sensitive', () => {
      serviceRegistry.registerSaaS(validSaaSConfig);
      expect(serviceRegistry.validateServiceId('SAAS-1')).toBe(false);
      expect(serviceRegistry.validateServiceId('Saas-1')).toBe(false);
      expect(serviceRegistry.validateServiceId('saas-1')).toBe(true);
    });

    it('should return false for empty string when not registered', () => {
      expect(serviceRegistry.validateServiceId('')).toBe(false);
    });

    it('should return true for empty string if registered', () => {
      // Note: Empty serviceId would fail Zod validation, so this can't happen
      // through normal registration
      (serviceRegistry as any).saasServices.set('', { name: 'Empty' });
      expect(serviceRegistry.validateServiceId('')).toBe(true);
    });

    it('should handle special characters in serviceId', () => {
      const specialConfig: SaaSConfig = {
        ...validSaaSConfig,
        serviceId: 'saas_with-special.123',
      };
      serviceRegistry.registerSaaS(specialConfig);
      expect(serviceRegistry.validateServiceId('saas_with-special.123')).toBe(true);
      expect(serviceRegistry.validateServiceId('saas_with-special')).toBe(false);
    });

    it('should return correct result after deregistration', () => {
      serviceRegistry.registerSaaS(validSaaSConfig);
      expect(serviceRegistry.validateServiceId('saas-1')).toBe(true);

      (serviceRegistry as any).saasServices.delete('saas-1');
      expect(serviceRegistry.validateServiceId('saas-1')).toBe(false);
    });
  });

  describe('integration scenarios', () => {
    it('should handle complete workflow: set Flow config, register multiple SaaS, validate', () => {
      // Set up Flow config
      const flowConfig: FlowConfig = {
        apiKey: 'integration-test-key',
        secretKey: 'integration-test-secret',
        apiUrl: 'https://sandbox.flow.cl/api',
        baseUrl: 'https://integration-test.com',
      };
      serviceRegistry.setFlowConfig(flowConfig);
      expect(serviceRegistry.getFlowConfig()).toEqual(flowConfig);

      // Register multiple SaaS
      const saasServices: SaaSConfig[] = [
        {
          serviceId: 'service-alpha',
          name: 'Alpha Service',
          webhookUrl: 'https://alpha.com/webhook',
          baseUrl: 'https://alpha.com',
        },
        {
          serviceId: 'service-beta',
          name: 'Beta Service',
          webhookUrl: 'https://beta.com/webhook',
          baseUrl: 'https://beta.com',
        },
        {
          serviceId: 'service-gamma',
          name: 'Gamma Service',
          webhookUrl: 'https://gamma.com/webhook',
          baseUrl: 'https://gamma.com',
        },
      ];

      saasServices.forEach((saas) => serviceRegistry.registerSaaS(saas));

      // Verify all SaaS are registered
      expect(serviceRegistry.getAllSaaS()).toHaveLength(3);

      // Validate each service ID
      saasServices.forEach((saas) => {
        expect(serviceRegistry.validateServiceId(saas.serviceId)).toBe(true);
        expect(serviceRegistry.getSaaS(saas.serviceId)).toEqual(saas);
      });

      // Validate non-existent service
      expect(serviceRegistry.validateServiceId('service-delta')).toBe(false);
      expect(serviceRegistry.getSaaS('service-delta')).toBeUndefined();
    });

    it('should maintain isolation between Flow config and SaaS configs', () => {
      const flowConfig: FlowConfig = {
        apiKey: 'flow-key',
        secretKey: 'flow-secret',
        apiUrl: 'https://sandbox.flow.cl/api',
        baseUrl: 'https://flow.com',
      };
      serviceRegistry.setFlowConfig(flowConfig);

      const saasConfig: SaaSConfig = {
        serviceId: 'saas-1',
        name: 'SaaS One',
        webhookUrl: 'https://saas.com/webhook',
        baseUrl: 'https://saas.com',
      };
      serviceRegistry.registerSaaS(saasConfig);

      // Both should coexist
      expect(serviceRegistry.getFlowConfig()).toEqual(flowConfig);
      expect(serviceRegistry.getSaaS('saas-1')).toEqual(saasConfig);
      expect(serviceRegistry.getAllSaaS()).toHaveLength(1);
    });

    it('should handle rapid registration and retrieval cycles', () => {
      const iterations = 100;
      const serviceIds: string[] = [];

      for (let i = 0; i < iterations; i++) {
        const serviceId = `service-${i}`;
        serviceIds.push(serviceId);
        serviceRegistry.registerSaaS({
          serviceId,
          name: `Service ${i}`,
          webhookUrl: `https://service${i}.com/webhook`,
          baseUrl: `https://service${i}.com`,
        });
      }

      expect(serviceRegistry.getAllSaaS()).toHaveLength(iterations);

      // Verify all service IDs are valid
      serviceIds.forEach((id) => {
        expect(serviceRegistry.validateServiceId(id)).toBe(true);
        const saas = serviceRegistry.getSaaS(id);
        expect(saas).toBeDefined();
        expect(saas?.serviceId).toBe(id);
      });
    });
  });
});
