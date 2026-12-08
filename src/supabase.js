
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://nnmfsivjjqanqnwskhoo.supabase.co/rest/v1/';

const supabasePublishableKey = 'sb_publishable_YvE4lCAWsDnK0k9VkmPxBQ_ELF2Kjb-';

export const supabase = createClient(
  supabaseUrl,
  supabasePublishableKey
);
