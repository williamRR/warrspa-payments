# Deploy a Vercel + CI + Tests Exhaustivos - Design Document

> **Fecha:** 2026-04-03
> **Autor:** Claude (usuario: williamrehel)
> **Estado:** Approved

## Contexto

El proyecto `flow-wrapper` es un servicio Express/TypeScript que actúa como wrapper multi-tenant para integración con Flow (pagos y suscripciones). Actualmente se deploya a Fedora vía Docker, sin tests implementados, y sin CI/CD automatizado.

**Problema a resolver:**
- Deploy manual a Fedora es lento y propenso a errores
- No hay tests que garanticen calidad del código
- No hay pipeline de CI/CD con buenas prácticas
- Repo `.github` con workflows reutilizables existe pero no se usa

**Resultado esperado:**
- Deploy automático a Vercel (serverless)
- Tests exhaustivos con 90%+ cobertura
- CI completo usando workflows del repo `.github`
- Eliminar dependencias innecesarias (Redis, Docker)

## Arquitectura

```
┌─────────────────────────────────────────────────────────────┐
│                     GitHub Repository                        │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │   Push/PR   │→ │   CI Pipeline│→ │  Deploy to Vercel  │  │
│  │             │  │  (.github)   │  │  (auto on main)    │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                      Vercel Platform                         │
│  ┌────────────────┐    ┌────────────────┐                   │
│  │ Production     │    │ Preview Deploy │                   │
│  │ (main branch)  │    │ (PRs)          │                   │
│  └────────────────┘    └────────────────┘                   │
└─────────────────────────────────────────────────────────────┘
```

**Flujo:**
1. Dev hace push/PR → GitHub Actions ejecuta CI completo
2. Si CI pasa → Vercel hace deploy automático (preview en PRs, production en main)
3. Production se confirma con tests exhaustivos pasando

## Configuración de Tests

**Framework:** Jest + Supertest (para endpoints HTTP)

**Estructura de directorios:**
```
src/
├── controllers/
│   ├── flow.controller.ts
│   └── flow.controller.test.ts        # Tests del controller
├── services/
│   ├── flow.service.ts
│   └── flow.service.test.ts           # Tests del servicio
├── utils/
│   ├── logger.ts
│   ├── signature.ts
│   ├── http-client.ts
│   └── *.test.ts                      # Tests de utilidades
├── middleware/
│   ├── error.middleware.ts
│   └── error.middleware.test.ts       # Tests de middleware
├── registry/
│   ├── service.registry.ts
│   └── service.registry.test.ts       # Tests del registry
└── routes/
    ├── index.ts
    └── routes.test.ts                 # Tests de rutas
```

**Configuración `jest.config.js`:**
- Presets: `ts-jest` para TypeScript
- Coverage: mínimo 90%, report en LCOV (para SonarQube)
- Setup: archivo de setup para mocks y configuraciones globales
- Test environment: Node

**Cobertura objetivo (90%+):**
- Controllers: endpoints, validación, error handling
- Services: lógica de negocio, retries, firma de requests
- Utils: logging, signatures, HTTP client
- Middleware: error handlers, not found
- Registry: registro/obtención de configuraciones

## Configuración de Vercel

**Archivo `vercel.json` (actualizado):**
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

**Variables de entorno en Vercel:**
- `FLOW_API_KEY`, `FLOW_SECRET_KEY`
- `FLOW_API_URL` (sandbox o production)
- `APP_BASE_URL` (URL del deploy en Vercel)
- `SAAS_SERVICES` (JSON con configuraciones SaaS)
- `CORS_ORIGIN` (origenes permitidos)

**Build command:** `npm run build`
**Output directory:** `dist`

## Integración con GitHub Actions

**Archivo `.github/workflows/ci.yml`:**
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
      run-e2e: false          # Sin E2E por ahora
      sonar-project-key: 'flow-wrapper'
      deploy-target: 'none'   # Vercel maneja su deploy
    secrets:
      SNYK_TOKEN: ${{ secrets.SNYK_TOKEN }}
      SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}
```

**Eliminar:** `.github/workflows/deploy.yml` (reemplazado por Vercel)

**Integración Vercel + GitHub:**
- Vercel se conecta al repo de GitHub
- Deploy automático en cada push a `main`
- Preview deployments en PRs
- GitHub Actions ejecuta CI en paralelo (quality gate)

**Secrets requeridos en GitHub:**
- `SNYK_TOKEN` (opcional, para security scans)
- `SONAR_TOKEN` (opcional, para SonarQube)

## Eliminación de Redis

**Cambios:**

1. **package.json:** Eliminar `ioredis` de dependencies
2. **src/types/index.ts:** Eliminar `redisUrl?: string` de `WrapperConfig`
3. **.env.example:** Eliminar líneas de Redis

**Justificación:** Redis no se usa activamente en ningún archivo del códigobase. Es solo preparación para funcionalidad futura ("idempotencia distribuida" según README). Al migrar a serverless, no tiene sentido mantener una dependencia que requiere conexiones persistentes.

## Archivos a Crear/Modificar

**Archivos nuevos:**
```
jest.config.js                    # Configuración de Jest
jest.setup.js                     # Setup global de tests
src/controllers/flow.controller.test.ts
src/services/flow.service.test.ts
src/utils/logger.test.ts
src/utils/signature.test.ts
src/utils/http-client.test.ts
src/middleware/error.middleware.test.ts
src/registry/service.registry.test.ts
src/routes/routes.test.ts
.github/workflows/ci.yml          # CI pipeline completo
sonar-project.properties          # Configuración SonarQube
.prettierrc                       # Configuración Prettier
.eslintrc.js                      # Configuración ESLint
```

**Archivos a modificar:**
```
package.json                      # Scripts de test, devDeps
vercel.json                       # Actualizar configuración
src/index.ts                      # Ya está listo para serverless
src/types/index.ts                # Eliminar redisUrl
.env.example                      # Eliminar Redis, agregar vars Vercel
```

**Archivos a eliminar:**
```
.github/workflows/deploy.yml      # Reemplazado por Vercel
Dockerfile                        # Ya no se usa
docker-compose.yml                # Ya no se usa
```

## Implementación

Usar **headless-agents-workflow** para delegar la implementación:
- Claude planifica y orquesta
- Agents headless ejecutan tareas repetitivas (escribir tests, configurar archivos)
- Review entre tasks para asegurar calidad

## Verificación

1. **Tests:** `npm test` - todos pasan con 90%+ cobertura
2. **CI:** Push a branch - GitHub Actions ejecuta pipeline completo
3. **Deploy:** Merge a `main` - Vercel hace deploy automático
4. **Production:** Verificar que el servicio responde correctamente en Vercel
