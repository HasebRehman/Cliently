import React from 'react';
import { ErrorState } from './ErrorState.js';

export class PageErrorBoundary extends React.Component<{
  children: React.ReactNode;
  title?: string;
  message?: string;
}, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(error: Error) {
    console.error('Page rendering failed:', error);
  }

  render() {
    if (this.state.failed) return <ErrorState
      title={this.props.title || 'Unable to display this page'}
      message={this.props.message || 'Please reload the page to try again.'}
      onRetry={() => window.location.reload()} />;
    return this.props.children;
  }
}
