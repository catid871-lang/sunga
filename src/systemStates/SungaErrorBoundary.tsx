import React from 'react';
import { SungaSystemStateScreen } from './SungaSystemStateScreen';
import { getActiveSungaLanguage } from '../i18n/i18nClient';
import { getUiChromeCopy } from '../i18n/locales/uiChrome25';

interface SungaErrorBoundaryState {
  hasError: boolean;
}

export interface SungaErrorBoundaryProps {
  children: React.ReactNode;
}

/**
 * Filet de sécurité global React affichant l'écran SUNGA #14 (« Oups, un imprévu »)
 * lors d'une exception d'exécution non classifiée.
 */
export class SungaErrorBoundary extends React.Component<
  SungaErrorBoundaryProps,
  SungaErrorBoundaryState
> {
  constructor(props: SungaErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): SungaErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(_error: Error, _errorInfo: React.ErrorInfo): void {
    // Aucun détail sensible ni stack trace exposé dans l'interface utilisateur.
  }

  private handleReload = () => {
    this.setState({ hasError: false });
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleResume = () => {
    this.setState({ hasError: false });
  };

  override render() {
    if (this.state.hasError) {
      return (
        <SungaSystemStateScreen
          stateId="unexpected_error"
          payload={{
            nonDismissable: true,
            secondaryLabel: getUiChromeCopy(getActiveSungaLanguage()).tryResume,
            onPrimary: this.handleReload,
            onSecondary: this.handleResume,
          }}
        />
      );
    }

    return this.props.children;
  }
}
