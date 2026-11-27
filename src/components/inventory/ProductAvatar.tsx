import type { Category, Product } from '@/types';
import { categoryColor, productInitials } from '@/lib/logic/categories';
import { isValidProductPhoto } from '@/lib/media/productPhoto';
import { cn } from '@/lib/utils';

/**
 * Ficha visual del producto: su foto real si la tiene; si no, sus iniciales sobre el
 * color de la categoría. Nunca un dibujo genérico que pueda confundir (una manzana
 * para un plátano).
 */
export function ProductAvatar({
  product,
  category,
  className,
}: {
  product: Pick<Product, 'name' | 'photo_url'>;
  category?: Pick<Category, 'color'> | null;
  className?: string;
}) {
  const base = 'flex shrink-0 items-center justify-center overflow-hidden rounded-xl';

  if (isValidProductPhoto(product.photo_url)) {
    return (
      <img
        src={product.photo_url}
        alt=""
        aria-hidden
        loading="lazy"
        decoding="async"
        className={cn(base, 'bg-secondary object-cover', className ?? 'h-10 w-10')}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={cn(base, 'font-extrabold tracking-tight text-white', className ?? 'h-10 w-10 text-sm')}
      style={{ backgroundColor: categoryColor(category) }}
    >
      {productInitials(product.name)}
    </span>
  );
}
