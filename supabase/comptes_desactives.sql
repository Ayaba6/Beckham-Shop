-- Un compte supprimé par l'administrateur (profiles.disabled) ne peut plus rien enregistrer,
-- même si sa session est encore ouverte sur un téléphone.
-- À exécuter une fois dans Supabase (SQL Editor), après suppression_utilisateurs.sql. Ré-exécutable.

create or replace function public.is_active()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not disabled);
$$;
grant execute on function public.is_active() to authenticated;

-- Accessoires : un non-administrateur actif les enregistre sans prix
drop policy if exists "Création" on public.products;
create policy "Création" on public.products for insert to authenticated
  with check (
    public.is_admin()
    or (public.is_active()
        and coalesce(purchase_price, 0) = 0 and coalesce(selling_price, 0) = 0 and coalesce(wholesale_price, 0) = 0)
  );

-- Types d'accessoires (« Autre… »)
drop policy if exists "Création" on public.categories;
create policy "Création" on public.categories for insert to authenticated with check (public.is_active());

-- Clients
drop policy if exists "Création" on public.customers;
create policy "Création" on public.customers for insert to authenticated with check (public.is_active());
drop policy if exists "Modification" on public.customers;
create policy "Modification" on public.customers for update to authenticated
  using (public.is_active()) with check (public.is_active());

-- SAV
drop policy if exists "Création" on public.repairs;
create policy "Création" on public.repairs for insert to authenticated with check (public.is_active());
drop policy if exists "Modification" on public.repairs;
create policy "Modification" on public.repairs for update to authenticated
  using (public.is_active()) with check (public.is_active());

-- Photos SAV
drop policy if exists "Photos SAV ajout" on storage.objects;
create policy "Photos SAV ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'repair-photos' and public.is_active());
