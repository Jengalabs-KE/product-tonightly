-- pbp63: a pitch may hold a thing to do. Made-up rows only.
begin;
select * from no_plan();

select has_column('public', 'pitches', 'activity_id', 'a pitch can hold a thing to do');
select ok(not has_column_privilege('anon', 'public.pitches', 'activity_id', 'select'), 'anon cannot read it');
select ok(not has_column_privilege('authenticated', 'public.pitches', 'activity_id', 'select'), 'a signed-in user cannot read it');
select ok(not has_function_privilege('anon', 'private.activity_is_listed(uuid)', 'execute'), 'anon cannot run the listing rule');
select ok(not has_function_privilege('authenticated', 'private.activity_is_listed(uuid)', 'execute'), 'nor a signed-in user');
select ok(has_function_privilege('service_role', 'private.activity_is_listed(uuid)', 'execute'), 'the service can');
select ok(not (select prosecdef from pg_proc where oid = 'private.activity_is_listed(uuid)'::regprocedure), 'it runs as the caller');
select ok(not has_function_privilege('authenticated', 'private.guest_plan_card(text,text)', 'execute'), 'the guest card stays service only');
select ok((select pg_get_constraintdef(oid) from pg_constraint where conname = 'pitches_one_target') like '%activity_id%',
          'a pitch holds exactly one of place, event or thing to do');
select has_index('public', 'pitches', 'pitches_active_activity_key', 'one active pitch for each thing to do in a plan');
select is((select confdeltype from pg_constraint where conrelid = 'public.pitches'::regclass and contype = 'f'
            and conkey = array[(select attnum from pg_attribute where attrelid = 'public.pitches'::regclass and attname = 'activity_id')]),
          'r'::"char", 'a pitched thing to do cannot be deleted (its votes and a winner would go with it)');

select * from finish();
rollback;
