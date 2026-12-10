import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifyAdminSession } from '../../lib/admin-auth';

export const runtime = 'nodejs';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();

  const token = cookieStore.get('elegift_admin_session')?.value;

  const admin = verifyAdminSession(token);

  if (!admin) {
    redirect('/?adminLogin=required');
  }

  return <>{children}</>;
}