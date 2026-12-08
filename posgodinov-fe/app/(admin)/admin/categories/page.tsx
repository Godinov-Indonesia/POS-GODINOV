import { redirect } from 'next/navigation'

/** Redirect permanen dari /admin/categories ke tab Kategori di /admin/products. */
export default function CategoriesPage() {
  redirect('/admin/products?tab=categories')
}
