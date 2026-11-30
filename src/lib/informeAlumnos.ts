import type { FilaAlumno } from './ordenAlumnos';
import { PLANS } from '../data/types';

/** Una fila de la planilla de alumnos. */
export type RenglonAlumno = {
  dni: string;
  apellido: string;
  nombre: string;
  telefono: string;
  plan: string;
  /** Último día cubierto, «dd/mm/aaaa». */
  vence: string;
  estado: 'Al día' | 'Por vencer' | 'Vencido';
  /** Días que le quedan (positivo) o de vencida (negativo). */
  dias: number;
  /** Día de alta, «dd/mm/aaaa». */
  alta: string;
};

const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Separa «Apellido, Nombre» cuando el alumno viejo todavía no tiene apellido propio. */
function apellidoYNombre(m: FilaAlumno['m']): { apellido: string; nombre: string } {
  if (m.lastName) return { apellido: m.lastName, nombre: m.firstName ?? '' };
  return { apellido: '', nombre: m.name };
}

/** Los renglones de la planilla, en el mismo orden en que se ve la lista. */
export function renglonesAlumnos(filas: FilaAlumno[]): RenglonAlumno[] {
  return filas.map(({ m, s }) => ({
    dni: m.dni,
    ...apellidoYNombre(m),
    telefono: m.phone ?? '',
    plan: PLANS[m.plan].short,
    vence: dmy(m.paidUntil),
    estado: s.kind === 'over' ? 'Vencido' : s.kind === 'soon' ? 'Por vencer' : 'Al día',
    dias: s.kind === 'over' ? -s.days : s.days,
    alta: dmy(m.joined),
  }));
}

/** «alumnos-22-11-2026.xlsx». */
export const nombreArchivoAlumnos = (today: string) => `alumnos-${today.slice(8, 10)}-${today.slice(5, 7)}-${today.slice(0, 4)}.xlsx`;

// ExcelJS pesa ~1 MB: se descarga recién cuando se pide la planilla (import dinámico), no al abrir la app.
export async function descargarAlumnos(renglones: RenglonAlumno[], today: string, emitidoPor: string): Promise<string> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'GymAccess';
  wb.lastModifiedBy = emitidoPor;
  wb.created = new Date();
  const hoja = wb.addWorksheet('Alumnos', { views: [{ state: 'frozen', ySplit: 1 }] });
  hoja.columns = [
    { header: 'DNI', key: 'dni', width: 13 },
    { header: 'Apellido', key: 'apellido', width: 22 },
    { header: 'Nombre', key: 'nombre', width: 22 },
    { header: 'Teléfono', key: 'telefono', width: 18 },
    { header: 'Plan', key: 'plan', width: 13 },
    { header: 'Vence', key: 'vence', width: 13 },
    { header: 'Estado', key: 'estado', width: 13 },
    { header: 'Días (negativo = vencida)', key: 'dias', width: 24 },
    { header: 'Alta', key: 'alta', width: 13 },
  ];
  hoja.getRow(1).font = { bold: true };
  hoja.autoFilter = { from: 'A1', to: 'I1' };
  // El DNI y el teléfono van como texto: una planilla no tiene que quitarles ceros ni convertirlos en notación científica.
  for (const r of renglones) hoja.addRow(r);
  hoja.getColumn('dni').numFmt = '@';
  hoja.getColumn('telefono').numFmt = '@';

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const nombre = nombreArchivoAlumnos(today);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return nombre;
}
