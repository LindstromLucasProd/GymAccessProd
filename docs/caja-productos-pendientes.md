# Caja y Productos: problemas para resolver

Revisión del 21/11/2026 sobre la rama `feat/caja-productos` (GA-14). Los números de línea corresponden a ese momento.

**Cómo se revisó:** lectura del código. TypeScript, ESLint y los 177 tests unitarios pasan. Los problemas no se reprodujeron todavía, y faltan correr los tests de la base (`supabase test db`, necesita Docker) y probar las pantallas en el navegador.

**Estado al 22/11/2026:** las tareas 1 a 10 están implementadas y verificadas en local, sin commitear. Falta lo que sigue sin marcar en «Antes de mergear».

## Decisión tomada

- [x] **Definir qué pasa con los movimientos cuando la caja está cerrada (tarea 4).** Decidido: se bloquean los movimientos en efectivo y se agrega "reabrir caja" con motivo obligatorio.

## Afectan plata o vencimientos

- [x] **1. Cobrar desde Pendientes no cobra la deuda**

  - **Problema:** el modal abre con una cuota nueva y la deuda sin marcar. Al confirmar se cobra otro mes, se extiende el vencimiento y la deuda sigue igual.
  - **Dónde:** [Pendientes.tsx:114](../src/pages/admin/caja/Pendientes.tsx#L114), [CobrarModal.tsx:131](../src/pages/admin/caja/CobrarModal.tsx#L131).
  - **Listo cuando:** desde Pendientes el modal abre sin cuota, con esa deuda incluida y su saldo como total.

- [x] **2. Anular el cobro de un alta deja al alumno activo**

  - **Problema:** `anotar_pagos` crea el cobro sin `vence_antes` ni `vence_despues`, así que `anular_cobro` no puede volver atrás el vencimiento.
  - **Dónde:** [schema.sql:1066](../supabase/schema.sql#L1066).
  - **Listo cuando:** al anular el primer pago de un alumno, deja de figurar con la cuota al día. Cubrir también `registrar_cobro`, que usa la misma función.

- [x] **3. Anular no restaura el plan ni el día de ciclo**

  - **Problema:** `cobrar` cambia `plan`, `vence` y `dia_ciclo`, pero `anular_cobro` solo restaura `vence`. Un alumno Mensual cobrado como Anual por error queda en Anual.
  - **Dónde:** [schema.sql:1283](../supabase/schema.sql#L1283).
  - **Listo cuando:** el cobro guarda los valores anteriores y anularlo restaura los tres, si nadie renovó después.

- [x] **4. La caja cerrada sigue aceptando movimientos**

  - **Problema:** un cobro en efectivo posterior al cierre no entra en ningún arqueo. Anular un cobro de otro día tampoco descuenta de la caja actual el efectivo devuelto. Lo mismo aplica a gastos con fecha de un día cerrado y a retiros.
  - **Dónde:** [schema.sql:1217](../supabase/schema.sql#L1217), [schema.sql:1276](../supabase/schema.sql#L1276), [schema.sql:1299](../supabase/schema.sql#L1299), [schema.sql:1314](../supabase/schema.sql#L1314), [schema.sql:1376](../supabase/schema.sql#L1376).
  - **Listo cuando:** todo movimiento de efectivo queda en exactamente un arqueo, según la decisión de arriba, y hay tests de la base que lo cubren.

- [x] **5. El Excel mezcla cuotas y productos**

  - **Problema:** `pagar_cobro` asigna el plan a todo el pago. Mensual $50.000 + Agua $1.500 figura como Mensual $51.500, y las ventas de solo productos no aparecen.
  - **Dónde:** [schema.sql:1038](../supabase/schema.sql#L1038), [informeCobros.ts:133](../src/lib/informeCobros.ts#L133).
  - **Listo cuando:** el Excel separa cuotas y productos, y su total coincide con "Cobrado" de la Caja en el mismo mes.

- [x] **6. Gastos y retiros no se pueden corregir**
  - **Problema:** no existe editar ni anular, así que un monto mal cargado desajusta la caja para siempre.
  - **Dónde:** [schema.sql:1288](../supabase/schema.sql#L1288), [schema.sql:1306](../supabase/schema.sql#L1306), [Gastos.tsx](../src/pages/admin/caja/Gastos.tsx).
  - **Listo cuando:** se pueden anular con motivo, sin borrarse, quedan en auditoría y dejan de contar en los totales y en la caja.

## Información incompleta o trabas de uso

- [x] **7. Los pagos de deudas viejas no aparecen en la lista de Cobros**

  - **Problema:** la lista trae los cobros creados en el período. Un pago de hoy sobre una deuda anterior sube "Cobrado", pero no se ve en Cobros ni en Últimos movimientos.
  - **Dónde:** [caja.ts:217](../src/data/caja.ts#L217), [Cobros.tsx:161](../src/pages/admin/caja/Cobros.tsx#L161).
  - **Listo cuando:** todo pago del período se puede ver en la lista y el total coincide con "Cobrado".

- [x] **8. Cierres solo trae los últimos 120 días**

  - **Problema:** los meses anteriores aparecen vacíos aunque tengan cierres.
  - **Dónde:** [caja.ts:255](../src/data/caja.ts#L255).
  - **Listo cuando:** la consulta usa el período elegido, y el aviso de cajas sin cerrar sigue funcionando.

- [x] **9. Un día con ventas sin caja abierta no genera aviso**

  - **Problema:** solo se detectan las cajas abiertas y sin cerrar. Si nunca se abrió, ese día no aparece en Cierres ni se puede cerrar después.
  - **Dónde:** [caja.ts:270](../src/data/caja.ts#L270), [Cierres.tsx:14](../src/pages/admin/caja/Cierres.tsx#L14).
  - **Listo cuando:** un día anterior con movimientos de efectivo y sin cierre aparece en Cierres y genera el aviso.

- [x] **10. "Nada" falla si antes se eligieron dos medios de pago**
  - **Problema:** la validación de dos medios corre aunque el pago sea $0, y el botón para volver a un solo medio queda oculto.
  - **Dónde:** [caja.ts:358](../src/lib/caja.ts#L358), [CobrarModal.tsx:651](../src/pages/admin/caja/CobrarModal.tsx#L651).
  - **Listo cuando:** con pago $0 se puede dejar todo pendiente, sin importar los medios elegidos antes.

## Antes de mergear

- [ ] Correr los tests de la base con Docker: `supabase test db`. Los mismos tests ya pasaron con pgTAP en PGlite y en PostgreSQL 17 local, con `auth` y `storage` simulados.
- [x] Agregar tests para las tareas 1 a 6.
- [ ] Probar en el navegador: cobro, deuda, anulación, apertura, cierre y reapertura de caja, gasto, retiro, reposición y ajuste de stock.
- [ ] Commitear los cambios de estas tareas.
- [ ] Aplicar `supabase/schema.sql` en la base remota, en un momento sin cobros en curso: la primera vez bloquea `cobros` mientras numera los existentes. El front nuevo necesita este esquema para cargar la Caja.
