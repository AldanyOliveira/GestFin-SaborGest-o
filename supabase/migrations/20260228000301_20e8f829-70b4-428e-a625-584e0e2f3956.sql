-- Prevent users from updating or deleting their acceptance records (LGPD compliance)
CREATE POLICY "No one can update terms" ON public.termos_aceitos FOR UPDATE USING (false);
CREATE POLICY "No one can delete terms" ON public.termos_aceitos FOR DELETE USING (false);