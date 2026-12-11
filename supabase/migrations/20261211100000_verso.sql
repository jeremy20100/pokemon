-- Verso demandé automatiquement pour les cartes chères
alter table public.settings add column if not exists verso_threshold numeric not null default 10;

alter table public.cards drop constraint if exists cards_status_check;
alter table public.cards add constraint cards_status_check
  check (status in ('uploaded','processing','need_back','review','ready','lot','publishing','online','sold','ended','error'));
