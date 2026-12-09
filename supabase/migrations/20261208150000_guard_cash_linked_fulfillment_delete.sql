-- Catatan penyerahan tertaut adalah bukti hubungan antara penggunaan uang dan barang.
-- Lepas tautan harus memakai aksi beralasan; DELETE/cascade tidak boleh melepasnya diam-diam.
create or replace function public.fulfillments_guard_linked_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.cash_allocation_id is not null then
    raise exception 'Penerimaan barang tertaut ke Infaq Dana; lepas tautan dengan alasan sebelum menghapus catatan atau kebutuhan.';
  end if;
  return old;
end $$;

drop trigger if exists trg_fulfillments_linked_no_delete on public.fulfillments;
create trigger trg_fulfillments_linked_no_delete
  before delete on public.fulfillments
  for each row execute function public.fulfillments_guard_linked_delete();

-- Penghapusan melalui RPC juga harus memberi pesan ramah sebelum mencoba DELETE.
create or replace function public.panitia_delete_fulfillment(p_id bigint)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  f public.fulfillments%rowtype;
begin
  select * into f from public.fulfillments where id = p_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Catatan pemenuhan tidak ditemukan.');
  end if;
  if f.cash_allocation_id is not null then
    return jsonb_build_object('ok', false,
      'error', 'Catatan penyerahan tertaut ke Infaq Dana. Lepas tautan dengan alasan sebelum menghapus catatan.');
  end if;
  if f.submission_id is not null then
    perform 1 from public.submissions where id = f.submission_id for update;
    delete from public.fulfillments where id = p_id;
    update public.submissions set status = 'pending', decided_at = null, decision_note = '' where id = f.submission_id;
    insert into public.status_logs (entity_type, entity_id, status, note, actor)
    values ('submission', f.submission_id, 'pending', 'Catatan pemenuhan dihapus; pengajuan kembali menunggu konfirmasi.', 'panitia');
    return jsonb_build_object('ok', true, 'status', 'pending',
      'message', 'Catatan dihapus; pengajuan kembali menunggu konfirmasi.');
  end if;
  delete from public.fulfillments where id = p_id;
  return jsonb_build_object('ok', true, 'message', 'Data barang dihapus.');
end $$;

-- Unlink + alasan audit atomik di transaksi RPC, mencegah tautan lepas tanpa jejak.
create or replace function public.panitia_unlink_cash_allocation(
  p_fulfillment_id bigint,
  p_reason text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  f public.fulfillments%rowtype;
  v_reason text := left(btrim(coalesce(p_reason, '')), 300);
begin
  if v_reason = '' then
    return jsonb_build_object('ok', false, 'error', 'Alasan pelepasan tautan wajib diisi.');
  end if;
  select * into f from public.fulfillments where id = p_fulfillment_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Catatan penerimaan sudah tidak ada. Muat ulang halaman.');
  end if;
  if f.cash_allocation_id is null then
    return jsonb_build_object('ok', false, 'error', 'Penerimaan ini tidak sedang menautkan alokasi dana.');
  end if;

  update public.fulfillments set cash_allocation_id = null where id = f.id;
  insert into public.status_logs (entity_type, entity_id, status, note, actor)
  values ('fulfillment', f.id, 'tautan-infaq-dilepas',
    left(format('Alokasi #%s dilepas: %s', f.cash_allocation_id, v_reason), 300), 'panitia');
  return jsonb_build_object('ok', true, 'message', 'Tautan alokasi dilepas.',
    'allocation_id', f.cash_allocation_id);
end $$;

revoke all on function public.panitia_delete_fulfillment(bigint) from public, anon, authenticated;
revoke all on function public.panitia_unlink_cash_allocation(bigint, text) from public, anon, authenticated;
grant execute on function public.panitia_delete_fulfillment(bigint) to service_role;
grant execute on function public.panitia_unlink_cash_allocation(bigint, text) to service_role;
