-- Auteur d'un accessoire : le compte qui l'a enregistré, affiché à l'administrateur.
-- Rempli automatiquement à la création (auth.uid()). Les articles déjà existants restent sans auteur.
-- À exécuter une fois dans Supabase (SQL Editor), AVANT de mettre l'application à jour.

alter table public.products add column if not exists created_by uuid references auth.users(id) default auth.uid();

grant select (created_by) on public.products to authenticated;
