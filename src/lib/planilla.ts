/** Descarga de planillas de Excel (.xlsx) con una o varias hojas. ExcelJS pesa ~1 MB: se baja recién al pedir la planilla. */

export type ColumnaPlanilla = {
  header: string;
  key: string;
  width: number;
  /** Va como texto (DNI, teléfonos): una planilla no tiene que quitarles ceros ni pasarlos a notación científica. */
  texto?: boolean;
};
export type HojaPlanilla = { nombre: string; columnas: ColumnaPlanilla[]; filas: Record<string, string | number>[] };

/** «estadisticas-24-11-2026.xlsx» a partir de un prefijo y el día de hoy (AAAA-MM-DD). */
export const nombreArchivo = (prefijo: string, today: string) =>
  `${prefijo}-${today.slice(8, 10)}-${today.slice(5, 7)}-${today.slice(0, 4)}.xlsx`;

/** Arma el libro y lo descarga. Devuelve el nombre del archivo. */
export async function descargarPlanilla(archivo: string, hojas: HojaPlanilla[], emitidoPor: string): Promise<string> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'GymAccess';
  wb.lastModifiedBy = emitidoPor;
  wb.created = new Date();
  for (const h of hojas) {
    const hoja = wb.addWorksheet(h.nombre, { views: [{ state: 'frozen', ySplit: 1 }] });
    hoja.columns = h.columnas.map((c) => ({ header: c.header, key: c.key, width: c.width }));
    hoja.getRow(1).font = { bold: true };
    for (const f of h.filas) hoja.addRow(f);
    for (const c of h.columnas) if (c.texto) hoja.getColumn(c.key).numFmt = '@';
  }
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = archivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return archivo;
}
