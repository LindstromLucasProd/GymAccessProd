import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';
import { ResponsiveContainer, Tooltip } from 'recharts';
import './chart.css';

/**
 * Gráficos con el mismo patrón que `ChartContainer` / `ChartTooltip` / `ChartTooltipContent` de shadcn/ui:
 *
 *   <ChartContainer config={config}>
 *     <BarChart data={data}>
 *       <Bar dataKey="value" fill="var(--color-value)" />
 *       <ChartTooltip content={<ChartTooltipContent />} />
 *     </BarChart>
 *   </ChartContainer>
 *
 * `config` da el nombre y el color de cada serie (se usa como `var(--color-<serie>)` y en el tooltip).
 * Sin Tailwind: los estilos están en chart.css y usan los colores de la app.
 */
export type ChartConfig = Record<string, { label: string; color?: string; unit?: string }>;

const Cfg = createContext<ChartConfig>({});

export function ChartContainer({ config, height = 200, className = '', children }: { config: ChartConfig; height?: number; className?: string; children: ReactNode }) {
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(config)) if (v.color) vars[`--color-${k}`] = v.color;
  return (
    <Cfg.Provider value={config}>
      <div className={`chart ${className}`.trim()} style={{ height, ...vars } as CSSProperties}>
        <ResponsiveContainer width="100%" height="100%">
          {children as React.ReactElement}
        </ResponsiveContainer>
      </div>
    </Cfg.Provider>
  );
}

export const ChartTooltip = Tooltip;

type Item = { dataKey?: string | number; name?: string | number; value?: number | string; color?: string; payload?: Record<string, unknown> };

/** Contenido del tooltip: título (la etiqueta del punto) y una fila por serie con su color. */
export function ChartTooltipContent({
  active,
  payload,
  label,
  labelFormatter,
  valueFormatter,
}: {
  active?: boolean;
  payload?: Item[];
  label?: string | number;
  /** Convierte la etiqueta del eje (y los datos del punto) en el título del tooltip. */
  labelFormatter?: (label: string | number | undefined, payload: Item[]) => ReactNode;
  valueFormatter?: (value: number, key: string) => string;
}) {
  const config = useContext(Cfg);
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip" role="status">
      <div className="chart-tip-title">{labelFormatter ? labelFormatter(label, payload) : label}</div>
      {payload.map((it) => {
        const key = String(it.dataKey ?? it.name ?? '');
        const c = config[key];
        const v = Number(it.value ?? 0);
        return (
          <div key={key} className="chart-tip-row">
            <i style={{ background: c?.color ?? it.color }} />
            <span>{c?.label ?? key}</span>
            <b className="num">{valueFormatter ? valueFormatter(v, key) : String(v).replace('.', ',')}</b>
          </div>
        );
      })}
    </div>
  );
}
