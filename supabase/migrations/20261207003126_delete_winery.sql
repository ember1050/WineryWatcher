-- Owners can delete a winery and everything in it: members, invites,
-- records, and history all go with it (on delete cascade). Feedback keeps its
-- text but loses the link (on delete set null). Deleting frees one of the
-- creator's five wineries.
create function public.delete_winery(p_winery_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_user();
  if private.winery_role_of(p_winery_id) is distinct from 'owner' then
    raise exception 'Only owners can delete the winery.' using errcode = '42501';
  end if;
  delete from public.wineries where id = p_winery_id;
end;
$$;

-- New functions are callable by everyone until revoked.
revoke execute on function public.delete_winery(uuid) from public, anon;
grant execute on function public.delete_winery(uuid) to authenticated;
