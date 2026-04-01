import { SaaSConfig, SaaSConfigSchema, FlowConfig, FlowConfigSchema } from '../types';

/**
 * Registro de configuración de Flow (única) y SaaS para enrutamiento.
 * Ahora usamos UNA sola cuenta de Flow y enrutamos webhooks a cada SaaS.
 */
class ServiceRegistry {
  private saasServices: Map<string, SaaSConfig> = new Map();
  private flowConfig: FlowConfig | null = null;

  /**
   * Configura las credenciales únicas de Flow.
   */
  setFlowConfig(config: FlowConfig): void {
    this.flowConfig = FlowConfigSchema.parse(config);
  }

  /**
   * Registra un SaaS para enrutamiento de webhooks.
   */
  registerSaaS(config: SaaSConfig): void {
    const validated = SaaSConfigSchema.parse(config);
    this.saasServices.set(validated.serviceId, validated);
  }

  /**
   * Obtiene la configuración de Flow.
   */
  getFlowConfig(): FlowConfig {
    if (!this.flowConfig) {
      throw new Error('Flow config not set. Call setFlowConfig first.');
    }
    return this.flowConfig;
  }

  /**
   * Obtiene la configuración de un SaaS para enrutar webhooks.
   */
  getSaaS(serviceId: string): SaaSConfig | undefined {
    return this.saasServices.get(serviceId);
  }

  /**
   * Lista todos los SaaS registrados.
   */
  getAllSaaS(): SaaSConfig[] {
    return Array.from(this.saasServices.values());
  }

  /**
   * Valida si un serviceId está registrado.
   */
  validateServiceId(serviceId: string): boolean {
    return this.saasServices.has(serviceId);
  }
}

// Singleton export
export const serviceRegistry = new ServiceRegistry();
