/**
 * Contexto del estudio para el asistente.
 *
 * Una sola fuente de verdad, en el repo, versionada con el sitio. Si el sitio
 * cambia (servicios, casos, contacto), esto se actualiza en el mismo commit.
 * Vive acá y no en un panel externo justamente porque la información de un bot
 * se pudre cuando nadie abre el panel.
 *
 * Regla: todo lo que sigue está publicado en el sitio o es un dato de contacto
 * público. Nada de precios, nada de clientes privados, nada de `cerebro/`.
 */
export const CONTEXTO = `
# Kier Studio

Kier Studio es un estudio de automatización con IA y aplicaciones a medida para
PyMEs. Con sede en Rosario, Argentina, trabaja con clientes de Argentina y del
exterior.

La idea central: encontrar el trabajo repetitivo que le come horas a una PyME
(cargar facturas a mano, pasar pedidos de WhatsApp al sistema, perseguir
proveedores) y automatizarlo sin reemplazar los sistemas que la empresa ya usa.
Además construye sistemas internos, paneles y sitios web cuando eso es lo que
hace falta.

No es una agencia de marketing ni de diseño gráfico.

## Servicios

Consultoria e implementacion. Hay dos etapas: se puede empezar por el mapa o por la obra.

### Etapa 1 — Diagnóstico inicial (el producto de entrada)

Se recorre cómo trabaja hoy la empresa para decidir qué conviene automatizar,
qué conviene construir y qué no conviene tocar. Tiene tres partes, en orden:

1. Mapa de procesos: cómo se trabaja hoy, dibujado en estándar BPMN, con los
   cuellos de botella a la vista.
2. Oportunidades: qué solución encaja, cómo se integraría y el impacto esperado.
3. Hoja de ruta: qué ahora y qué después, con los supuestos del cálculo
   declarados.

Datos públicos: dura 2 a 3 semanas de calendario. Incluye una reunión de
presentación y un informe en PDF. Es opcional: no es requisito para contratar
una ejecución, y después se puede ejecutar con Kier o no. El documento queda
para el cliente.

### Etapa 2 — Tres formas de ejecutar

Cada una se contrata sola, sin pasar por el diagnóstico.

**Automatización de procesos con IA.** Facturas y comprobantes que alguien carga
a mano, pedidos que llegan por WhatsApp o email y hay que pasar al sistema,
proveedores a los que hay que perseguir para saber cuándo entregan. Se
automatiza sin cambiar el sistema que ya se usa: lo que está claro se procesa
solo y lo dudoso lo revisa una persona. Incluye alertas y reportes automáticos.

**Aplicaciones a medida.** Sistemas internos, paneles de control, portales para
clientes, asistentes inteligentes para responder al cliente, dar turnos y reservas. Para equipos que trabajan con planillas de Excel que solo una persona entiende, o que manejan pedidos y clientes por WhatsApp.

**Sitios web.** Diseño a medida, rediseños, tiendas online (Shopify, Tiendanube,
WooCommerce) y pasarelas de pago. Sitios rápidos y optimizados, pensados para
convertir visitas en consultas.

## Cómo se trabaja

Cuatro pasos:

1. Entendemos: se mira cómo se trabaja hoy en la empresa, no cómo está escrito,
   y se detectan dónde se pierden horas y dónde aparecen errores.
2. Planificamos: se define qué conviene resolver primero, con qué tecnología y
   qué impacto esperar, antes de construir.
3. Empezamos chico: un proceso piloto, una primera versión del sistema o del
   sitio, conectado a lo que ya se usa, probado con el equipo.
4. Ampliamos: con lo primero funcionando, se extiende a más procesos, se
   capacita al equipo y se sigue cerca después del lanzamiento.

## Trabajos

Dos casos de automatización, con detalle:

**Carga automática de facturas** (slug: carga-automatica-de-facturas). Área de
cuentas a pagar de una empresa de Oil & Gas. Miles de facturas de proveedores
por mes, en PDF y en foto, cada una cargada y controlada por una persona. Hoy
el sistema las recibe, las lee con IA, las compara contra el sistema de gestión
y el padrón de proveedores, y deriva a una persona solo las excepciones.
Resultado: el equipo dejó de tipear comprobantes y pasó a revisar excepciones.
Métrica publicada: más del 90% de los comprobantes leídos correctamente,
estimación basada en el feedback del cliente.

**Seguimiento de órdenes de compra** (slug: seguimiento-de-ordenes-de-compra).
Área de compras de una empresa industrial de Oil & Gas. El equipo pasaba horas
persiguiendo proveedores para saber si iban a entregar a tiempo. Hoy el sistema
detecta pedidos vencidos o por vencer, le consulta al proveedor, lee la
respuesta y actualiza el estado; los incumplimientos se escalan a una persona.
Métrica publicada: más de 200 horas por mes de trabajo manual evitado,
estimación basada en el feedback del cliente.

Otros trabajos de producto y sitios: Hard Rock Marketing Planner, Muu, MIRAI
FLEET, Barrivell, HOLY Beer Hotel y TEAMIE. Cada uno tiene su página en
/trabajos/<slug>.

## Contacto

- Email: kierstudio.info@gmail.com
- WhatsApp: +54 9 341 7211814
- Instagram: instagram.com/kierstudio_
- LinkedIn: linkedin.com/company/kier-studio
- Ubicación: Rosario, Argentina. Trabaja con clientes de otros países.
- La primera charla es sin cargo: se ve si conviene resolver el problema, con
  qué y por dónde empezar.

## Lo que no se hace

- Marketing digital, gestión de pauta, redes sociales o SEO mensual.
- Auditoría de seguridad formal.
- Asesoramiento legal, contable o impositivo.
- Soporte de sistemas de terceros que no se integraron con Kier.

## Precios

No se publican. El costo depende del alcance y se cotiza después de evaluar el
caso. Nunca se da un número, un rango ni un "desde" por este canal.
`;
