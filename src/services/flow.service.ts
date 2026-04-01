import { ResilientHttpClient } from "../utils/http-client";
import { signParams } from "../utils/signature";
import { logger } from "../utils/logger";
import {
  FlowConfig,
  CreatePaymentParams,
  FlowPaymentCreateResponse,
  FlowPaymentStatusResponse,
  RegisterCustomerParams,
  FlowCustomerRegisterResponse,
  FlowCustomerStatusResponse,
  PaymentStatus,
  CreateSubscriptionParams,
  FlowSubscriptionResponse,
} from "../types";

/**
 * Servicio principal para interactuar con la API de Flow.
 * Usa una sola cuenta de Flow (single tenant) - tú eres el merchant.
 */
export class FlowService {
  private httpClient: ResilientHttpClient;
  private config: FlowConfig;

  constructor(config: FlowConfig) {
    this.config = config;
    this.httpClient = new ResilientHttpClient(
      30000,
      config.retryConfig || { maxRetries: 3, backoffMs: 1000 },
    );
  }

  private buildSignedBody(
    params: Record<string, string | number>,
  ): URLSearchParams {
    const signature = signParams(params, this.config.secretKey);

    const body = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      body.append(key, String(value));
    });
    body.append("s", signature);

    return body;
  }

  /**
   * Crea un pago en Flow.
   */
  async createPayment(
    params: CreatePaymentParams,
  ): Promise<FlowPaymentCreateResponse> {
    const startTime = Date.now();

    const payload = {
      apiKey: this.config.apiKey,
      commerceOrder: params.commerceOrder,
      subject: params.subject,
      currency: params.currency,
      amount: params.amount,
      email: params.email,
      urlConfirmation: params.urlConfirmation,
      urlReturn: params.urlReturn,
      ...(params.paymentMethod && { paymentMethod: params.paymentMethod }),
      ...(params.optional && { optional: JSON.stringify(params.optional) }),
    };

    try {
      const body = this.buildSignedBody(payload);
      const response = await this.httpClient.post(
        `${this.config.apiUrl}/payment/create`,
        body,
      );

      const data = response.data as FlowPaymentCreateResponse;

      logger.info({
        type: "flow_payment_created",
        commerceOrder: params.commerceOrder,
        flowOrder: data.flowOrder,
        duration: Date.now() - startTime,
      });

      return data;
    } catch (error) {
      logger.error({
        type: "flow_payment_create_failed",
        commerceOrder: params.commerceOrder,
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  /**
   * Crea un cliente en Flow.
   */
  async createCustomer(params: {
    email: string;
    name: string;
    externalId: string;
  }): Promise<{ customerId: string }> {
    const startTime = Date.now();

    const payload = {
      apiKey: this.config.apiKey,
      name: params.name,
      email: params.email,
      externalId: params.externalId,
    };

    try {
      const body = this.buildSignedBody(payload);
      const response = await this.httpClient.post(
        `${this.config.apiUrl}/customer/create`,
        body,
      );

      const data = response.data as { customerId: string };

      logger.info({
        type: "flow_customer_created",
        email: params.email,
        customerId: data.customerId,
        duration: Date.now() - startTime,
      });

      return data;
    } catch (error) {
      logger.error({
        type: "flow_customer_create_failed",
        email: params.email,
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  /**
   * Consulta el estado de un pago.
   */
  async getPaymentStatus(token: string): Promise<FlowPaymentStatusResponse> {
    const startTime = Date.now();

    const payload = {
      apiKey: this.config.apiKey,
      token,
    };

    try {
      const body = this.buildSignedBody(payload);
      const response = await this.httpClient.post(
        `${this.config.apiUrl}/payment/getStatus`,
        body,
      );

      const data = response.data as FlowPaymentStatusResponse;

      logger.debug({
        type: "flow_payment_status",
        token,
        status: data.status,
        duration: Date.now() - startTime,
      });

      return data;
    } catch (error) {
      logger.error({
        type: "flow_payment_status_failed",
        token,
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  /**
   * Registra un cliente para suscripciones/cargos recurrentes.
   */
  async registerCustomer(
    params: RegisterCustomerParams,
  ): Promise<FlowCustomerRegisterResponse> {
    const startTime = Date.now();

    const payload: Record<string, string> = {
      apiKey: this.config.apiKey,
    };

    if (params.customerId) payload.customerId = params.customerId;
    if (params.email) payload.email = params.email;
    if (params.name) payload.name = params.name;
    if (params.externalId) payload.externalId = params.externalId;
    if (params.urlReturn) payload.url_return = params.urlReturn;
    else payload.url_return = `${this.config.baseUrl}/flow/register-return`;

    try {
      const body = this.buildSignedBody(payload);
      const response = await this.httpClient.post(
        `${this.config.apiUrl}/customer/register`,
        body,
      );

      const data = response.data as FlowCustomerRegisterResponse;

      logger.info({
        type: "flow_customer_registered",
        email: params.email,
        duration: Date.now() - startTime,
      });

      return data;
    } catch (error) {
      logger.error({
        type: "flow_customer_register_failed",
        email: params.email,
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  /**
   * Verifica el estado de registro de un cliente.
   */
  async getCustomerRegisterStatus(
    token: string,
  ): Promise<FlowCustomerStatusResponse> {
    const startTime = Date.now();

    const payload = {
      apiKey: this.config.apiKey,
      token,
    };

    try {
      const body = this.buildSignedBody(payload);
      const response = await this.httpClient.post(
        `${this.config.apiUrl}/customer/getRegisterStatus`,
        body,
      );

      const data = response.data as FlowCustomerStatusResponse;

      logger.debug({
        type: "flow_customer_status",
        token,
        status: data.status,
        duration: Date.now() - startTime,
      });

      return data;
    } catch (error) {
      logger.error({
        type: "flow_customer_status_failed",
        token,
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  /**
   * Crea una suscripción en Flow.
   */
  async createSubscription(
    params: CreateSubscriptionParams,
  ): Promise<FlowSubscriptionResponse> {
    const startTime = Date.now();

    const payload: Record<string, string | number> = {
      apiKey: this.config.apiKey,
      planId: params.planId,
      customerId: params.customerId,
    };

    if (params.trial_period_days !== undefined)
      payload.trial_period_days = params.trial_period_days;
    if (params.start_date) payload.start_date = params.start_date;

    try {
      const body = this.buildSignedBody(payload);
      const response = await this.httpClient.post(
        `${this.config.apiUrl}/subscription/create`,
        body,
      );

      const data = response.data as FlowSubscriptionResponse;

      logger.info({
        type: "flow_subscription_created",
        customerId: params.customerId,
        planId: params.planId,
        subscriptionId: data.subscriptionId,
        duration: Date.now() - startTime,
      });

      return data;
    } catch (error: any) {
      if (error.response && error.response.data) {
        logger.error({
          type: "flow_subscription_create_api_error",
          customerId: params.customerId,
          planId: params.planId,
          status: error.response.status,
          flowError: error.response.data,
        });
      }
      logger.error({
        type: "flow_subscription_create_failed",
        customerId: params.customerId,
        planId: params.planId,
        error: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  }

  /**
   * Genera la URL de pago completa para redirigir al cliente.
   */
  buildPaymentUrl(flowUrl: string, token: string): string {
    return `${flowUrl}?token=${token}`;
  }

  /**
   * Valida que el estado del pago sea 'pagado'.
   */
  isPaid(status: PaymentStatus): boolean {
    return status === PaymentStatus.PAID;
  }

  /**
   * Obtiene el estado del circuit breaker.
   */
  getHealthStatus() {
    return this.httpClient.getCircuitStatus();
  }
}
