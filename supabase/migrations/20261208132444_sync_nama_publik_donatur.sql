-- Sinkron nama publik saat panitia membetulkan nama donatur.
-- Pada formulir barang/tenaga, pilihan "tampilkan nama" memakai nama panggilan
-- donatur; "Hamba Allah" dan show_public=false adalah pilihan privasi eksplisit.
-- Tidak ada kolom alias terpisah untuk barang/tenaga.

-- Pulihkan baris lama yang nama internalnya sudah berubah tetapi nama publiknya
-- tertinggal. Pilihan anonim dan tersembunyi tidak disentuh.
update public.submissions
set public_name = nickname
where show_public = true
  and btrim(public_name) <> 'Hamba Allah'
  and public_name is distinct from nickname;

-- Baris terhubung mengikuti pengajuan sebagai sumber izin publik; manual
-- mengikuti nama fulfillment. Hindari menimpa pilihan anonim/tersembunyi.
update public.fulfillments f
set public_name = s.public_name,
    show_public = s.show_public
from public.submissions s
where f.submission_id = s.id
  and (f.public_name is distinct from s.public_name or f.show_public is distinct from s.show_public);

update public.fulfillments
set public_name = person_name
where submission_id is null
  and show_public = true
  and btrim(public_name) <> 'Hamba Allah'
  and public_name is distinct from person_name;

-- Edit catatan penyerahan + pengajuan secara atomik.
-- Pertahankan kuantitas janji vs kuantitas yang sudah diverifikasi secara terpisah.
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
  v_has_submission boolean := false;
  v_public_name text;
  v_show_public boolean;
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

  if f.submission_id is not null then
    select * into s from public.submissions where id = f.submission_id for update;
    v_has_submission := found;
  end if;

  -- Nama publik mengikuti koreksi nama bila pilihannya bernama. Pilihan anonim
  -- (Hamba Allah) dan tanpa nama tetap; tidak pernah membuka nama privat.
  if v_has_submission then
    v_show_public := s.show_public;
    v_public_name := case
      when s.show_public and btrim(s.public_name) <> 'Hamba Allah' then btrim(p_person_name)
      else s.public_name
    end;
  else
    v_show_public := f.show_public;
    v_public_name := case
      when f.show_public and btrim(f.public_name) <> 'Hamba Allah' then btrim(p_person_name)
      else f.public_name
    end;
  end if;

  update public.fulfillments
  set person_name = btrim(p_person_name),
      public_name = coalesce(v_public_name, ''),
      show_public = coalesce(v_show_public, true),
      qty = p_qty,
      qty_label = coalesce(p_qty_label, ''),
      note = coalesce(p_note, ''),
      item_id = p_item_id,
      is_pic = case when v_moved then false else f.is_pic end
  where id = p_id;

  if f.submission_id is not null then
    if v_has_submission then
      v_sync_qty := not f.received;
      update public.submissions
      set nickname = btrim(p_person_name),
          public_name = coalesce(v_public_name, ''),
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

-- Edit pengajuan anggota atas nama donatur. Nama publik dan catatan penyerahan
-- ikut diselaraskan, tetapi jumlah terverifikasi tidak ditimpa setelah diterima.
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
  v_public_name text;
begin
  select * into s from public.submissions where id = p_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Pengajuan sudah tidak ada. Muat ulang halaman.');
  end if;
  if coalesce(btrim(p_nickname), '') = '' then
    return jsonb_build_object('ok', false, 'error', 'Nama panggilan wajib diisi.');
  end if;

  v_public_name := case
    when s.show_public and btrim(s.public_name) <> 'Hamba Allah' then btrim(p_nickname)
    else s.public_name
  end;

  update public.submissions
  set nickname = btrim(p_nickname),
      public_name = coalesce(v_public_name, ''),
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
      update public.fulfillments
      set person_name = btrim(p_nickname), public_name = coalesce(v_public_name, ''), show_public = s.show_public
      where id = f.id;
    else
      update public.fulfillments
      set person_name = btrim(p_nickname), public_name = coalesce(v_public_name, ''), show_public = s.show_public,
          qty = p_qty, qty_label = coalesce(p_qty_label, '')
      where id = f.id;
    end if;
  end if;

  insert into public.status_logs (entity_type, entity_id, status, note, actor)
  values ('submission', p_id, s.status, left(coalesce(p_audit, ''), 300), 'panitia');

  return jsonb_build_object('ok', true, 'message', 'Pengajuan diperbarui.');
end $$;

-- Pertahankan hak akses yang sama: hanya service-role di server yang memanggil RPC.
revoke all on function public.panitia_update_fulfillment(bigint, text, double precision, text, text, bigint, text, text, text) from public, anon, authenticated;
revoke all on function public.panitia_update_submission(bigint, text, double precision, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.panitia_update_fulfillment(bigint, text, double precision, text, text, bigint, text, text, text) to service_role;
grant execute on function public.panitia_update_submission(bigint, text, double precision, text, text, text, text, text, text) to service_role;
