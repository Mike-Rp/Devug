import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
export const owner='11111111-1111-4111-8111-111111111111',member='22222222-2222-4222-8222-222222222222',stranger='33333333-3333-4333-8333-333333333333';
/** Disposable fixtures only: never points to hosted Supabase or reads .env. */
export async function securityDatabase(){
 const db=new PGlite();
 try {
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
      create table auth.users(id uuid primary key,raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz default now());
      create table auth.identities(user_id uuid references auth.users(id),provider text,identity_data jsonb);
      create schema realtime;
      create table realtime.messages(extension text);
      alter table realtime.messages enable row level security;
      create function realtime.topic() returns text language sql stable as $$select current_setting('realtime.topic',true)$$;
      create publication supabase_realtime;
      create schema storage;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb,owner uuid,owner_id text);
      alter table storage.objects enable row level security;
      create function storage.foldername(path text) returns text[] language sql immutable as $$select string_to_array(path,'/')$$;
      grant usage on schema storage to authenticated;
      grant select,insert,update,delete on storage.objects to authenticated;
      -- Local contract fixture for Supabase Vault. Production encryption is provided by the Vault extension.
      create schema vault;
      create table vault.secrets(id uuid primary key default gen_random_uuid(),secret text,name text,description text);
      create view vault.decrypted_secrets as select id,secret as decrypted_secret from vault.secrets;
      create function vault.create_secret(new_secret text,new_name text default null,new_description text default null) returns uuid
        language plpgsql as $$declare secret_id uuid; begin insert into vault.secrets(secret,name,description) values(new_secret,new_name,new_description) returning id into secret_id; return secret_id; end$$;
      create function vault.update_secret(secret_id uuid,new_secret text default null,new_name text default null,new_description text default null) returns void
        language sql as $$update vault.secrets set secret=coalesce(new_secret,secret) where id=secret_id$$;
      insert into auth.users(id,raw_user_meta_data) values ('${owner}','{"name":"Mike","user_name":"Mike-Rp"}'),('${member}','{"name":"Lia"}'),('${stranger}','{"name":"Intruder","role":"Owner","user_name":"Mike-Rp","sub":"229563193"}');
      insert into auth.identities values('${owner}','github','{"sub":"229563193"}'),('${stranger}','github','{"sub":"999999999"}');
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema auth,public to anon,authenticated;
      grant execute on function auth.uid() to anon,authenticated;`);
 await db.exec(`create function auth.jwt() returns jsonb language sql stable as $$select '{}'::jsonb$$; grant execute on function auth.jwt() to authenticated;`);
 for(const name of (await readdir(new URL('../../supabase/migrations/',import.meta.url))).filter(name=>name.endsWith('.sql')).sort())await db.exec(await readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8'));
 const actor=async(id)=>db.exec(`reset role;set role authenticated;set request.jwt.claim.sub='${id}';set request.headers='{}'`);
 const rpc=async(name,args=[]) => (await db.query(`select public.${name}(${args.map((_,index)=>'$'+(index+1)).join(',')}) result`,args)).rows[0].result;
 await actor(owner);await rpc('devug_access');await db.exec('reset role');
 await db.query('insert into public.devug_team_members(user_id,name,handle) values($1,$2,$3)',[member,'Member','member']);
 await actor(owner);
 const projects=['alpha','beta'].map((id,index)=>({id,name:id,prefix:index?'BET':'ALP',members:index?[owner]:[owner,member],joined:{},color:'#0A84FF',repo:'',progress:0,milestone:''}));
 const tasks=projects.map(p=>({id:p.prefix+'-1',project:p.id,title:p.name+' task',description:'',type:'Feature',status:'To Do',priority:'Medium',due:'',reporter:owner,comments:[],activity:[],commits:[]}));
 const changes=[...projects.map(after=>({collection:'projects',id:after.id,before:null,after})),...tasks.map(after=>({collection:'tasks',id:after.id,before:null,after}))];
 await rpc('apply_devug_changes',[JSON.stringify(changes)]);
 const load=async()=> (await db.query('select * from public.load_devug_workspace()')).rows[0].document;
 return {db,actor,rpc,load,projects,tasks};
 }catch(error){await db.close();throw error}
}
