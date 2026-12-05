-- Hapus massal pengajuan DITOLAK dari panel Kelola Pengajuan.
--
-- Pengaman yang sama dengan jalur SQLite:
--   * hanya status 'rejected' yang disentuh;
--   * catatan pemenuhan yang menempel ikut dihapus, KECUALI bila sudah diterima
--     fisik — yang seperti itu dilewati (barangnya nyata ada);
--   * jejak audit ditulis untuk tiap pengajuan yang dihapus;
--   * satu transaksi (fungsi), baris dikunci FOR UPDATE.
-- Hanya service-role (server) yang boleh memanggil.

create or replace function public.panitia_purge_rejected(p_event_ids bigint[])
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s record;
  v_ful_id bigint;
  v_received boolean;
  v_deleted integer := 0;
  v_skipped integer := 0;
begin
  if p_event_ids is null or coalesce(array_length(p_event_ids, 1), 0) = 0 then
    return jsonb_build_object('ok', true, 'deleted', 0, 'skipped', 0);
  end if;

  for s in
    select id from public.submissions
    where status = 'rejected' and event_id = any(p_event_ids)
    order by id
    for update
  loop
    v_ful_id := null;
    v_received := null;
    select id, received into v_ful_id, v_received
      from public.fulfillments where submission_id = s.id for update;

    if v_ful_id is not null and v_received then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    delete from public.submissions where id = s.id and status = 'rejected';
    if not found then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    if v_ful_id is not null then
      delete from public.fulfillments where id = v_ful_id;
    end if;

    insert into public.status_logs (entity_type, entity_id, status, note, actor)
    values ('submission', s.id, 'rejected', 'Dihapus permanen dari daftar ditolak oleh panitia.', 'panitia');

    v_deleted := v_deleted + 1;
  end loop;

  return jsonb_build_object('ok', true, 'deleted', v_deleted, 'skipped', v_skipped);
end $$;

revoke all on function public.panitia_purge_rejected(bigint[]) from public, anon, authenticated;
grant execute on function public.panitia_purge_rejected(bigint[]) to service_role;
