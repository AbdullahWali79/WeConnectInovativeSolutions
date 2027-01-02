begin;

-- Students now become inactive after 1 month without portal activity (was 7 days).
-- This is the only place the period is defined; change it here in future.
-- Accounts that are already inactive are left as they are. The existing cron
-- job calls deactivate_inactive_students() and needs no rescheduling.
create or replace function public.student_inactivity_period()
returns interval language sql immutable set search_path = public
as $$ select interval '1 month' $$;
revoke all on function public.student_inactivity_period() from public, anon, authenticated;

create or replace function public.deactivate_inactive_students()
returns integer language plpgsql security definer set search_path = public
as $$
declare
  student record;
  changed integer := 0;
begin
  -- Lock profiles first, just like activity recording and admin activation.
  -- Recheck the clock after acquiring the lock to avoid racing a recent visit.
  for student in
    select p.id from public.profiles p
    join public.student_inactivity_clock c on c.student_id = p.id
    where p.role = 'student' and p.status = 'approved'
      and c.last_active_at <= now() - public.student_inactivity_period()
    order by p.id for update of p
  loop
    if exists (select 1 from public.student_inactivity_clock
      where student_id = student.id and last_active_at <= now() - public.student_inactivity_period()) then
      update public.profiles set status = 'rejected', admin_status = 'inactive'
      where id = student.id and role = 'student' and status = 'approved';
      if found then changed := changed + 1; end if;
    end if;
  end loop;
  return changed;
end;
$$;
revoke all on function public.deactivate_inactive_students() from public, anon, authenticated;
grant execute on function public.deactivate_inactive_students() to service_role;

create or replace function public.record_student_activity(
  p_event_type text,
  p_path text,
  p_label text default null,
  p_active_seconds integer default 0
) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_student_id uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Karachi')::date;
  v_seconds integer := greatest(0, least(coalesce(p_active_seconds, 0), 60));
  v_page_views integer := case when p_event_type = 'page_view' then 1 else 0 end;
  v_submits integer := case when p_event_type = 'submit' then 1 else 0 end;
begin
  if p_event_type is null or p_event_type not in ('page_view', 'submit', 'heartbeat') then
    raise exception 'Unsupported activity type';
  end if;

  perform 1 from public.profiles
  where id = v_student_id and role = 'student' and status = 'approved'
  for update;
  if not found then
    raise exception 'Only approved students can record activity';
  end if;

  -- A late visit must not reactivate the account between scheduled checks.
  if exists (select 1 from public.student_inactivity_clock
    where student_id = v_student_id and last_active_at <= now() - public.student_inactivity_period()) then
    update public.profiles set status = 'rejected', admin_status = 'inactive'
    where id = v_student_id;
    -- Return normally so the deactivation commits instead of rolling back.
    return;
  end if;

  insert into public.student_inactivity_clock values (v_student_id, now())
  on conflict (student_id) do update set last_active_at = now();

  insert into public.student_activity_daily (
    student_id, activity_date, first_seen_at, last_seen_at, active_seconds, page_views, submit_actions
  ) values (
    v_student_id, v_today, now(), now(), v_seconds, v_page_views, v_submits
  )
  on conflict (student_id, activity_date) do update set
    last_seen_at = now(),
    active_seconds = student_activity_daily.active_seconds + excluded.active_seconds,
    page_views = student_activity_daily.page_views + excluded.page_views,
    submit_actions = student_activity_daily.submit_actions + excluded.submit_actions;

  if p_event_type in ('page_view', 'submit') then
    insert into public.student_activity_events(student_id, event_type, path, label)
    values (v_student_id, p_event_type, left(coalesce(p_path, '/student'), 500), left(nullif(trim(p_label), ''), 500));
  end if;
end;
$$;
revoke all on function public.record_student_activity(text, text, text, integer) from public;
grant execute on function public.record_student_activity(text, text, text, integer) to authenticated;

commit;
