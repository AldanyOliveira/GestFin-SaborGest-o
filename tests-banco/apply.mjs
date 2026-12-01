import {PGlite} from '@electric-sql/pglite';import fs from 'fs';
export const STUB=`
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema if not exists auth;
create table auth.users(id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}', encrypted_password text, created_at timestamptz default now());
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create or replace function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role',true),'') $$;
create publication supabase_realtime;
alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
alter default privileges in schema public grant all on functions to anon,authenticated,service_role;
alter default privileges in schema public grant all on sequences to anon,authenticated,service_role;
grant usage on schema auth to anon,authenticated,service_role; grant usage on schema public to anon,authenticated,service_role;

`;
export async function boot(dir){const db=new PGlite();await db.exec(STUB);
 const files=fs.readdirSync(dir).filter(f=>f.endsWith('.sql')).sort();const res=[];
 for(const f of files){try{await db.exec(fs.readFileSync(dir+'/'+f,'utf8'));res.push([f,'ok'])}catch(e){res.push([f,'ERRO: '+e.message.slice(0,300)]);}}
 return{db,res}}
if(process.argv[1].endsWith('apply.mjs')){const {res}=await boot(process.argv[2]);res.forEach(([f,r])=>console.log(f.slice(0,14),r))}
