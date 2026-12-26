import { ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';

export default function NotFound() {
  return (
    <main id="main" className="min-h-screen flex items-center justify-center px-md">
      <div className="max-w-md text-center flex flex-col items-center gap-md">
        <Icon name="explore_off" className="text-[56px] text-orange" />
        <p className="font-mono text-mono-md text-cream-muted">404</p>
        <h1 className="font-headline text-headline-lg text-cream">Page not found</h1>
        <p className="font-body text-body-lg text-cream-muted">The page you&apos;re looking for doesn&apos;t exist or may have moved.</p>
        <div className="flex flex-wrap justify-center gap-sm mt-sm">
          <ButtonLink href="/">Go to homepage</ButtonLink>
          <ButtonLink href="/vendors" variant="outline">
            Browse vendors
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
