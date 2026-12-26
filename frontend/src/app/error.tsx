'use client';

import { useEffect } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="min-h-screen flex items-center justify-center px-md">
      <div className="max-w-md text-center flex flex-col items-center gap-md" role="alert">
        <Icon name="error" className="text-[56px] text-orange" />
        <h1 className="font-headline text-headline-lg text-cream">Something went wrong</h1>
        <p className="font-body text-body-lg text-cream-muted">An unexpected error occurred. Try again, or head back to the homepage.</p>
        {error.digest && <p className="font-mono text-label-sm text-cream-muted">Reference: {error.digest}</p>}
        <div className="flex flex-wrap justify-center gap-sm mt-sm">
          <Button onClick={reset} icon="refresh">
            Try again
          </Button>
          <ButtonLink href="/" variant="outline">
            Go to homepage
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
