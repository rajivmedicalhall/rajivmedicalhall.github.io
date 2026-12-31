import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

export const SUPABASE_URL = 'https://rcklinwpdppjebxftebm.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_VoYbgDLXsYPjw9ciom2AHg_YJpZCiiS';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
