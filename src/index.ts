import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import dotenv from "dotenv";

import { logger } from "./utils/logger";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware";
import routes from "./routes";
import { serviceRegistry } from "./registry/service.registry";
import { FlowConfig, SaaSConfig } from "./types";

// Cargar variables de entorno
dotenv.config();

// Cargar configuración única de Flow
if (process.env.FLOW_API_KEY && process.env.FLOW_SECRET_KEY) {
  try {
    const flowConfig: FlowConfig = {
      apiKey: process.env.FLOW_API_KEY,
      secretKey: process.env.FLOW_SECRET_KEY,
      apiUrl:
        (process.env.FLOW_API_URL as any) || "https://sandbox.flow.cl/api",
      baseUrl: process.env.APP_BASE_URL || "http://localhost:3000",
      retryConfig: {
        maxRetries: parseInt(process.env.FLOW_MAX_RETRIES || "3"),
        backoffMs: parseInt(process.env.FLOW_BACKOFF_MS || "1000"),
      },
    };
    serviceRegistry.setFlowConfig(flowConfig);
    logger.info({ type: "flow_config_loaded", apiUrl: flowConfig.apiUrl });
  } catch (error) {
    logger.error({ type: "flow_config_error", error: String(error) });
  }
} else {
  logger.error({
    type: "flow_config_missing",
    message: "FLOW_API_KEY and FLOW_SECRET_KEY required",
  });
}

// Cargar configuraciones de SaaS para enrutamiento
if (process.env.SAAS_SERVICES) {
  try {
    const saasServices = JSON.parse(process.env.SAAS_SERVICES) as SaaSConfig[];
    saasServices.forEach((s) => serviceRegistry.registerSaaS(s));
    logger.info({ type: "saas_services_loaded", count: saasServices.length });
  } catch (error) {
    logger.error({ type: "saas_services_load_error", error: String(error) });
  }
}

// Configuración por defecto para desarrollo (opcional)
if (process.env.NODE_ENV === "development" && !process.env.SAAS_SERVICES) {
  // Ejemplo de servicio de desarrollo
  serviceRegistry.registerSaaS({
    serviceId: "demo-saas",
    name: "Demo SaaS",
    webhookUrl: "http://localhost:3001/webhooks/payment",
    baseUrl: "http://localhost:3001",
  });
}

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware de seguridad
app.use(helmet());
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || "*",
    methods: ["GET", "POST"],
    allowedHeaders: ["Content-Type", "X-Service-Id"],
  }),
);

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 100, // 100 requests por IP
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    logger.warn({ type: "rate_limit_hit", ip: req.ip });
    res.status(429).json({ error: "Too many requests" });
  },
});
app.use(limiter);

// Rate limit más estricto para webhooks
const webhookLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minuto
  max: 50, // 50 webhooks por IP
});

// Body parsing
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Aplicar rate limit específico a webhooks
app.use("/api/v1/webhooks", webhookLimiter);

// Rutas
app.use("/api/v1", routes);

// Debug: Listar rutas registradas
if (process.env.NODE_ENV === "development") {
  app.get("/debug/routes", (req, res) => {
    const paths: string[] = [];
    app._router.stack.forEach((middleware: any) => {
      if (middleware.route) {
        paths.push(`${Object.keys(middleware.route.methods)} ${middleware.route.path}`);
      } else if (middleware.name === 'router') {
        middleware.handle.stack.forEach((handler: any) => {
          if (handler.route) {
            paths.push(`${Object.keys(handler.route.methods)} /api/v1${handler.route.path}`);
          }
        });
      }
    });
    res.json(paths);
  });
}

// Health check raíz
app.get("/", (req, res) => {
  let flowConfigured = false;
  try {
    serviceRegistry.getFlowConfig();
    flowConfigured = true;
  } catch {}
  res.json({
    name: "Flow Wrapper",
    version: "1.0.0",
    status: "running",
    saasServices: serviceRegistry.getAllSaaS().length,
    flowConfigured,
  });
});

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

// Solo levantar servidor HTTP fuera de entorno serverless
if (process.env.VERCEL !== "1") {
  process.on("SIGTERM", () => {
    logger.info({ type: "shutdown", signal: "SIGTERM" });
    process.exit(0);
  });
  process.on("SIGINT", () => {
    logger.info({ type: "shutdown", signal: "SIGINT" });
    process.exit(0);
  });

  app.listen(PORT, () => {
    logger.info({
      type: "server_start",
      port: PORT,
      env: process.env.NODE_ENV || "development",
      saasServices: serviceRegistry.getAllSaaS().map((s) => s.serviceId),
    });
    console.log(`Flow Wrapper running on port ${PORT}`);
  });
}

export default app;
