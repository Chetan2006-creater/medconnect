-- =========================================================
-- CREATE USER PROFILE AFTER SUPABASE AUTH REGISTRATION
-- =========================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin

    insert into public.users (
        auth_id,
        full_name,
        email,
        phone,
        role
    )
    values (
        new.id,
        coalesce(new.raw_user_meta_data->>'full_name', 'User'),
        new.email,
        coalesce(new.raw_user_meta_data->>'phone', ''),
        'patient'
    );

    return new;

end;
$$;


-- Remove trigger if it already exists
drop trigger if exists on_auth_user_created
on auth.users;


-- Create trigger
create trigger on_auth_user_created

after insert on auth.users

for each row

execute procedure public.handle_new_user();