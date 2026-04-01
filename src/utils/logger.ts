import winston from 'winston';

const { combine, timestamp, json, errors } = winston.format;

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  defaultMeta: { service: 'flow-wrapper' },
  format: combine(
    timestamp(),
    errors({ stack: true }),
    json()
  ),
  transports: [
    new winston.transports.Console({
      format: process.env.NODE_ENV === 'development' 
        ? winston.format.combine(
            winston.format.colorize(),
            winston.format.simple()
          )
        : undefined
    }),
  ],
});

export function logRequest(
  method: string, 
  path: string, 
  serviceId: string, 
  duration: number, 
  status: number
) {
  logger.info({
    type: 'request',
    method,
    path,
    serviceId,
    duration,
    status,
  });
}

export function logFlowCall(
  endpoint: string,
  serviceId: string,
  success: boolean,
  duration: number,
  error?: string
) {
  logger.info({
    type: 'flow_call',
    endpoint,
    serviceId,
    success,
    duration,
    error,
  });
}

export function logWebhook(
  serviceId: string,
  token: string,
  status: string,
  error?: string
) {
  logger.info({
    type: 'webhook',
    serviceId,
    token,
    status,
    error,
  });
}
