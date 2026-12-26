import { RoleGate } from '@/components/layout/AppShell';

export default function VendorLayout({ children }: { children: React.ReactNode }) {
  return <RoleGate roles={['VENDOR']}>{children}</RoleGate>;
}
