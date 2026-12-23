import { Component, type ReactNode } from 'react';
import { CrashScreen } from './CrashScreen.tsx';

export class ErrorBoundary extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  render() {
    return this.state.crashed ? <CrashScreen /> : this.props.children;
  }
}
