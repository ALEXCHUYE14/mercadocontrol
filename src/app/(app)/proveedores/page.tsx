import type { Metadata } from 'next';
import { SuppliersScreen } from '@/components/suppliers/SuppliersScreen';

export const metadata: Metadata = { title: 'Proveedores' };

export default function ProveedoresPage() {
  return <SuppliersScreen />;
}
