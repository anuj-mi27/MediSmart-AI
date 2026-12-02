import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ErrorPage } from '../../pages/ErrorPage';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('MediSmart AI UI boundary caught an error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50">
          <ErrorPage
            onRetry={() => {
              this.setState({ hasError: false });
              window.location.href = '/';
            }}
          />
        </div>
      );
    }

    return this.props.children;
  }
}
