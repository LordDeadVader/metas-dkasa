-- Copie para seed.local.sql (ignorado pelo git), troque os e-mails e rode no SQL Editor do Supabase.
-- Só estes 2 e-mails conseguem criar conta no app. O display_name vira o nome no filtro de visão.
insert into public.allowed_emails (email, display_name) values
  ('voce@exemplo.com', 'Você'),
  ('parceira@exemplo.com', 'Parceira')
on conflict (email) do update set display_name = excluded.display_name;
