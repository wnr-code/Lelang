-- Laporan yang lebih transparan: jejak audit bisa dibaca panitia, dan jejak
-- penghapusan menyebut nama + kebutuhan + jumlah (bukan sekadar "dihapus").
--
-- Tidak mengubah data yang ada: hanya menambah VIEW baca-saja dan mengganti
-- satu fungsi RPC dengan versi yang menulis catatan audit lebih rinci.

-- 1) View jejak audit: kegiatan & nama pelaku di-resolve lewat JOIN, jadi
--    skema status_logs dan RPC lama tidak perlu diubah. Kolomnya sama persis
--    dengan SELECT di src/lib/audit.ts (jalur SQLite).
create or replace view public.audit_trail as
select l.id,
       l.entity_type,
       l.entity_id,
       l.status,
       l.note,
       l.actor,
       l.created_at,
       coalesce(s.event_id, fi.event_id, p.event_id) as event_id,
       coalesce(s.nickname, f.person_name, p.nickname, '') as subject,
       coalesce(si.name, fi.name, p.name, '') as item_name
from public.status_logs l
left join public.submissions s on l.entity_type = 'submission' and s.id = l.entity_id
left join public.items si on si.id = s.item_id
left join public.fulfillments f on l.entity_type = 'fulfillment' and f.id = l.entity_id
left join public.items fi on fi.id = f.item_id
left join public.item_proposals p on l.entity_type = 'proposal' and p.id = l.entity_id;

-- Baca-saja, hanya untuk server (service_role). security_invoker agar hak baca
-- mengikuti pemanggil, bukan pemilik view.
alter view public.audit_trail set (security_invoker = true);
revoke all on public.audit_trail from public, anon, authenticated;
grant select on public.audit_trail to service_role;

-- 2) Hapus massal pengajuan ditolak: catatan audit kini menyebut siapa & apa.
create or replace function public.panitia_purge_rejected(p_event_ids bigint[])
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s record;
  v_ful_id bigint;
  v_received boolean;
  v_deleted integer := 0;
  v_skipped integer := 0;
  v_jumlah text;
  v_note text;
begin
  if p_event_ids is null or coalesce(array_length(p_event_ids, 1), 0) = 0 then
    return jsonb_build_object('ok', true, 'deleted', 0, 'skipped', 0);
  end if;

  for s in
    select sub.id, sub.nickname, sub.qty, sub.qty_label, i.name as item_name, i.unit as item_unit
    from public.submissions sub
    join public.items i on i.id = sub.item_id
    where sub.status = 'rejected' and sub.event_id = any(p_event_ids)
    order by sub.id
    for update of sub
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

    -- Jumlah: angka ringkas + satuan bila ada, kalau tidak label apa adanya.
    -- rtrim menyamakan bentuk dengan fmtQty() di aplikasi: 10 → "10", 1.5 → "1.5".
    if s.qty is not null then
      v_jumlah := rtrim(rtrim(round(s.qty::numeric, 1)::text, '0'), '.')
        || case when coalesce(s.item_unit, '') <> '' then ' ' || s.item_unit else '' end;
    else
      v_jumlah := coalesce(trim(s.qty_label), '');
    end if;
    v_note := left(
      'Dihapus permanen (ditolak): "' || s.nickname || '" pada "' || s.item_name || '"'
      || case when v_jumlah <> '' then ' — ' || v_jumlah else '' end || '.',
      300);

    insert into public.status_logs (entity_type, entity_id, status, note, actor)
    values ('submission', s.id, 'rejected', v_note, 'panitia');

    v_deleted := v_deleted + 1;
  end loop;

  return jsonb_build_object('ok', true, 'deleted', v_deleted, 'skipped', v_skipped);
end $$;

revoke all on function public.panitia_purge_rejected(bigint[]) from public, anon, authenticated;
grant execute on function public.panitia_purge_rejected(bigint[]) to service_role;
