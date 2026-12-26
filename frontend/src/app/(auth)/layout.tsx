import { Logo } from '@/components/layout/Logo';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-brown-muted">
        <div className="max-w-7xl mx-auto px-md md:px-lg h-20 flex items-center">
          <Logo />
        </div>
      </header>
      <main id="main" className="flex-1 flex items-start md:items-center justify-center px-md py-xl md:py-2xl">
        <div className="w-full max-w-lg">{children}</div>
      </main>
    </div>
  );
}
