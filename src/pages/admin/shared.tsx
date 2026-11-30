import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { IconChevronLeft } from '../../components/Icons';
import { StatusDot } from '../../components/ui';
import { memberStatus, statusColor, useStore } from '../../data/store';
import type { Entry, Member } from '../../data/types';
import { fmtTime, fmtWhen } from '../../lib/dates';
import { fmtDni } from '../../lib/format';
import { useSalida } from './AdminContext';

export function PageHead({
  title,
  back,
  antes,
  children,
}: {
  title: ReactNode;
  back?: { to: string; label: string };
  /** Algo a la izquierda del título (la foto en la ficha de un alumno). */
  antes?: ReactNode;
  children?: ReactNode;
}) {
  const pedirSalida = useSalida();
  const navigate = useNavigate();
  return (
    <div className="page-head">
      {antes}
      <div className="page-title">
        {back && (
          <Link
            to={back.to}
            className="back-link"
            onClick={(e) => {
              // Con algo sin entregar en pantalla, «volver» pide confirmar; sin eso es un enlace común (también con Ctrl o clic medio).
              if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              pedirSalida(() => navigate(back.to));
            }}
          >
            <IconChevronLeft size={20} sw={2.6} />
            <span>{back.label}</span>
          </Link>
        )}
        <h1>{title}</h1>
      </div>
      {children && <div className="page-actions">{children}</div>}
    </div>
  );
}

/** Filtros como fichas con número grande. */
export function FilterChips<T extends string>({
  items,
  value,
  onChange,
}: {
  items: { id: T; label: string; count?: number; color?: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="chips" role="tablist">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          role="tab"
          aria-selected={it.id === value}
          className={`chip${it.id === value ? ' is-on' : ''}`}
          onClick={() => onChange(it.id)}
        >
          {it.count !== undefined && (
            <span className="num" style={{ color: it.id === value ? undefined : it.color }}>
              {it.count}
            </span>
          )}
          <span>{it.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({
  items,
  value,
  onChange,
}: {
  items: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg" role="tablist">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          role="tab"
          aria-selected={it.id === value}
          className={it.id === value ? 'is-on' : ''}
          onClick={() => onChange(it.id)}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

export const RESULT_LABEL: Record<Entry['result'], string> = {
  ok: 'Entró',
  no: 'Rechazado · cuota vencida',
  unk: 'DNI no registrado',
};

/** Cómo se muestra un ingreso por la puerta. */
export function entryView(e: Entry, member: Member | undefined, today: string) {
  if (e.result === 'unk') return { kind: 'unk' as const, num: '?', label: 'no registrado', color: 'var(--yTx)' };
  if (e.result === 'no') return { kind: 'over' as const, num: '✕', label: 'rechazado', color: 'var(--noTx)' };
  const s = member ? memberStatus(member, today) : { kind: 'ok' as const, days: 0 };
  // Si entró y hoy ya está vencido (pasaron días), se muestra como al día igual: el registro es del momento.
  const kind = s.kind === 'soon' ? ('soon' as const) : ('ok' as const);
  return { kind, num: String(Math.max(0, s.kind === 'over' ? 0 : s.days)), label: 'días', color: statusColor(kind) };
}

/** `compact`: para la ficha de un alumno (sin repetir nombre, con fecha). */
export function EntryRow({ e, compact = false, conDia = false }: { e: Entry; compact?: boolean; conDia?: boolean }) {
  const { byDni, today } = useStore();
  const m = byDni.get(e.dni);
  const v = entryView(e, m, today);
  const content = (
    <>
      <StatusDot kind={v.kind} />
      {compact ? (
        <div className="row-main">
          <span className="row-title">{fmtWhen(e.at, today)}</span>
          <span className="row-sub">{RESULT_LABEL[e.result]}</span>
        </div>
      ) : (
        <div className="row-main">
          <span className="row-title ellipsis">{m ? m.name : 'DNI no registrado'}</span>
          <span className="row-sub">
            {conDia ? fmtWhen(e.at, today) : fmtTime(e.at)} · DNI {fmtDni(e.dni)}
          </span>
        </div>
      )}
      {!(compact && (v.kind === 'ok' || v.kind === 'soon')) && (
        <div className="row-num">
          <span className="num" style={{ color: v.color }}>
            {v.num}
          </span>
          <span>{v.label}</span>
        </div>
      )}
    </>
  );
  return m && !compact ? (
    <li>
      <Link to={`/admin/alumnos/${m.dni}`} className="row row-btn">
        {content}
      </Link>
    </li>
  ) : (
    <li className="row">{content}</li>
  );
}
