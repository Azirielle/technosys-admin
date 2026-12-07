-- Optional per-tool low-stock warning threshold ("Warn me below"). Empty (NULL) = no warning.
alter table public.tools
  add column if not exists min_stock integer check (min_stock is null or min_stock >= 0);
