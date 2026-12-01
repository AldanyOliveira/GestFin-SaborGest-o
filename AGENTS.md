# Architecture
- Create accounts through the MASTER-authorized create-user Edge Function; validate group/company membership server-side and use invitations so recipients set their own passwords.
- Keep account-access rules in supabase/functions/_shared/account-rules.ts with focused tests so role and group boundaries are exercised without external services.