import { RoleGate } from '@/components/layout/AppShell';

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return <RoleGate roles={['CUSTOMER']}>{children}</RoleGate>;
}
