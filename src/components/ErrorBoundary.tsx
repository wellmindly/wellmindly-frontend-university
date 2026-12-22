import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Heading level for the message: 1 when it replaces a whole page, 2 inside the dashboard. */
  level?: 1 | 2;
  /** When this changes (another tab), a shown error is cleared and the content is tried again. */
  resetKey?: string;
}

/**
 * Catches a rendering error so one broken view does not blank the portal. Inside the dashboard
 * it replaces only the tab content (the sidebar and tabs stay), and switching tabs clears it
 * (resetKey).
 */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  componentDidCatch(error: unknown) {
    // The error name only: messages and stacks can quote page data.
    console.warn('Page error:', (error as { name?: string })?.name ?? 'error');
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const Heading = this.props.level === 2 ? 'h2' : 'h1';
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <div role="alert" className="space-y-3 rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <Heading className="text-lg font-black text-slate-900">This page did not load properly</Heading>
          <p className="text-sm font-medium text-slate-600">Nothing has been lost. Reloading the page usually fixes this.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-11 cursor-pointer rounded-xl bg-teal-700 px-5 text-sm font-bold text-white hover:bg-teal-800"
          >
            Reload page
          </button>
        </div>
      </div>
    );
  }
}
