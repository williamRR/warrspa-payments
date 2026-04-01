<<<<<<< HEAD
# Flow Wrapper - Multi-Tenant Payment Gateway

Wrapper resiliente multi-tenant para integrar múltiples servicios SaaS con Flow (pasarela de pagos chilena). Soporta pagos únicos y suscripciones.

## Características

- **Multi-tenant**: Cada servicio tiene sus propias credenciales y configuración
- **Resiliente**: Circuit breaker, retries con backoff exponencial, timeouts
- **Unificado**: Un solo entrypoint para todos tus servicios
- **Seguro**: Rate limiting, helmet, validación de inputs con Zod
- **Observabilidad**: Logging estructurado con Winston

## Arquitectura

```
┌─────────┐  ┌─────────┐  ┌─────────┐
│ServicioA│  │ServicioB│  │ServicioC│
└────┬────┘  └────┬────┘  └────┬────┘
     │            │            │
     └────────────┼────────────┘
                  │
         ┌────────▼────────┐
         │  Flow Wrapper   │  ← Entrypoint único
         │  (Entry Point)  │
         ├─────────────────┤
         │ • Multi-tenant  │
         │ • Circuit breaker│
         │ • Retries       │
         │ • Logging       │
         └────────┬────────┘
                  │
         ┌────────▼────────┐
         │    Flow API       │
         │  (Pasarela Pagos) │
         └─────────────────┘
```

## Instalación

```bash
npm install
```

## Configuración

Copiar el archivo de ejemplo y configurar:

```bash
cp .env.example .env
```

Editar `.env` con tus credenciales:

```env
PORT=3000
FLOW_SERVICES=[
  {
    "serviceId": "mi-saas",
    "name": "Mi SaaS",
    "apiKey": "TU_API_KEY",
    "secretKey": "TU_SECRET_KEY",
    "apiUrl": "https://sandbox.flow.cl/api",
    "baseUrl": "https://mi-saas.com"
  }
]
```

## Uso

### Desarrollo

```bash
npm run dev
```

### Producción

```bash
npm run build
npm start
```

## API Endpoints

### Health Checks

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/health` | Estado general del wrapper |
| GET | `/health/:serviceId` | Estado de un servicio específico |

### Pagos

| Método | Endpoint | Headers | Descripción |
|--------|----------|---------|-------------|
| POST | `/api/v1/payments/create` | `X-Service-Id` | Crear pago |
| GET | `/api/v1/payments/status` | `X-Service-Id` | Consultar estado |

### Suscripciones

| Método | Endpoint | Headers | Descripción |
|--------|----------|---------|-------------|
| POST | `/api/v1/subscriptions/customers/register` | `X-Service-Id` | Registrar cliente |
| GET | `/api/v1/subscriptions/customers/status` | `X-Service-Id` | Verificar registro |

### Webhooks (Públicos)

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| POST | `/api/v1/webhooks/confirm` | Recibir confirmaciones de Flow |

## Ejemplos de Uso

### Crear un Pago

```bash
curl -X POST http://localhost:3000/api/v1/payments/create \
  -H "Content-Type: application/json" \
  -H "X-Service-Id: mi-saas" \
  -d '{
    "subject": "Suscripción Pro",
    "currency": "CLP",
    "amount": 19990,
    "email": "cliente@ejemplo.cl"
  }'
```

**Respuesta:**

```json
{
  "success": true,
  "data": {
    "orderId": "MI-SAAS-1711843200000-1234",
    "token": "abc123...",
    "flowOrder": 12345,
    "redirectUrl": "https://sandbox.flow.cl/app/web/pay/...",
    "url": "https://sandbox.flow.cl/app/web/pay/..."
  }
}
```

### Webhook de Confirmación

Flow envía un POST a tu `urlConfirmation` cuando hay un pago:

```bash
curl -X POST https://tu-wrapper.com/api/v1/webhooks/confirm \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "token=abc123..."
```

El wrapper consulta automáticamente el estado real con `payment/getStatus`.

## Estructura del Proyecto

```
src/
├── controllers/
│   └── flow.controller.ts    # Handlers HTTP
├── middleware/
│   └── error.middleware.ts   # Manejo de errores
├── registry/
│   └── service.registry.ts   # Registro multi-tenant
├── routes/
│   └── index.ts              # Definición de rutas
├── services/
│   └── flow.service.ts       # Lógica de Flow
├── types/
│   └── index.ts              # TypeScript types
├── utils/
│   ├── http-client.ts        # Cliente resiliente
│   ├── logger.ts             # Logging
│   └── signature.ts          # Firma HMAC
└── index.ts                  # Entry point
```

## Mecanismos de Resiliencia

### Circuit Breaker

- Umbral: 5 fallos consecutivos
- Reset: 30 segundos
- Estado: Cerrado → Abierto → Medio-Abierto

### Retries

- Máximo: 3 intentos
- Backoff: Exponencial (1s, 2s, 4s)
- Retryable: 408, 429, 500, 502, 503, 504

### Timeouts

- HTTP requests: 30 segundos

## Seguridad

- **Helmet**: Headers de seguridad HTTP
- **Rate Limiting**: 100 req/15min por IP, 50 webhooks/min
- **Validación**: Zod para validar todos los inputs
- **CORS**: Configurable por variable de entorno

## Logging

Logs estructurados en JSON con Winston:

```json
{
  "type": "payment_created",
  "serviceId": "mi-saas",
  "commerceOrder": "MI-SAAS-1234567890",
  "duration": 1250,
  "timestamp": "2024-03-31T12:00:00.000Z"
}
```

## Roadmap

- [ ] Integración con Redis para idempotencia distribuida
- [ ] Cola de webhooks con reintentos
- [ ] Dashboard de métricas
- [ ] Soporte para múltiples pasarelas (Stripe, MercadoPago)

## Licencia

MIT
=======
# warrspa-payments
Módulo de pagos WARRSPA con integración Flow.cl
>>>>>>> 6c32a62298719408d548e44b8a1485316b0492fc
