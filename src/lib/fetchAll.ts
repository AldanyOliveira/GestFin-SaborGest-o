// O Supabase devolve no máximo 1000 linhas por consulta. Esta função busca em páginas até acabar,
// para que Dashboard, DRE e orçamentos nunca somem só uma parte dos lançamentos.
export async function fetchAll<T = any>(build: () => any, page = 1000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += page) {
    const { data, error } = await build().range(from, from + page - 1);
    if (error) throw error;
    out.push(...((data as T[]) || []));
    if (!data || data.length < page) break;
  }
  return out;
}
