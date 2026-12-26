import { RoleGate } from '@/components/layout/AppShell';

export default function CoordinatorLayout({ children }: { children: React.ReactNode }) {
  return <RoleGate roles={['COORDINATOR']}>{children}</RoleGate>;
}
