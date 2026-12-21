// 초기 설정 SQL(src/js/19a_db_sql.js의 DB_SQL)을 PGlite(브라우저용 PostgreSQL)로 실제 실행해 역할·사업별 권한을 확인
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'fs';
const src = fs.readFileSync(new URL('../src/js/19a_db_sql.js', import.meta.url), 'utf8');
const SQL = src.slice(src.indexOf('const DB_SQL = `') + 16, src.lastIndexOf('`;'));
const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(`create role anon nologin; create role authenticated nologin;
  create schema auth; create schema extensions; create extension pgcrypto with schema extensions;
  create table auth.users (id uuid primary key, encrypted_password text, email_confirmed_at timestamptz, updated_at timestamptz);
  create table auth.sessions (user_id uuid);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth, extensions to anon, authenticated;`);
await db.exec(SQL);
await db.exec(SQL); // 다시 실행해도 됨
const U = { adm: '00000000-0000-0000-0000-0000000000a1', ed: '00000000-0000-0000-0000-0000000000e1', vw: '00000000-0000-0000-0000-0000000000f1', out: '00000000-0000-0000-0000-0000000000c1', ed2: '00000000-0000-0000-0000-0000000000e2' };
for (const u of Object.values(U)) await db.query(`insert into auth.users (id, encrypted_password) values ($1, extensions.crypt('init0000', extensions.gen_salt('bf')))`, [u]);
const out = {};
// as(uid, sql): 그 사람(또는 로그인 안 함 = anon)으로 실행 → 결과 행 수 / 오류 글자
async function as(uid, sql, params = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid || ''}', false); set role ${uid ? 'authenticated' : 'anon'};`);
  try { const r = await db.query(sql, params); return r.rows.length || r.affectedRows || 0; }
  catch (e) { return 'ERR ' + (e.message.match(/PAY_[A-Z_]+|permission denied|row-level security/) || [e.message])[0]; }
  finally { await db.exec('reset role'); }
}
const one = async (uid, sql, p) => { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid || ''}', false); set role ${uid ? 'authenticated' : 'anon'};`); try { return (await db.query(sql, p)).rows[0]; } finally { await db.exec('reset role'); } };
out.open0 = (await one(null, 'select public.pay_setup_open() as v')).v;
out.anonRead = await as(null, 'select * from public.pay_store');
out.claim = await as(U.adm, `select public.pay_claim_admin('관리자')`);
out.claim2 = await as(U.out, `select public.pay_claim_admin('남')`);
out.open1 = (await one(null, 'select public.pay_setup_open() as v')).v;
out.addByOut = await as(U.out, `select public.pay_staff_add($1, '담당', 'editor', '{nb}', 'init0000')`, [U.ed]);
out.addEd = await as(U.adm, `select public.pay_staff_add($1, '담당', 'editor', '{nb}', 'init0000')`, [U.ed]);
out.addVw = await as(U.adm, `select public.pay_staff_add($1, '열람', 'viewer', '{nb,aisw}', 'init0000')`, [U.vw]);
out.addDup = await as(U.adm, `select public.pay_staff_add($1, '담당', 'editor', '{aisw}', 'init0000')`, [U.ed2]);
// 관리자가 자료를 넣음: nb · aisw · 공용
out.admIns = await as(U.adm, `insert into public.pay_store (id, rev, biz, secret) values ('n1', 'r', 'nb', 'x'), ('a1', 'r', 'aisw', 'x'), ('c1', 'r', '', 'x')`);
await as(U.adm, `insert into public.pay_meta values ('check', 'x')`);
// 초기 비밀번호 상태: 아무것도 못 읽음, 비밀번호를 안 바꾸고 풀 수도 없음
out.edBefore = await as(U.ed, 'select * from public.pay_store');
out.pwSame = await as(U.ed, 'select public.pay_pw_done()');
await db.query(`update auth.users set encrypted_password = extensions.crypt('new-pw-1', extensions.gen_salt('bf')) where id = any($1)`, [[U.ed, U.vw]]);
out.pwDone = await as(U.ed, 'select public.pay_pw_done()'); await as(U.vw, 'select public.pay_pw_done()');
// 담당자(nb): nb + 공용만 읽고 씀
out.edRead = await as(U.ed, 'select * from public.pay_store');
out.edInsNb = await as(U.ed, `insert into public.pay_store (id, rev, biz, secret) values ('n2', 'r', 'nb', 'x')`);
out.edInsAisw = await as(U.ed, `insert into public.pay_store (id, rev, biz, secret) values ('a2', 'r', 'aisw', 'x')`);
out.edUpdAisw = await as(U.ed, `update public.pay_store set secret = 'y' where id = 'a1'`);
out.edMove = await as(U.ed, `update public.pay_store set biz = 'aisw' where id = 'n2'`);
out.edDelAisw = await as(U.ed, `delete from public.pay_store where id = 'a1'`);
out.edStaff = await as(U.ed, 'select * from public.pay_staff');
out.edSetSelf = await as(U.ed, `select public.pay_staff_set($1, 'admin', '{}', true)`, [U.ed]);
out.edDirect = await as(U.ed, `update public.pay_staff set role = 'admin' where uid = $1`, [U.ed]);
// 열람자(nb · aisw): 읽기만
out.vwRead = await as(U.vw, 'select * from public.pay_store');
out.vwIns = await as(U.vw, `insert into public.pay_store (id, rev, biz, secret) values ('n3', 'r', 'nb', 'x')`);
out.vwUpd = await as(U.vw, `update public.pay_store set secret = 'y' where id = 'n1'`);
out.vwDel = await as(U.vw, `delete from public.pay_store where id = 'n1'`);
out.vwMeta = await as(U.vw, 'select * from public.pay_meta');
// 사업 설정표('@cfg'): 직원 누구나 읽고, 관리자만 씀
out.cfgAdm = await as(U.adm, `insert into public.pay_store (id, rev, biz, secret) values ('cfg', 'r', '@cfg', 'x')`);
out.cfgEdRead = await as(U.ed, `select * from public.pay_store where biz = '@cfg'`);
out.cfgVwRead = await as(U.vw, `select * from public.pay_store where biz = '@cfg'`);
out.cfgOutRead = await as(U.out, `select * from public.pay_store where biz = '@cfg'`);
out.cfgEdUpd = await as(U.ed, `update public.pay_store set secret = 'y' where id = 'cfg'`);
out.cfgEdIns = await as(U.ed, `insert into public.pay_store (id, rev, biz, secret) values ('cfg2', 'r', '@cfg', 'x')`);
out.cfgAdmUpd = await as(U.adm, `update public.pay_store set secret = 'y' where id = 'cfg'`);
await as(U.adm, `delete from public.pay_store where id = 'cfg'`);
// 목록에 없는 계정(가입만 한 사람): 아무것도 못 함
out.outRead = await as(U.out, 'select * from public.pay_store');
out.outIns = await as(U.out, `insert into public.pay_store (id, rev, biz, secret) values ('z', 'r', '', 'x')`);
out.outStaff = await as(U.out, 'select * from public.pay_staff');
// 관리자: 전체, 마지막 관리자 보호, 사용 중지, 초기화
out.admRead = await as(U.adm, 'select * from public.pay_store');
out.admStaff = await as(U.adm, 'select * from public.pay_staff');
out.lastAdmin = await as(U.adm, `select public.pay_staff_set($1, 'editor', '{}', true)`, [U.adm]);
out.stop = await as(U.adm, `select public.pay_staff_set($1, 'editor', '{nb}', false)`, [U.ed]);
out.edStopped = await as(U.ed, 'select * from public.pay_store');
await as(U.adm, `select public.pay_staff_set($1, 'editor', '{nb,aisw}', true)`, [U.ed]);
out.edBoth = await as(U.ed, 'select * from public.pay_store');
out.reset = await as(U.adm, `select public.pay_staff_reset($1, 'init0000')`, [U.ed]);
out.edAfterReset = await as(U.ed, 'select * from public.pay_store');
out.resetPwOk = (await db.query(`select encrypted_password = extensions.crypt('init0000', encrypted_password) as v from auth.users where id = $1`, [U.ed])).rows[0].v;
console.log(JSON.stringify(out));
