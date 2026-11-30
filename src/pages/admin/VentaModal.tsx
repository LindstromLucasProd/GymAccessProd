import { useState, type FormEvent } from 'react';
import { IconMinus, IconPlus, IconSearch } from '../../components/Icons';
import { Choice, MethodIcon, Modal } from '../../components/ui';
import { cobrar } from '../../data/caja';
import { useStore } from '../../data/store';
import { METHOD_LIST, type MethodId } from '../../data/types';
import { partesDelPago, textoCobrar, validarCobro, type Producto } from '../../lib/caja';
import { fmtMoney, norm } from '../../lib/format';

/** Efectivo primero: es el caso más común en el mostrador. */
const MEDIOS = (['efectivo', 'transferencia', 'mercadopago'] as MethodId[]).map((id) => ({
  id,
  label: (
    <>
      <MethodIcon method={id} size={22} />
      {METHOD_LIST.find((m) => m.id === id)!.label}
    </>
  ),
}));

/**
 * «Venta de producto»: uno o varios productos con su cantidad, cobrados en el momento y sin alumno. La base (función `cobrar`)
 * descuenta el stock y anota el movimiento y el pago, así la venta aparece en la Caja.
 */
export function VentaModal({
  productos,
  onClose,
  onDone,
  onError,
}: {
  /** Los productos activos. */
  productos: Producto[];
  onClose: () => void;
  onDone: (msg: string) => void;
  /** La base rechazó la venta (p. ej. cambió el stock): conviene volver a traer los productos. */
  onError: () => void;
}) {
  const { refresh } = useStore();
  const [q, setQ] = useState('');
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [medio, setMedio] = useState<MethodId | ''>('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const elegidos = productos.filter((p) => (cantidades[p.id] ?? 0) > 0);
  const total = elegidos.reduce((s, p) => s + p.precio * cantidades[p.id], 0);
  const unidades = elegidos.reduce((s, p) => s + cantidades[p.id], 0);
  const t = norm(q.trim());
  const visibles = productos.filter((p) => !t || norm(p.nombre).includes(t));

  const poner = (id: string, cantidad: number) => {
    setCantidades((c) => ({ ...c, [id]: cantidad }));
    setError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    if (!elegidos.length) return setError('Agregá al menos un producto.');
    const medios = medio ? [medio] : [];
    const problema = validarCobro({
      sinAlumno: true,
      hayAlumno: false,
      cuota: null,
      productos: elegidos.map((p) => ({ cantidad: cantidades[p.id], stock: p.stock, nombre: p.nombre })),
      deudas: 0,
      total,
      paga: total,
      medios,
      monto2: 0,
      esEntrenador: false,
    });
    if (problema) return setError(problema);
    setEnviando(true);
    try {
      await cobrar({
        productos: elegidos.map((p) => ({ id: p.id, cantidad: cantidades[p.id] })),
        deudas: [],
        pagos: partesDelPago(total, medios, 0),
      });
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
      onError();
      return;
    }
    // La venta ya quedó guardada: si falla la recarga no se muestra como error (se podría cobrar dos veces).
    await Promise.resolve(refresh()).catch(() => undefined);
    onDone(`Venta de ${fmtMoney(total)} · ${unidades} ${unidades === 1 ? 'unidad' : 'unidades'}`);
  };

  return (
    <Modal title="Venta de producto" onClose={onClose}>
      <form className="modal-form cobro-form" onSubmit={submit} noValidate>
        <label className="search-box">
          <IconSearch size={20} sw={2.4} />
          <input autoFocus placeholder="Buscar producto" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar producto" />
        </label>

        <div className="cobro-bloque">
          {visibles.map((p) => {
            const n = cantidades[p.id] ?? 0;
            return (
              <div key={p.id} className="cobro-linea">
                <div className="row-main">
                  <span className="row-title ellipsis">{p.nombre}</span>
                  <span className="row-sub">
                    {fmtMoney(p.precio)} c/u · {p.stock > 0 ? `quedan ${p.stock}` : 'sin stock'}
                  </span>
                </div>
                <div className="cobro-stepper">
                  <button type="button" aria-label={`Uno menos de ${p.nombre}`} onClick={() => poner(p.id, n - 1)} disabled={n <= 0}>
                    <IconMinus size={16} sw={2.4} />
                  </button>
                  <span className="num" aria-live="polite">
                    {n}
                  </span>
                  <button
                    type="button"
                    aria-label={`Uno más de ${p.nombre}`}
                    onClick={() => poner(p.id, n + 1)}
                    disabled={n >= Math.min(p.stock, 99)}
                  >
                    <IconPlus size={16} sw={2.4} />
                  </button>
                </div>
                <span className="num cobro-linea-total">{n ? fmtMoney(p.precio * n) : '—'}</span>
              </div>
            );
          })}
          {!visibles.length && (
            <div className="empty">{productos.length ? 'Ningún producto con ese nombre' : 'No hay productos activos'}</div>
          )}
        </div>

        <div className="cobro-total">
          <span>Total{unidades > 0 && ` · ${unidades} u.`}</span>
          <span className="num">{fmtMoney(total)}</span>
        </div>

        <div className="cobro-bloque">
          <span className="cobro-label">Medio de pago</span>
          <Choice
            label="Medio de pago"
            options={MEDIOS}
            value={medio as MethodId}
            onChange={(x) => {
              setMedio(x);
              setError(null);
            }}
          />
        </div>

        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <button className="btn btn-y btn-xl" disabled={enviando}>
          {enviando ? 'Guardando…' : textoCobrar(total, total, fmtMoney)}
        </button>
      </form>
    </Modal>
  );
}
