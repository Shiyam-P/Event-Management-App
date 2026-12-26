import Link from 'next/link';

export function Footer() {
  return (
    <footer className="bg-brown-deep border-t border-brown-muted no-print">
      <div className="max-w-7xl mx-auto px-md md:px-lg py-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-lg">
        <div className="flex items-center gap-sm">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded bg-burgundy text-cream font-display text-label-lg">E</span>
          <span className="font-title text-title-md text-cream">EventHub</span>
        </div>
        <div className="flex flex-wrap items-center gap-lg">
          <Link href="/vendors" className="font-body text-body-md text-cream-muted hover:text-cream">
            Find Vendors
          </Link>
          <Link href="/#how-it-works" className="font-body text-body-md text-cream-muted hover:text-cream">
            How It Works
          </Link>
          <Link href="/register?role=VENDOR" className="font-body text-body-md text-cream-muted hover:text-cream">
            Register as Vendor
          </Link>
          <Link href="/login" className="font-body text-body-md text-cream-muted hover:text-cream">
            Sign In
          </Link>
        </div>
      </div>
    </footer>
  );
}
