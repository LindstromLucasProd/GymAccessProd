/** Se muestra si falta `.env.local` con los datos de Supabase (en vez de una pantalla rota). */
export default function SetupNeeded() {
  return (
    <main style={{ maxWidth: 560, margin: '0 auto', padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800 }}>Falta configurar Supabase</h1>
      <p style={{ margin: 0, color: 'var(--tx2)', fontWeight: 600, lineHeight: 1.5 }}>
        Creá el archivo <b>.env.local</b> en la carpeta del proyecto (copiando <b>.env.example</b>) con la URL y la clave pública (anon) de tu proyecto de
        Supabase, y reiniciá <b>npm run dev</b>.
      </p>
    </main>
  );
}
