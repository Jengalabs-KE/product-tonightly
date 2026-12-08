-- pladm2: claims-role staff (curator, ops, founder) can read the decision rows of a venue claim.
-- The older policy audit_log_staff_read (ops, founder) still covers every row. This one adds
-- only rows about venue_claims, for curators. No other table's rows become readable.
-- private.is_staff also asks for an active account and the second factor (b21), so a suspended
-- curator reads nothing. `authenticated` already has select on audit_log (b08_02).
create policy audit_log_claims_read on public.audit_log for select to authenticated
  using (target_table = 'venue_claims' and private.is_staff(array['curator', 'ops', 'founder']));
