-- pragya-tests: live database v1.2 (applied 2026-12-10 13:27 IST)
-- Changes vs pragya-test-db-schema.sql v1.1, all already applied to project phrvbgsrphliofmjiiel.
-- 1. get_results no longer returns the answer key while the attempt is in progress.
-- 2. confirm_recording verifies the object is in storage and its size matches before grading.
-- 3. create_recording_upload raises a readable error for an unknown question code.
-- 4. Recording upload works with the publishable key: helper + two storage policies below.
-- 5. get_results.recording is populated once confirm_recording has run.


create or replace function create_recording_upload(p_token uuid, p_question_code text, p_mime text)
returns table (storage_path text, recording_id uuid)
language plpgsql security definer set search_path = public as $$
declare v_attempt uuid; v_q uuid; v_path text; v_rec uuid;
begin
  select id into v_attempt from attempts where access_token = p_token and status = 'in_progress';
  if v_attempt is null then raise exception 'attempt not open' using errcode = 'P0001'; end if;
  select q.id into v_q from questions q join attempts a on a.test_id = q.test_id
   where a.id = v_attempt and q.code = p_question_code;
  if v_q is null then
    raise exception 'no question with code % on this test', p_question_code using errcode = 'P0001';
  end if;
  v_path := v_attempt::text || '/' || p_question_code || '.webm';
  insert into recordings (attempt_id, question_id, storage_path, mime_type)
  values (v_attempt, v_q, v_path, p_mime)
  on conflict (attempt_id, question_id)
  do update set storage_path = excluded.storage_path, mime_type = excluded.mime_type
  returning id into v_rec;
  return query select v_path, v_rec;
end $$;

create or replace function confirm_recording(p_token uuid, p_question_code text,
                                            p_duration_sec numeric, p_bytes int, p_sha256 text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_attempt uuid; v_q uuid; v_answer uuid; v_rec uuid; v_obj_size bigint; v_path text;
begin
  select id into v_attempt from attempts where access_token = p_token and status = 'in_progress';
  if v_attempt is null then raise exception 'attempt not open' using errcode = 'P0001'; end if;
  select q.id into v_q from questions q join attempts a on a.test_id = q.test_id
   where a.id = v_attempt and q.code = p_question_code;
  if v_q is null then raise exception 'no question with code % on this test', p_question_code using errcode = 'P0001'; end if;
  select r.id, r.storage_path into v_rec, v_path from recordings r
   where r.attempt_id = v_attempt and r.question_id = v_q;
  if v_rec is null then raise exception 'no recording registered for %', p_question_code using errcode = 'P0001'; end if;
  select coalesce((o.metadata->>'size')::bigint, -1) into v_obj_size
    from storage.objects o where o.bucket_id = 'recordings' and o.name = v_path;
  if v_obj_size is null then
    raise exception 'recording object % is not in storage yet', v_path using errcode = 'P0001';
  end if;
  if p_bytes is not null and v_obj_size <> p_bytes then
    raise exception 'stored object is % bytes but client reported %', v_obj_size, p_bytes using errcode = 'P0001';
  end if;
  update recordings set duration_sec = p_duration_sec, bytes = v_obj_size, sha256 = p_sha256, uploaded_at = now()
   where id = v_rec;
  select id into v_answer from attempt_answers where attempt_id = v_attempt and question_id = v_q;
  if v_answer is null then raise exception 'no answer row for %', p_question_code using errcode = 'P0001'; end if;
  update attempt_answers set grade_status = 'running', recording_id = v_rec where id = v_answer;
  insert into grading_jobs (attempt_answer_id, kind) values (v_answer, 'transcribe_then_grade')
  on conflict (attempt_answer_id, kind) do nothing;
end $$;

create or replace function public.storage_recording_path(p_name text) returns boolean
language sql security definer volatile set search_path = public as $$
  select exists (select 1 from attempts a
                  where a.status = 'in_progress'
                    and p_name like a.id::text || '/%');
$$;
grant execute on function public.storage_recording_path(text) to anon, authenticated;

drop policy if exists rec_put_anon on storage.objects;
create policy rec_put_anon on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'recordings' and public.storage_recording_path(name));
drop policy if exists rec_get_anon on storage.objects;
create policy rec_get_anon on storage.objects for select to anon, authenticated
  using (bucket_id = 'recordings' and public.storage_recording_path(name));

select o.name from storage.objects o where o.bucket_id='recordings' and exists (
  select 1 from attempts a where a.status='in_progress' and a.started_at >= '2026-12-10 07:50:00+00' and o.name like a.id::text || '/%');

create or replace function get_results(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_attempt attempts; v_out jsonb; v_open boolean;
begin
  select * into v_attempt from attempts where access_token = p_token;
  if v_attempt is null then raise exception 'no such attempt' using errcode = 'P0001'; end if;
  v_open := v_attempt.status = 'in_progress';
  select jsonb_build_object(
    'attempt', jsonb_build_object(
       'id', v_attempt.id, 'status', v_attempt.status,
       'started_at', v_attempt.started_at, 'submitted_at', v_attempt.submitted_at,
       'deadline_at', v_attempt.deadline_at),
    'progress', (select to_jsonb(p) from v_attempt_progress p where p.attempt_id = v_attempt.id),
    'sections', coalesce((
      select jsonb_agg(sec order by sec_pos) from (
        select s.position as sec_pos,
               jsonb_build_object('title', s.title, 'kind', s.answer_kind, 'questions', jsonb_agg(qj order by qpos)) as sec
          from test_sections s
          join (
            select q.section_id, q.position as qpos,
                   jsonb_build_object(
                     'code', q.code, 'kind', q.kind, 'stem', q.stem, 'level', q.level,
                     'explanation', case when v_open then null else q.explanation end,
                     'marks', q.marks, 'max_marks', aa.max_marks,
                     'selected', (select o.label from question_options o where o.id = aa.selected_option_id),
                     'correct_option', case when v_open then null else
                        (select o.label from question_options o where o.question_id = q.id and o.is_correct) end,
                     'options', coalesce((select jsonb_agg(jsonb_build_object(
                                   'label', o.label, 'text', o.text,
                                   'rationale', case when v_open then null else o.rationale end)
                                   order by o.position)
                                 from question_options o where o.question_id = q.id), '[]'::jsonb),
                     'crops', coalesce((select jsonb_agg(jsonb_build_object(
                                   'path', c.storage_path, 'page', c.page_no) order by qc.position)
                                 from question_crops qc join crops c on c.id = qc.crop_id
                                where qc.question_id = q.id), '[]'::jsonb),
                     'typed_text', aa.typed_text,
                     'recording', (select jsonb_build_object('id', r.id, 'path', r.storage_path,
                                     'duration_sec', r.duration_sec, 'bytes', r.bytes)
                                   from recordings r
                                  where r.id = aa.recording_id
                                     or (aa.recording_id is null and r.attempt_id = v_attempt.id and r.question_id = q.id)),
                     'transcript', (select r.transcript from recordings r
                                     where r.id = aa.recording_id
                                        or (aa.recording_id is null and r.attempt_id = v_attempt.id and r.question_id = q.id)),
                     'grade_status', aa.grade_status,
                     'is_correct', case when v_open then null else aa.is_correct end,
                     'marks_awarded', case when v_open then null else aa.marks_awarded end,
                     'feedback', case when v_open then null else aa.feedback end,
                     'is_answered', aa.is_answered) as qj
              from questions q
              join attempt_answers aa on aa.question_id = q.id and aa.attempt_id = v_attempt.id
             where q.test_id = v_attempt.test_id and q.is_active
          ) t on t.section_id = s.id
         where s.test_id = v_attempt.test_id
         group by s.id, s.position, s.title, s.answer_kind
      ) x), '[]'::jsonb)
  ) into v_out;
  return v_out;
end $$;
