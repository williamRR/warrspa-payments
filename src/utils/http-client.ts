import axios, { AxiosInstance, AxiosError, AxiosResponse } from 'axios';
import { logger } from './logger';

export interface RetryConfig {
  maxRetries: number;
  backoffMs: number;
  retryableStatuses: number[];
}

const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  backoffMs: 1000,
  retryableStatuses: [408, 429, 500, 502, 503, 504],
};

/**
 * Cliente HTTP con resiliencia: retries con backoff exponencial,
 * timeout configurado, y circuit breaker básico.
 */
export class ResilientHttpClient {
  private client: AxiosInstance;
  private retryConfig: RetryConfig;
  private circuitFailures = 0;
  private circuitResetTime: number | null = null;
  private readonly CIRCUIT_THRESHOLD = 5;
  private readonly CIRCUIT_RESET_MS = 30000; // 30 segundos

  constructor(timeout = 30000, retryConfig?: Partial<RetryConfig>) {
    this.retryConfig = { ...DEFAULT_RETRY_CONFIG, ...retryConfig };
    
    this.client = axios.create({
      timeout,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    });

    // Interceptor de request para logging
    this.client.interceptors.request.use(
      (config) => {
        logger.debug({
          type: 'http_request',
          method: config.method,
          url: config.url,
        });
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Interceptor de response para logging
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => Promise.reject(error)
    );
  }

  private isCircuitOpen(): boolean {
    if (this.circuitResetTime && Date.now() > this.circuitResetTime) {
      // Reset circuit
      this.circuitFailures = 0;
      this.circuitResetTime = null;
      logger.info({ type: 'circuit_breaker', status: 'reset' });
      return false;
    }
    return this.circuitFailures >= this.CIRCUIT_THRESHOLD;
  }

  private recordSuccess(): void {
    if (this.circuitFailures > 0) {
      this.circuitFailures = 0;
      this.circuitResetTime = null;
    }
  }

  private recordFailure(): void {
    this.circuitFailures++;
    if (this.circuitFailures >= this.CIRCUIT_THRESHOLD) {
      this.circuitResetTime = Date.now() + this.CIRCUIT_RESET_MS;
      logger.error({
        type: 'circuit_breaker',
        status: 'open',
        failures: this.circuitFailures,
        resetAt: new Date(this.circuitResetTime).toISOString(),
      });
    }
  }

  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private shouldRetry(error: AxiosError, attempt: number): boolean {
    if (attempt >= this.retryConfig.maxRetries) return false;
    
    const status = error.response?.status;
    if (status && this.retryConfig.retryableStatuses.includes(status)) {
      return true;
    }
    
    // Retry on network errors
    if (!error.response && error.code) {
      return ['ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'ENOTFOUND'].includes(error.code);
    }
    
    return false;
  }

  async post(url: string, data: URLSearchParams): Promise<AxiosResponse> {
    if (this.isCircuitOpen()) {
      throw new Error('Circuit breaker is OPEN - too many failures to Flow API');
    }

    let lastError: AxiosError | null = null;

    for (let attempt = 0; attempt <= this.retryConfig.maxRetries; attempt++) {
      try {
        const startTime = Date.now();
        const response = await this.client.post(url, data.toString());
        const duration = Date.now() - startTime;

        this.recordSuccess();
        
        logger.debug({
          type: 'http_success',
          url,
          duration,
          attempt: attempt + 1,
        });

        return response;
      } catch (error) {
        lastError = error as AxiosError;
        
        if (!this.shouldRetry(lastError, attempt)) {
          break;
        }

        const backoff = this.retryConfig.backoffMs * Math.pow(2, attempt);
        logger.warn({
          type: 'http_retry',
          url,
          attempt: attempt + 1,
          error: lastError.message,
          backoff,
        });

        await this.sleep(backoff);
      }
    }

    this.recordFailure();
    
    logger.error({
      type: 'http_failure',
      url,
      attempts: this.retryConfig.maxRetries + 1,
      error: lastError?.message,
      status: lastError?.response?.status,
    });

    throw lastError || new Error(`Failed to POST to ${url}`);
  }

  getCircuitStatus(): { failures: number; isOpen: boolean; resetTime: string | null } {
    return {
      failures: this.circuitFailures,
      isOpen: this.isCircuitOpen(),
      resetTime: this.circuitResetTime 
        ? new Date(this.circuitResetTime).toISOString() 
        : null,
    };
  }
}
