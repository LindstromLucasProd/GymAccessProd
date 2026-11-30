import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = {
  children: ReactNode;
  /** Cuando cambia, el cartel de error se limpia y se vuelve a intentar (por ejemplo, al cambiar de pantalla). */
  resetKey?: string;
  /** Qué mostrar si algo falla. Sin esto, un cartel con el mensaje y un botón para recargar. */
  fallback?: (error: Error, reintentar: () => void) => ReactNode;
};
type State = { error: Error | null };

/**
 * Si una pantalla (o un widget) falla al dibujarse, React la deja en blanco. Esto la reemplaza por un aviso con el
 * motivo, para que no parezca que la app se colgó y se pueda contar qué pasó.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Error al dibujar la pantalla:', error, info.componentStack);
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  reintentar = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (this.props.fallback) return this.props.fallback(error, this.reintentar);
    return (
      <div className="error-pantalla" role="alert">
        <b>Algo salió mal en esta pantalla</b>
        <span>{error.message || 'Error desconocido'}</span>
        <div>
          <button type="button" className="btn btn-y" onClick={() => window.location.reload()}>
            Recargar
          </button>
          <button type="button" className="btn btn-s" onClick={this.reintentar}>
            Reintentar
          </button>
        </div>
      </div>
    );
  }
}
