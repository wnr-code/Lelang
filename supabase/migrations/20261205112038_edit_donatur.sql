-- Fitur edit data donatur: panitia dapat menyunting catatan donatur & pengajuan
-- atas nama donatur, dengan sinkronisasi dua tabel yang atomik.
--
-- Invarian yang dijaga:
--  1. Nama & kontak selalu selaras antara submissions dan fulfillments.
--  2. Jumlah hanya diselaraskan SEBELUM diterima fisik. Sesudah diterima,
--     fulfillments.qty adalah jumlah terverifikasi panitia dan tidak boleh
--     ditimpa oleh perubahan janji awal (prinsip "janji != diterima").
--  3. Pindah kebutuhan hanya boleh dalam satu kegiatan, dan melepas status PJ
--     agar item tujuan tidak punya dua penanggung jawab.
--  4. Setiap suntingan tercatat di status_logs dengan rincian perubahannya.

-- 1) Jejak audit untuk catatan donatur manual (tanpa pengajuan).
alter table public.status_logs drop constraint if exists status_logs_entity_type_check;
alter table public.status_logs add constraint status_logs_entity_type_check
  check (entity_type in ('submission','proposal','fulfillment'));

-- 2) RPC atomik: sunting catatan donatur di panel Barang & Patungan.
create or replace function public.panitia_update_fulfillment(
  p_id bigint,
  p_person_name text,
  p_qty double precision,
  p_qty_label text,
  p_note text,
  p_item_id bigint,
  p_contact text default null,
  p_audit text default '',
  p_unit text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  f public.fulfillments%rowtype;
  s public.submissions%rowtype;
  v_event_asal bigint;
  v_event_tujuan bigint;
  v_moved boolean;
  v_sync_qty boolean;
begin
  select * into f from public.fulfillments where id = p_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Catatan donatur sudah tidak ada. Muat ulang halaman.');
  end if;
  if coalesce(btrim(p_person_name), '') = '' then
    return jsonb_build_object('ok', false, 'error', 'Nama donatur wajib diisi.');
  end if;

  v_moved := p_item_id is distinct from f.item_id;
  if v_moved then
    select event_id into v_event_asal from public.items where id = f.item_id;
    select event_id into v_event_tujuan from public.items where id = p_item_id;
    if v_event_tujuan is null then
      return jsonb_build_object('ok', false, 'error', 'Kebutuhan tujuan tidak ditemukan.');
    end if;
    if v_event_asal is distinct from v_event_tujuan then
      return jsonb_build_object('ok', false, 'error', 'Donatur hanya bisa dipindah ke kebutuhan lain pada kegiatan yang sama.');
    end if;
  end if;

  update public.fulfillments
  set person_name = btrim(p_person_name),
      qty = p_qty,
      qty_label = coalesce(p_qty_label, ''),
      note = coalesce(p_note, ''),
      item_id = p_item_id,
      is_pic = case when v_moved then false else f.is_pic end
  where id = p_id;

  if f.submission_id is not null then
    select * into s from public.submissions where id = f.submission_id for update;
    if found then
      v_sync_qty := not f.received;
      update public.submissions
      set nickname = btrim(p_person_name),
          contact = coalesce(p_contact, s.contact),
          item_id = p_item_id,
          qty = case when v_sync_qty then p_qty else s.qty end,
          qty_label = case when v_sync_qty then coalesce(p_qty_label, '') else s.qty_label end,
          unit = case when v_moved and p_unit is not null then p_unit else s.unit end
      where id = f.submission_id;
      insert into public.status_logs (entity_type, entity_id, status, note, actor)
      values ('submission', f.submission_id, s.status, left(coalesce(p_audit, ''), 300), 'panitia');
    else
      insert into public.status_logs (entity_type, entity_id, status, note, actor)
      values ('fulfillment', p_id, 'disunting', left(coalesce(p_audit, ''), 300), 'panitia');
    end if;
  else
    insert into public.status_logs (entity_type, entity_id, status, note, actor)
    values ('fulfillment', p_id, 'disunting', left(coalesce(p_audit, ''), 300), 'panitia');
  end if;

  return jsonb_build_object('ok', true, 'message', 'Data donatur diperbarui.');
end $$;

-- 3) RPC atomik: sunting pengajuan anggota atas nama donatur.
create or replace function public.panitia_update_submission(
  p_id bigint,
  p_nickname text,
  p_qty double precision,
  p_qty_label text,
  p_unit text,
  p_availability text,
  p_message text,
  p_contact text,
  p_audit text default ''
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s public.submissions%rowtype;
  f public.fulfillments%rowtype;
begin
  select * into s from public.submissions where id = p_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Pengajuan sudah tidak ada. Muat ulang halaman.');
  end if;
  if coalesce(btrim(p_nickname), '') = '' then
    return jsonb_build_object('ok', false, 'error', 'Nama panggilan wajib diisi.');
  end if;

  update public.submissions
  set nickname = btrim(p_nickname),
      qty = p_qty,
      qty_label = coalesce(p_qty_label, ''),
      unit = coalesce(p_unit, ''),
      availability = coalesce(p_availability, ''),
      message = coalesce(p_message, ''),
      contact = coalesce(p_contact, s.contact)
  where id = p_id;

  select * into f from public.fulfillments where submission_id = p_id for update;
  if found then
    if f.received then
      update public.fulfillments set person_name = btrim(p_nickname) where id = f.id;
    else
      update public.fulfillments
      set person_name = btrim(p_nickname), qty = p_qty, qty_label = coalesce(p_qty_label, '')
      where id = f.id;
    end if;
  end if;

  insert into public.status_logs (entity_type, entity_id, status, note, actor)
  values ('submission', p_id, s.status, left(coalesce(p_audit, ''), 300), 'panitia');

  return jsonb_build_object('ok', true, 'message', 'Pengajuan diperbarui.');
end $$;

-- 4) Hanya service-role (server) yang boleh memanggil RPC ini.
revoke all on function public.panitia_update_fulfillment(bigint, text, double precision, text, text, bigint, text, text, text) from public, anon, authenticated;
revoke all on function public.panitia_update_submission(bigint, text, double precision, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.panitia_update_fulfillment(bigint, text, double precision, text, text, bigint, text, text, text) to service_role;
grant execute on function public.panitia_update_submission(bigint, text, double precision, text, text, text, text, text, text) to service_role;
