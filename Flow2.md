Sí, para **suscripciones** en Flow el modelo cambia: ya no trabajas solo con `payment/create`, sino con el flujo de planes, registro de cliente/tarjeta y cobros recurrentes o suscripción a un plan. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
Según la ayuda de Flow, para crear una suscripción debes usar `plans/create`, luego `customer/register`, verificar con `customer/getRegisterStatus`, y después cobrar recurrentemente al cliente o suscribirlo al plan. [web.flow](https://web.flow.cl/en-cl/ayuda/)

## Modelo de suscripciones

Flow ofrece “Cargo Automático” para hacer cobros recurrentes en la tarjeta del cliente y además un gestor de suscripciones con planes personalizados por monto y frecuencia. [web.flow](https://web.flow.cl/es-cl/suscripciones-de-pago/)
La propia página comercial de Flow indica que puedes registrar clientes, crear planes de suscripción, automatizar cobros y ofrecer cupones de descuento. [web.flow](https://web.flow.cl/es-cl/suscripciones-de-pago/)

Hay dos enfoques:

- **Plan de suscripción**: defines un plan en Flow y luego suscribes clientes a ese plan. [web.flow](https://web.flow.cl/en-cl/ayuda/)
- **Cobro recurrente a cliente registrado**: registras la tarjeta del cliente y haces cargos automáticos con la frecuencia y monto que controles tú desde backend. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)

## Flujo recomendado

La FAQ técnica de Flow resume el flujo para suscripciones así: crear plan si aplica, registrar cliente, verificar el registro de tarjeta, y luego hacer los cobros al cliente. [web.flow](https://web.flow.cl/en-cl/ayuda/)
Eso implica que el primer objetivo técnico no es cobrar de inmediato, sino **tokenizar/afiliar** al cliente para poder cobrar después. [web.flow](https://web.flow.cl/es-cl/suscripciones-de-pago/)

Secuencia práctica:

1. Crear plan con `plans/create` si usarás planes administrados por Flow. [web.flow](https://web.flow.cl/en-cl/ayuda/)
2. Registrar al cliente con `customer/register`. [web.flow](https://web.flow.cl/en-cl/ayuda/)
3. Redirigir al cliente al flujo de registro de tarjeta/autorización. [web.flow](https://web.flow.cl/en-cl/ayuda/)
4. Confirmar que el registro quedó OK con `customer/getRegisterStatus`. [web.flow](https://web.flow.cl/en-cl/ayuda/)
5. Guardar en tu base el `customerId` de Flow y el estado de afiliación. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
6. Crear la suscripción al plan o ejecutar cobros recurrentes al cliente registrado. [web.flow](https://web.flow.cl/es-cl/suscripciones-de-pago/)

## Dos estrategias

### Planes administrados por Flow

Este enfoque sirve cuando vendes planes fijos, por ejemplo mensual, trimestral o anual, con precio y frecuencia estables. [web.flow](https://web.flow.cl/es-cl/suscripciones-de-pago/)
La ayuda de Flow indica explícitamente que si el cliente se va a suscribir a un plan existente, puedes omitir la creación del plan y usar uno ya creado. [web.flow](https://web.flow.cl/en-cl/ayuda/)

Conviene cuando:

- Tienes planes cerrados, como “Starter”, “Pro”, “Empresa”. [web.flow](https://web.flow.cl/es-cl/suscripciones-de-pago/)
- El monto no cambia cada ciclo. [web.flow](https://web.flow.cl/es-cl/suscripciones-de-pago/)
- Quieres manejar gran parte del esquema desde Flow. [web.flow](https://web.flow.cl/es-cl/suscripciones-de-pago/)

### Cobro recurrente controlado por tu sistema

Este enfoque sirve cuando el monto puede variar, por ejemplo consumo, membresía con extras, renovaciones con addons o cobros por uso. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
Flow indica que, una vez registrado el cliente, puedes hacer tantos cobros como quieras al mismo cliente, con el monto y frecuencia deseados. [web.flow](https://web.flow.cl/en-cl/ayuda/)

Conviene cuando:

- El cargo mensual cambia. [web.flow](https://web.flow.cl/en-cl/ayuda/)
- Necesitas lógica propia de prorrateo, uso o descuentos dinámicos. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- Quieres que el “motor de billing” viva en tu backend. [web.flow](https://web.flow.cl/en-cl/ayuda/)

## Endpoints importantes

La documentación pública accesible desde la ayuda técnica menciona al menos estos métodos para suscripciones. [web.flow](https://web.flow.cl/en-cl/ayuda/)

| Método | Uso |
|---|---|
| `plans/create` | Crear un plan de suscripción.  [web.flow](https://web.flow.cl/en-cl/ayuda/) |
| `customer/register` | Iniciar el registro del cliente para afiliación/cargo automático.  [web.flow](https://web.flow.cl/en-cl/ayuda/) |
| `customer/getRegisterStatus` | Verificar si el cliente completó correctamente el registro.  [web.flow](https://web.flow.cl/en-cl/ayuda/) |

Además, la página de API de Flow dice que su API permite crear clientes para cargos recurrentes o suscribirlos a planes de suscripción. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
La página de suscripciones también deja claro que el producto está pensado para cobros automáticos según frecuencia y monto. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)

## Arquitectura sana

En suscripciones, la regla sigue siendo backend-first: tu servidor crea el registro o la suscripción, el cliente solo es redirigido cuando corresponde, y el estado oficial se guarda en tu base. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
No conviene depender del frontend para saber si una afiliación quedó activa, porque debes verificar el resultado con el método de estado del registro. [web.flow](https://web.flow.cl/en-cl/ayuda/)

Modelo sugerido de tablas:

- `customers`: tu usuario local + `flow_customer_id`. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- `plans`: tus planes internos + `flow_plan_id`. [web.flow](https://web.flow.cl/en-cl/ayuda/)
- `subscriptions`: user, plan, status, next_charge_at, last_charge_at, cancel_at_period_end. [web.flow](https://web.flow.cl/es-cl/suscripciones-de-pago/)
- `subscription_events`: logs de altas, renovaciones, fallos y cancelaciones. [web.flow](https://web.flow.cl/en-cl/ayuda/)

Estados útiles en tu sistema:

- `pending_registration`
- `active`
- `past_due`
- `cancelled`
- `expired`

Esos estados son tuyos como modelo interno; la fuente de verdad para activación inicial debe basarse en la respuesta de Flow al registro/verificación. [web.flow](https://web.flow.cl/en-cl/ayuda/)

## Paso a paso real

### 1. Crear o mapear el plan

Si usarás planes fijos, primero crea el plan en Flow con `plans/create`, salvo que ya exista uno creado previamente. [web.flow](https://web.flow.cl/en-cl/ayuda/)
En tu base conviene mapear cada plan local con su identificador Flow para no recrearlo cada vez. [web.flow](https://web.flow.cl/en-cl/ayuda/)

Guarda al menos:

- `id` interno
- `flow_plan_id`
- `name`
- `amount`
- `currency`
- `interval` (mensual, anual, etc.)

### 2. Registrar al cliente

El paso clave es `customer/register`, que inicia el proceso para que el cliente registre o autorice su tarjeta. [web.flow](https://web.flow.cl/en-cl/ayuda/)
La API de Flow está pensada justamente para crear clientes y luego efectuar cargos recurrentes o suscribirlos a planes. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)

Tu backend debería:

- Buscar si el usuario ya tiene `flow_customer_id`. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- Si no existe, iniciar el registro con `customer/register`. [web.flow](https://web.flow.cl/en-cl/ayuda/)
- Guardar un registro local en estado `pending_registration`. [web.flow](https://web.flow.cl/en-cl/ayuda/)

### 3. Redirigir al usuario

Igual que en pagos únicos, aquí normalmente el cliente debe pasar por un flujo hospedado por Flow para registrar el medio de pago. [web.flow](https://web.flow.cl/en-cl/ayuda/)
Ese paso no debe ocurrir desde frontend llamando la API directamente, porque las credenciales y la firma siguen siendo de backend. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)

### 4. Confirmar afiliación

La ayuda oficial dice que, tras completar el registro, debes verificar si el cliente registró su tarjeta mediante `customer/getRegisterStatus`. [web.flow](https://web.flow.cl/en-cl/ayuda/)
Solo después de esa verificación deberías marcar al cliente como habilitado para cobro recurrente o para suscripción activa. [web.flow](https://web.flow.cl/en-cl/ayuda/)

Checklist:

- El registro corresponde a tu usuario. [web.flow](https://web.flow.cl/en-cl/ayuda/)
- El cliente quedó correctamente afiliado. [web.flow](https://web.flow.cl/en-cl/ayuda/)
- Guardaste el `flow_customer_id` y cualquier referencia relevante. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- No duplicaste clientes para el mismo usuario/email. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)

## Cobro recurrente vs suscripción

No es exactamente lo mismo. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)

| Escenario | Qué usar |
|---|---|
| Precio fijo mensual | Plan + suscripción.  [web.flow](https://web.flow.cl/en-cl/ayuda/) |
| Precio variable por consumo | Cliente registrado + cargos recurrentes.  [web.flow](https://web.flow.cl/en-cl/ayuda/) |
| Planes con cupones | Suscripciones/planes de Flow, porque el producto contempla cupones.  [web.flow](https://web.flow.cl/es-cl/suscripciones-de-pago/) |
| Renovación controlada 100% por tu lógica | Cliente registrado + cobro desde tu backend.  [web.flow](https://web.flow.cl/en-cl/ayuda/) |

## Cancelaciones y bajas

Flow indica, desde la perspectiva del pagador, que para cancelar una suscripción debe contactar directamente al comercio, no a Flow. [flow](https://www.flow.cl/docs/api.html)
Eso significa que debes tener en tu sistema una operación clara de cancelación y un estado local consistente para impedir nuevos cobros cuando corresponda. [flow](https://www.flow.cl/docs/api.html)

Buenas prácticas:

- Permite “cancelar al final del período”. [flow](https://www.flow.cl/docs/api.html)
- Guarda `cancelled_at`, `cancel_reason` y `cancel_at_period_end`. [flow](https://www.flow.cl/docs/api.html)
- Si usas cobros recurrentes propios, tu scheduler debe respetar ese estado antes de cobrar. [web.flow](https://web.flow.cl/en-cl/ayuda/)

## Ejemplo de diseño backend

Rutas sugeridas:

- `POST /api/subscriptions/plans/sync`
- `POST /api/subscriptions/register-customer`
- `GET /api/subscriptions/register-status`
- `POST /api/subscriptions/activate`
- `POST /api/subscriptions/cancel`

Modelo lógico:

1. Usuario elige plan. [web.flow](https://web.flow.cl/es-cl/suscripciones-de-pago/)
2. Backend crea o reutiliza plan/customer en Flow. [web.flow](https://web.flow.cl/en-cl/ayuda/)
3. Backend inicia `customer/register`. [web.flow](https://web.flow.cl/en-cl/ayuda/)
4. Usuario completa autorización. [web.flow](https://web.flow.cl/en-cl/ayuda/)
5. Backend consulta `customer/getRegisterStatus`. [web.flow](https://web.flow.cl/en-cl/ayuda/)
6. Si quedó OK, activa la suscripción local. [web.flow](https://web.flow.cl/en-cl/ayuda/)
7. Luego se ejecutan cobros automáticos o la afiliación al plan según tu estrategia. [web.flow](https://web.flow.cl/es-cl/suscripciones-de-pago/)

## Ejemplo conceptual en Node

Este ejemplo es **conceptual** porque la página pública accesible no expone aquí el detalle completo de los parámetros exactos de cada endpoint, pero el flujo sí está respaldado por la ayuda oficial. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)

```ts
import crypto from "crypto";
import express from "express";
import fetch from "node-fetch";

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

const FLOW_API_KEY = process.env.FLOW_API_KEY!;
const FLOW_SECRET_KEY = process.env.FLOW_SECRET_KEY!;
const FLOW_API_URL = process.env.FLOW_API_URL || "https://www.flow.cl/api";
const APP_BASE_URL = process.env.APP_BASE_URL!;

function signParams(params: Record<string, string | number>) {
  const keys = Object.keys(params).sort();
  const toSign = keys.map(k => `${k}${params[k]}`).join("");
  return crypto.createHmac("sha256", FLOW_SECRET_KEY).update(toSign).digest("hex");
}

app.post("/api/subscriptions/register-customer", async (req, res) => {
  const user = req.body.user;

  const params = {
    apiKey: FLOW_API_KEY,
    // completa aquí con los campos exigidos por customer/register
    // nombre, email, externalId, urlReturn, etc. según doc vigente
  };

  const s = signParams(params);
  const body = new URLSearchParams({
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
    s
  });

  const resp = await fetch(`${FLOW_API_URL}/customer/register`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });

  const data = await resp.json();

  // guardar intento de registro en DB
  return res.json(data);
});

app.get("/api/subscriptions/register-status", async (req, res) => {
  const token = String(req.query.token || "");

  const params = { apiKey: FLOW_API_KEY, token };
  const s = signParams(params);

  const body = new URLSearchParams({ apiKey: FLOW_API_KEY, token, s });

  const resp = await fetch(`${FLOW_API_URL}/customer/getRegisterStatus`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });

  const data = await resp.json();

  // si registro ok -> activar customer local y suscripción
  return res.json(data);
});
```

## Qué guardar en tu base

Para no sufrir después, guarda estas referencias desde el día 1. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)

- `user_id`
- `flow_customer_id`
- `flow_plan_id`
- `subscription_status`
- `current_period_start`
- `current_period_end`
- `last_charge_status`
- `last_charge_at`
- `next_charge_at`
- `cancel_at_period_end`
- `metadata`

Además, registra eventos de auditoría porque en billing recurrente los problemas casi siempre aparecen en reintentos, bajas, cambios de plan y conciliación. [web.flow](https://web.flow.cl/en-cl/ayuda/)

## Errores comunes

Los problemas más típicos en suscripciones son parecidos a los de pagos únicos, pero con más énfasis en estado e idempotencia. [flow](https://www.flow.cl/docs/api.html)

- Crear clientes duplicados para el mismo usuario. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- Activar la suscripción antes de verificar `customer/getRegisterStatus`. [web.flow](https://web.flow.cl/en-cl/ayuda/)
- No modelar cancelación al fin de período. [flow](https://www.flow.cl/docs/api.html)
- No separar plan Flow vs plan interno. [web.flow](https://web.flow.cl/en-cl/ayuda/)
- No registrar eventos de renovación/fallo. [web.flow](https://web.flow.cl/en-cl/ayuda/)
- Mezclar credenciales sandbox y producción. La ayuda de Flow separa claramente `https://sandbox.flow.cl/api` y `https://www.flow.cl/api`. [flow](https://www.flow.cl/docs/api.html)

## Sandbox

Flow distingue explícitamente entre producción y sandbox, con cuentas, credenciales y endpoint distintos. [flow](https://www.flow.cl/docs/api.html)
Para pruebas debes usar `https://sandbox.flow.cl/api`, y para producción `https://www.flow.cl/api`; además una cuenta sandbox no sirve en producción y viceversa. [flow](https://www.flow.cl/docs/api.html)

