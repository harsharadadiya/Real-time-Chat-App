// Catches unexpected crashes and shows a helpful screen instead of a blank page.
import { Component } from 'react';
import { Button } from '@/components/ui/button';

export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('UI crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const isNewVersion = /dynamically imported module|Loading chunk/i.test(this.state.error.message);
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center">
        <h1 className="text-2xl font-bold">{isNewVersion ? 'A new version of Relay is ready' : 'Relay stopped working'}</h1>
        <p className="max-w-md text-muted-foreground">{isNewVersion ? 'Reload to get it.' : 'Reload the page to continue. Your messages are saved.'}</p>
        <Button onClick={() => window.location.reload()}>Reload page</Button>
      </div>
    );
  }
}
