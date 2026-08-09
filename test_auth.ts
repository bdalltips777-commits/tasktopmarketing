import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);

async function test() {
  const { data: users, error: errUsers } = await supabase.from('profiles').select('*').limit(1);
  if (errUsers) return console.error('Profiles err:', errUsers);
  if (!users.length) return console.log('No profiles found');
  const user = users[0];
  
  // Set is_blocked to true
  const { error } = await supabase.from('profiles').update({ is_blocked: true }).eq('id', user.id);
  console.log('Blocked user:', error || 'Success');
}
test();
