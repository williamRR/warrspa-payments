
## Flujo básico

Flow indica que para generar un link de pago debes usar `payment/create`, redirigir al cliente al link entregado, y luego, cuando Flow notifica el pago, consultar el estado con `payment/getStatus`. [web.flow](https://web.flow.cl/es-cl/ayuda/)
Ese flujo evita confiar en el retorno del navegador, porque la confirmación válida llega por POST a tu `urlConfirmation` y desde ahí verificas el estado de la transacción en la API. [flow](https://www.flow.cl/docs/api.html)

Flujo recomendado:

1. Tu backend crea la orden en Flow con `payment/create`. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
2. Flow responde con un `url` y un `token` para redirigir al pagador. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
3. El usuario paga en la pasarela de Flow. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
4. Flow envía una notificación POST a tu `urlConfirmation` con un `token`. [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/)
5. Tu servidor llama `payment/getStatus` usando ese `token` y confirma el estado. [flow](https://www.flow.cl/docs/api.html)
6. Tu frontend puede mostrar un resultado en `urlReturn`, pero el estado oficial debe salir de tu backend. [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/)

## Credenciales y entorno

Necesitas una cuenta Flow y obtener `apiKey` y `secretKey` desde tu cuenta o portal de integración; además debes configurar la URL del API para producción o sandbox según corresponda. [ayuda.bsale](https://ayuda.bsale.io/support/solutions/articles/151000218068-integrar-flow-como-pasarela-de-pago)
El cliente oficial PHP de Flow muestra explícitamente que debes configurar `APIKEY`, `SECRETKEY`, `APIURL` y `BASEURL`. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)

Qué debes guardar en variables de entorno:

- `FLOW_API_KEY` = tu apiKey. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- `FLOW_SECRET_KEY` = tu secretKey. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- `FLOW_API_URL` = endpoint de sandbox o producción. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- `APP_BASE_URL` = URL pública de tu sistema, usada para `urlConfirmation` y `urlReturn`. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)

Buenas prácticas mínimas:

- Nunca expongas `secretKey` en frontend. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- Toda firma y toda llamada a Flow deben salir desde backend. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- `urlConfirmation` debe ser pública y accesible desde Internet. [ayuda.bsale](https://ayuda.bsale.io/support/solutions/articles/151000218068-integrar-flow-como-pasarela-de-pago)

## Endpoints clave

Para cobrar con Flow, los métodos más importantes son estos. [web.flow](https://web.flow.cl/es-cl/ayuda/)

| Método | Para qué sirve |
|---|---|
| `payment/create` | Crear la orden y obtener el link/token de pago.  [web.flow](https://web.flow.cl/es-cl/ayuda/) |
| `payment/getStatus` | Consultar el estado real de un pago usando el token recibido.  [flow](https://www.flow.cl/docs/api.html) |
| `payment/getPayments` | Listar pagos recibidos en un día determinado.  [web.flow](https://web.flow.cl/es-cl/ayuda/) |

Estados mencionados en una guía técnica de integración de terceros para Flow:

| Estado | Significado |
|---|---|
| `1` | Pendiente de pago.  [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/) |
| `2` | Pagada.  [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/) |
| `3` | Rechazada.  [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/) |
| `4` | Anulada.  [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/) |

## Estructura de integración

La arquitectura simple y sana es separar claramente frontend, backend y webhook. [flow](https://www.flow.cl/docs/api.html)

- Frontend: pide a tu backend crear el pago y luego redirige al usuario al link de Flow. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- Backend API: firma parámetros, llama a Flow y devuelve la URL de pago. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- Webhook `urlConfirmation`: recibe token POST, consulta `payment/getStatus`, valida monto/orden y actualiza la base de datos. [web.flow](https://web.flow.cl/es-cl/ayuda/)
- Página `urlReturn`: solo muestra estado amigable; no debe confirmar por sí sola el pago. [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/)

Modelo mental útil:

- `urlReturn` = experiencia usuario. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- `urlConfirmation` = verdad del sistema. [web.flow](https://web.flow.cl/es-cl/ayuda/)

## Paso a paso

### 1. Crear la orden

El ejemplo oficial del cliente PHP muestra que `payment/create` recibe parámetros como `commerceOrder`, `subject`, `currency`, `amount`, `email`, `paymentMethod`, `urlConfirmation`, `urlReturn` y opcionalmente `optional`. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
Ese mismo ejemplo luego usa la respuesta para construir la redirección como `response["url"] + "?token=" + response["token"]`. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)

Campos importantes:

- `commerceOrder`: identificador único de tu orden interna. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- `subject`: descripción del cobro. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- `currency`: por ejemplo `CLP`. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- `amount`: monto a cobrar. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- `email`: correo del cliente. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- `paymentMethod`: método de pago permitido, si quieres restringirlo. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- `urlConfirmation`: webhook backend. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- `urlReturn`: página a la que vuelve el cliente. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- `optional`: JSON con metadata propia, por ejemplo `userId`, `cartId`, `planId`. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)

Ejemplo de payload conceptual:

```json
{
  "commerceOrder": "ORD-20260331-0001",
  "subject": "Compra tienda",
  "currency": "CLP",
  "amount": 19990,
  "email": "cliente@correo.cl",
  "paymentMethod": 9,
  "urlConfirmation": "https://tuapp.cl/api/flow/confirm",
  "urlReturn": "https://tuapp.cl/pagos/retorno",
  "optional": "{\"cartId\":123,\"userId\":45}"
}
```

### 2. Redirigir al usuario

Según el ejemplo oficial, una vez creado el pago debes enviar al usuario a la URL entregada por Flow junto al token. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)

Ejemplo:

```ts
window.location.href = `${url}?token=${token}`;
```

No intentes procesar la tarjeta tú mismo si estás usando este flujo; el pago ocurre en la pasarela alojada por Flow. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)

### 3. Recibir la confirmación

Flow señala que cuando el cliente realiza el pago envía una notificación a la URL de confirmación del comercio, y esa notificación consiste en un `token` enviado vía POST. [web.flow](https://web.flow.cl/es-cl/ayuda/)
Tu endpoint debe leer ese token, consultar `payment/getStatus` y decidir el estado final de la orden solo con esa respuesta. [flow](https://www.flow.cl/docs/api.html)

Reglas críticas en este endpoint:

- Debe ser `POST`. [web.flow](https://web.flow.cl/es-cl/ayuda/)
- Debe responder rápido. [flow](https://www.flow.cl/docs/api.html)
- Debe ser idempotente, porque una notificación puede repetirse. [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/)
- Debe validar que `commerceOrder`, `amount`, `currency` y el identificador de tu compra coincidan con tu base de datos antes de marcar pagado. [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/)

### 4. Consultar estado real

La documentación resumida de Flow y su ayuda indican que debes usar `payment/getStatus` con el token recibido. [flow](https://www.flow.cl/docs/api.html)
No confirmes por “el usuario volvió a `urlReturn`”, porque el usuario puede cerrar la pestaña, volver tarde o incluso manipular el frontend. [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/)

Checklist de validación de `getStatus`:

- El token existe y viene desde Flow. [web.flow](https://web.flow.cl/es-cl/ayuda/)
- La respuesta corresponde a tu `commerceOrder`. [flow](https://www.flow.cl/docs/api.html)
- El monto coincide exactamente. [flow](https://www.flow.cl/docs/api.html)
- La moneda coincide. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- El estado es `2` antes de liberar producto o servicio. [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/)

### 5. Mostrar resultado al usuario

`urlReturn` sirve para la experiencia de usuario final y puede mostrar “pago recibido”, “pago pendiente” o “pago rechazado”, pero idealmente consultando a tu backend, no directamente a Flow. [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/)
Lo más sólido es que esa pantalla consulte tu orden interna por `commerceOrder` y muestre el estado ya confirmado por tu webhook. [flow](https://www.flow.cl/docs/api.html)

## Implementación en backend

Flow publica un cliente oficial PHP y su ejemplo de integración usa exactamente este patrón de creación y redirección. [github](https://github.com/flowcl/PHP-API-CLIENT)
Aunque uses Node, Python, Go o Java, la lógica es la misma: firmar parámetros, llamar al endpoint de Flow y verificar el webhook consultando estado. [flow](https://www.flow.cl/docs/api.html)

Estructura sugerida de rutas:

- `POST /api/payments/flow/create`
- `POST /api/payments/flow/confirm`
- `GET /api/orders/:id/payment-status`

Tabla de responsabilidades:

| Ruta | Qué hace |
|---|---|
| `/create` | Crea orden Flow y devuelve `url`, `token` o URL final de redirección.  [web.flow](https://web.flow.cl/es-cl/api-de-integracion/) |
| `/confirm` | Recibe POST con `token`, llama `payment/getStatus`, valida y actualiza la orden.  [flow](https://www.flow.cl/docs/api.html) |
| `/payment-status` | Expone al frontend el estado interno de la orden.  [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/) |

## Ejemplo en Node.js

El siguiente ejemplo es una guía práctica de integración; los nombres exactos de firma y serialización deben ajustarse a la especificación vigente de la documentación oficial de Flow. [flow](https://www.flow.cl/docs/api.html)

### 1. Crear pago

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

app.post("/api/payments/flow/create", async (req, res) => {
  const orderId = `ORD-${Date.now()}`;
  const amount = 19990;

  const params = {
    apiKey: FLOW_API_KEY,
    commerceOrder: orderId,
    subject: "Compra tienda",
    currency: "CLP",
    amount,
    email: "cliente@correo.cl",
    urlConfirmation: `${APP_BASE_URL}/api/payments/flow/confirm`,
    urlReturn: `${APP_BASE_URL}/pagos/retorno`
  };

  const s = signParams(params);

  const body = new URLSearchParams({
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
    s
  });

  const resp = await fetch(`${FLOW_API_URL}/payment/create`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });

  const data = await resp.json();

  // Guarda orderId + token esperado + amount en DB
  return res.json({
    orderId,
    redirectUrl: `${data.url}?token=${data.token}`
  });
});
```

### 2. Confirmación webhook

```ts
app.post("/api/payments/flow/confirm", async (req, res) => {
  try {
    const token = req.body.token;
    if (!token) return res.status(400).send("missing token");

    const params = {
      apiKey: FLOW_API_KEY,
      token
    };

    const s = signParams(params);
    const body = new URLSearchParams({
      apiKey: FLOW_API_KEY,
      token,
      s
    });

    const resp = await fetch(`${FLOW_API_URL}/payment/getStatus`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body
    });

    const status = await resp.json();

    // 1) Buscar orden por commerceOrder/token
    // 2) Verificar amount y currency
    // 3) Si status.status === 2 => marcar pagada
    // 4) Si ya estaba pagada => no duplicar
    // 5) Registrar payload completo para auditoría

    return res.status(200).send("ok");
  } catch (e) {
    return res.status(500).send("error");
  }
});
```

### 3. Retorno frontend

```ts
app.get("/pagos/retorno", async (req, res) => {
  res.send("Estamos verificando tu pago. Puedes cerrar esta ventana.");
});
```

## Qué validar siempre

La confirmación de pago debe basarse en más de un campo, no solo en “estado pagado”. [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/)

Valida al menos:

- `commerceOrder` esperado. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- `amount` exacto. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- `currency` correcta. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- Estado final consultado con `payment/getStatus`. [web.flow](https://web.flow.cl/es-cl/ayuda/)
- Que la orden no haya sido procesada antes. [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/)

Además:

- Guarda logs de request y response del webhook. [flow](https://www.flow.cl/docs/api.html)
- Implementa idempotencia por `commerceOrder` o por identificador de transacción. [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/)
- No entregues productos digitales antes de la confirmación backend. [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/)

## Errores comunes

Los errores más típicos al integrar Flow aparecen justo en el manejo de redirección, webhook y credenciales. [ayuda.bsale](https://ayuda.bsale.io/support/solutions/articles/151000218068-integrar-flow-como-pasarela-de-pago)

- Confiar en `urlReturn` como confirmación de pago. Error; solo sirve para UX. [flow](https://www.flow.cl/docs/api.html)
- No dejar pública la `urlConfirmation`. Entonces Flow no puede notificar. [ayuda.bsale](https://ayuda.bsale.io/support/solutions/articles/151000218068-integrar-flow-como-pasarela-de-pago)
- Exponer `secretKey` en cliente web o app móvil. Error grave de seguridad. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- No validar monto ni moneda al recibir el estado. [flow](https://www.flow.cl/docs/api.html)
- No manejar reintentos o dobles confirmaciones. [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/)
- Usar la credencial o endpoint equivocado entre sandbox y producción. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)

## Secuencia recomendada

Secuencia corta y robusta:

```text
Frontend -> Backend: crear pago
Backend -> Flow: payment/create
Flow -> Backend: url + token
Backend -> Frontend: redirectUrl
Frontend -> Flow Checkout: redirección
Flow -> Backend webhook: token POST a urlConfirmation
Backend -> Flow: payment/getStatus
Backend -> DB: actualizar orden
Frontend -> Backend: consultar estado orden
```

Ese diseño desacopla la UX del resultado real del pago y es el patrón más seguro para producción. [web.flow](https://web.flow.cl/es-cl/ayuda/)

## Mínimo viable para salir a producción

Antes de publicar:

- Cuenta Flow activa y credenciales correctas. [ayuda.bsale](https://ayuda.bsale.io/support/solutions/articles/151000218068-integrar-flow-como-pasarela-de-pago)
- Sandbox probado con órdenes exitosas y rechazadas. [web.flow](https://web.flow.cl/es-cl/api-de-integracion/)
- `payment/create` funcionando. [web.flow](https://web.flow.cl/es-cl/ayuda/)
- Webhook `urlConfirmation` público y estable. [web.flow](https://web.flow.cl/es-cl/ayuda/)
- Consulta `payment/getStatus` validando monto y orden. [web.flow](https://web.flow.cl/es-cl/ayuda/)
- Idempotencia y logs. [blog.zenitx](https://blog.zenitx.com/integrar-pagos-con-flow-en-tu-app-chile/)
- Estado interno de orden desacoplado del frontend. [flow](https://www.flow.cl/docs/api.html)

