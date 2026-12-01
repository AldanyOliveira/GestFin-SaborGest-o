-- Allow users to manage their own chat messages by user_id (for users without empresa)
CREATE POLICY "Users can manage own messages"
ON public.chat_messages
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Allow users to manage their own transactions by user_id (for users without empresa)
CREATE POLICY "Users can manage own transactions"
ON public.transactions
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Allow users to manage their own categories by user_id (for users without empresa)
CREATE POLICY "Users can manage own categories"
ON public.categories
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);