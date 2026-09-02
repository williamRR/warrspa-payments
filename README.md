# warrspa-payments

## Service Description

A resilient multi-tenant wrapper for integrating multiple SaaS services with Flow (Chilean payment gateway). Supports one-time payments and subscriptions using a single Flow account shared across tenants.

## Tech Stack

- **Runtime**: Node.js
- **Language**: TypeScript
- **Framework**: Express.js
- **HTTP Client**: Axios
- **Security**: Helmet, CORS, Express Rate Limit
- **Validation**: Zod
- **Logging**: Winston
- **Testing**: Jest
- **Deployment**: Vercel (serverless), Docker-compatible

## Environment Variables

Copy `.env.example` to `.env` and configure:

- `PORT`: Server port (default: 3000)
- `NODE_ENV`: Environment (development/production)
- `LOG_LEVEL`: Logging level (info/debug/error)
- `FLOW_API_KEY`: Flow API key
- `FLOW_SECRET_KEY`: Flow secret key
- `FLOW_API_URL`: Flow API URL (sandbox: https://sandbox.flow.cl/api)
- `APP_BASE_URL`: Public URL of the wrapper
- `FLOW_MAX_RETRIES`: Max retries for Flow requests (default: 3)
- `FLOW_BACKOFF_MS`: Backoff milliseconds (default: 1000)
- `CORS_ORIGIN`: CORS allowed origins (default: *)
- `SAAS_SERVICES`: JSON array of SaaS configurations

Example `SAAS_SERVICES`:

```json
[
  {
    "serviceId": "billing-saas",
    "name": "Billing Platform",
    "webhookUrl": "https://billing.tudominio.cl/webhooks/payment",
    "baseUrl": "https://billing.tudominio.cl"
  }
]
```

## API Endpoints

All endpoints under `/api/v1/`. Protected endpoints require `X-Service-Id` header.

### Health Checks

- **GET /health**: System health status
- **GET /health/:serviceId**: Health status for specific service

### Payments

- **POST /api/v1/payments/create**: Create payment
- **GET /api/v1/payments/status?token={token}**: Get payment status

### Subscriptions

- **POST /api/v1/subscriptions/customers/create**: Create customer
- **POST /api/v1/subscriptions/customers/register**: Register customer for subscriptions
- **GET /api/v1/subscriptions/customers/status?token={token}**: Get customer registration status
- **POST /api/v1/subscriptions/contracts/create**: Create subscription

### Webhooks

- **POST /api/v1/webhooks/confirm**: Receive payment confirmations from Flow

### Curl Examples

Create payment:
```bash
curl -X POST http://localhost:3000/api/v1/payments/create \
  -H "Content-Type: application/json" \
  -H "X-Service-Id: billing-saas" \
  -d '{
    "subject": "Payment Description",
    "currency": "CLP",
    "amount": 19990,
    "email": "customer@example.cl",
    "urlReturn": "https://yourapp.com/return"
  }'
```

Get payment status:
```bash
curl "http://localhost:3000/api/v1/payments/status?token=abc123" \
  -H "X-Service-Id: billing-saas"
```

Register customer for subscriptions:
```bash
curl -X POST http://localhost:3000/api/v1/subscriptions/customers/register \
  -H "Content-Type: application/json" \
  -H "X-Service-Id: billing-saas" \
  -d '{
    "email": "customer@example.cl",
    "name": "Customer Name",
    "externalId": "user-123"
  }'
```

## Project Structure

```
warrspa-payments/
├── .env.example          # Environment variables template
├── package.json          # Dependencies and scripts
├── tsconfig.json         # TypeScript configuration
├── jest.config.js        # Testing configuration
├── vercel.json           # Vercel deployment config
├── src/
│   ├── index.ts          # Main entry point
│   ├── routes/
│   │   └── index.ts      # Route definitions
│   ├── controllers/
│   │   └── flow.controller.ts  # Request handlers
│   ├── services/
│   │   └── flow.service.ts     # Flow API integration
│   ├── middleware/
│   │   └── error.middleware.ts # Error handling
│   ├── registry/
│   │   └── service.registry.ts # Multi-tenant service registry
│   ├── types/
│   │   └── index.ts      # TypeScript type definitions
│   └── utils/
│       ├── logger.ts     # Structured logging
│       ├── http-client.ts # Resilient HTTP client
│       └── signature.ts  # HMAC signature utilities
├── docs/
│   ├── Flow1.md          # Payment flow documentation
│   ├── Flow2.md          # Subscription flow documentation
│   └── superpowers/      # Additional docs
└── tests/                # Test files
```

## Local Deployment Instructions

1. Clone the repository
2. Install dependencies: `yarn install`
3. Copy environment file: `cp .env.example .env`
4. Configure environment variables in `.env`
5. For development: `yarn dev`
6. For production build: `yarn build && yarn start`

### Development

- Run tests: `yarn test`
- Lint code: `yarn lint`
- Format code: `yarn format`

### Deployment

- Vercel: Automatic deployment on push to main branch
- Docker: Compatible with standard Node.js Docker images
- Production: Set `NODE_ENV=production` and use `yarn start` after build

### Resilience Features

- Circuit breaker (5 failures threshold, 30s reset)
- Exponential backoff retries (up to 3 attempts)
- Request timeouts (30s)
- Rate limiting (100 req/15min, 50 webhooks/min)
- Structured logging with Winston
- Input validation with Zod
- Health checks for monitoring