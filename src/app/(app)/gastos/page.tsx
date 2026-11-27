import type { Metadata } from 'next';
import { ExpensesScreen } from '@/components/expenses/ExpensesScreen';

export const metadata: Metadata = { title: 'Gastos' };

export default function GastosPage() {
  return <ExpensesScreen />;
}
