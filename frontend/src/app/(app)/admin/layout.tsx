import { RoleGate } from '@/components/layout/AppShell';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <RoleGate roles={['ADMIN']}>{children}</RoleGate>;
}
