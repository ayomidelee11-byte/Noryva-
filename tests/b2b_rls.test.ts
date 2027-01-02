import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

// Three accounts (Alice, Bob, Carol) + an extra business (Delta) owned by Alice
// to verify multi-business comment/attachment spoofing prevention.
const ALICE_ID = '11111111-1111-1111-1111-111111111111';
const BOB_ID = '22222222-2222-2222-2222-222222222222';
const CAROL_ID = '33333333-3333-3333-3333-333333333333';

const BIZ_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const BIZ_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const BIZ_C = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const BIZ_D = 'dddddddd-dddd-dddd-dddd-dddddddddddd';

async function asUser<T>(db: PGlite, uid: string | null, fn: () => Promise<T>): Promise<T> {
  if (!uid) {
    await db.exec(`reset role; set local request.jwt.claim.sub = '';`);
    return fn();
  }
  await db.exec(`begin;`);
  try {
    await db.exec(`
      set local role authenticated;
      select set_config('request.jwt.claim.sub', '${uid}', true);
      select set_config('request.jwt.claims', '{"sub":"${uid}","role":"authenticated"}', true);
    `);
    const res = await fn();
    await db.exec(`commit;`);
    return res;
  } catch (err) {
    await db.exec(`rollback;`);
    throw err;
  }
}

async function expectFail(label: string, fn: () => Promise<unknown>, pattern?: RegExp) {
  let failed = false;
  let msg = '';
  try {
    await fn();
  } catch (err) {
    failed = true;
    msg = err instanceof Error ? err.message : String(err);
  }
  assert.equal(failed, true, `Expected failure for "${label}" but it succeeded`);
  if (pattern) {
    assert.match(msg, pattern, `Unexpected error for "${label}": ${msg}`);
  }
  console.log(`  PASS (blocked): ${label}`);
}

async function main() {
  const db = new PGlite({ extensions: { pgcrypto } });

  // Minimal Supabase auth + storage stubs for local Postgres verification
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;

    create schema auth;
    create table auth.users (
      id uuid primary key,
      email text not null unique
    );
    create or replace function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;

    create schema storage;
    create table storage.buckets (
      id text primary key,
      name text not null,
      public boolean not null default false,
      file_size_limit bigint null,
      allowed_mime_types text[] null
    );
    create table storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text not null references storage.buckets (id),
      name text not null,
      owner uuid null
    );
    alter table storage.objects enable row level security;
    create or replace function storage.foldername(name text) returns text[] language sql immutable as $$
      select string_to_array(regexp_replace(name, '/[^/]*$', ''), '/');
    $$;

    grant usage on schema public, auth, storage to authenticated, anon;
    grant select, insert, update, delete on all tables in schema public to authenticated;
    grant select, insert, update, delete on storage.objects to authenticated;
  `);

  // Execute the real B2B SQL file verbatim
  const sqlPath = path.resolve('docs/B2B_WORKSPACE_SQL.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  await db.exec(sql);

  // Also ensure authenticated has exact grants matching Supabase defaults
  await db.exec(`
    grant usage on schema public, auth, storage to authenticated, anon;
    grant select, insert, update, delete on public.businesses, public.business_members, public.business_connections, public.b2b_invoices, public.b2b_invoice_comments, public.b2b_invoice_attachments to authenticated;
    grant select on public.b2b_audit_log to authenticated;
    revoke update, delete, truncate on public.b2b_audit_log from anon, authenticated;
    grant select, insert, update, delete on storage.objects to authenticated;
  `);

  // Seed 3 user accounts
  await db.exec(`
    insert into auth.users (id, email) values
      ('${ALICE_ID}', 'alice@alpha.example'),
      ('${BOB_ID}', 'bob@beta.example'),
      ('${CAROL_ID}', 'carol@carol.example');
  `);

  // Create businesses: Alice (A + D), Bob (B), Carol (C)
  await asUser(db, ALICE_ID, async () => {
    await db.exec(`
      insert into public.businesses (id, owner_user_id, legal_name, contact_email, country_code, default_currency, address)
      values
        ('${BIZ_A}', '${ALICE_ID}', 'Alpha Advisory Ltd', 'alice@alpha.example', 'GB', 'GBP', '10 Private Street, London'),
        ('${BIZ_D}', '${ALICE_ID}', 'Delta Holdings Ltd', 'delta@alpha.example', 'GB', 'GBP', '20 Holding Lane, London');
    `);
  });
  await asUser(db, BOB_ID, async () => {
    await db.exec(`
      insert into public.businesses (id, owner_user_id, legal_name, contact_email, country_code, default_currency)
      values ('${BIZ_B}', '${BOB_ID}', 'Beta Supplies Inc', 'bob@beta.example', 'US', 'USD');
    `);
  });
  await asUser(db, CAROL_ID, async () => {
    await db.exec(`
      insert into public.businesses (id, owner_user_id, legal_name, contact_email, country_code, default_currency)
      values ('${BIZ_C}', '${CAROL_ID}', 'Carol Corp', 'carol@carol.example', 'CA', 'CAD');
    `);
  });

  // Invite & mutually accept A <-> B and A <-> C (B and C are NOT connected)
  const connAB = (
    await asUser(db, ALICE_ID, async () => {
      const r = await db.query<{ id: string }>(`
        insert into public.business_connections (requester_business_id, recipient_business_id, status, requested_by)
        values ('${BIZ_A}', '${BIZ_B}', 'pending', '${ALICE_ID}')
        returning id;
      `);
      return r.rows[0].id;
    })
  );
  await expectFail('Requester A cannot accept own invite', () =>
    asUser(db, ALICE_ID, () =>
      db.exec(`update public.business_connections set status = 'accepted' where id = '${connAB}'`)
    )
  );
  await asUser(db, BOB_ID, () =>
    db.exec(`update public.business_connections set status = 'accepted' where id = '${connAB}'`)
  );

  const connAC = (
    await asUser(db, ALICE_ID, async () => {
      const r = await db.query<{ id: string }>(`
        insert into public.business_connections (requester_business_id, recipient_business_id, status, requested_by)
        values ('${BIZ_A}', '${BIZ_C}', 'pending', '${ALICE_ID}')
        returning id;
      `);
      return r.rows[0].id;
    })
  );
  await asUser(db, CAROL_ID, () =>
    db.exec(`update public.business_connections set status = 'accepted' where id = '${connAC}'`)
  );

  console.log('\n1. Testing partner business visibility & invite_code privacy:');
  const bobOwnBiz = await asUser(db, BOB_ID, () =>
    db.query<{ id: string; invite_code: string }>(`select id, invite_code from public.businesses`)
  );
  assert.deepEqual(bobOwnBiz.rows.map((r) => r.id), [BIZ_B], 'Bob sees only his own row in public.businesses');
  console.log('  PASS: Bob cannot SELECT Alpha row directly (invite_code & address hidden)');

  const bobPartnerLookup = await asUser(db, BOB_ID, () =>
    db.query<Record<string, unknown>>(`select * from public.get_partner_businesses(array['${BIZ_A}'::uuid, '${BIZ_C}'::uuid])`)
  );
  assert.equal(bobPartnerLookup.rows.length, 1, 'Bob sees connected Alpha only, not unconnected Carol');
  assert.equal(bobPartnerLookup.rows[0].id, BIZ_A);
  assert.equal(bobPartnerLookup.rows[0].legal_name, 'Alpha Advisory Ltd');
  assert.equal('invite_code' in bobPartnerLookup.rows[0], false, 'invite_code must not exist in partner projection');
  assert.equal('owner_user_id' in bobPartnerLookup.rows[0], false, 'owner_user_id must not exist in partner projection');
  assert.equal('address' in bobPartnerLookup.rows[0], false, 'address must not exist in partner projection');
  console.log('  PASS: Bob sees Alpha name/contact via RPC without invite_code/owner_user_id/address');

  console.log('\n2. Testing deleted draft audit isolation:');
  const draftId = await asUser(db, ALICE_ID, async () => {
    const r = await db.query<{ id: string }>(`
      insert into public.b2b_invoices (
        connection_id, sender_business_id, receiver_business_id,
        invoice_number, title, currency, issue_date, due_date,
        subtotal, gross_total, net_payable, tax_note, status, created_by
      ) values (
        '${connAB}', '${BIZ_A}', '${BIZ_B}',
        'INV-SECRET-DRAFT', 'Private Draft', 'GBP', current_date, current_date + 30,
        5000, 5000, 5000, 'Private sender note', 'draft', '${ALICE_ID}'
      ) returning id;
    `);
    return r.rows[0].id;
  });
  await asUser(db, ALICE_ID, () => db.exec(`delete from public.b2b_invoices where id = '${draftId}'`));
  const bobAuditAfterDraftDelete = await asUser(db, BOB_ID, () =>
    db.query<{ entity_type: string; invoice_id: string | null }>(`select entity_type, invoice_id from public.b2b_audit_log`)
  );
  assert.equal(
    bobAuditAfterDraftDelete.rows.every((r) => r.entity_type === 'connection'),
    true,
    'Bob must only see connection audit rows, never deleted draft audit rows'
  );
  console.log('  PASS: Deleted draft audit row with NULL invoice_id is hidden from receiver Bob');

  console.log('\n3. Testing connection_id matching on INSERT (Item 4):');
  await expectFail(
    'Sender A cannot use connection A<->C on an invoice addressed to B',
    () =>
      asUser(db, ALICE_ID, () =>
        db.exec(`
          insert into public.b2b_invoices (
            connection_id, sender_business_id, receiver_business_id,
            invoice_number, title, currency, issue_date, due_date,
            subtotal, gross_total, net_payable, status, created_by
          ) values (
            '${connAC}', '${BIZ_A}', '${BIZ_B}',
            'INV-BAD-CONN', 'Wrong Connection', 'GBP', current_date, current_date + 30,
            1000, 1000, 1000, 'draft', '${ALICE_ID}'
          );
        `)
      )
  );

  console.log('\n4. Testing immutable system fields, tax_note, and dispute_reason (Item 3):');
  await expectFail(
    'Cannot spoof sent_at on INSERT',
    () =>
      asUser(db, ALICE_ID, () =>
        db.exec(`
          insert into public.b2b_invoices (
            connection_id, sender_business_id, receiver_business_id,
            invoice_number, title, currency, issue_date, due_date,
            subtotal, gross_total, net_payable, status, created_by, sent_at
          ) values (
            '${connAB}', '${BIZ_A}', '${BIZ_B}',
            'INV-SPOOF', 'Spoofed Insert', 'GBP', current_date, current_date + 30,
            1000, 1000, 1000, 'draft', '${ALICE_ID}', now()
          );
        `)
      )
  );

  const invAB = await asUser(db, ALICE_ID, async () => {
    const r = await db.query<{ id: string }>(`
      insert into public.b2b_invoices (
        connection_id, sender_business_id, receiver_business_id,
        invoice_number, title, currency, issue_date, due_date,
        subtotal, vat_rate, vat_amount, wht_rate, wht_amount, gross_total, net_payable, tax_note, status, created_by
      ) values (
        '${connAB}', '${BIZ_A}', '${BIZ_B}',
        'INV-2027-001', 'Advisory Retainer', 'GBP', current_date, current_date + 30,
        1000, 20, 200, 0, 0, 1200, 1200, 'Initial draft note', 'draft', '${ALICE_ID}'
      ) returning id;
    `);
    return r.rows[0].id;
  });

  // Verify b2b_invoice_totals_match blocks tampered totals on INSERT
  await expectFail('Block tampered invoice totals on INSERT', () =>
    asUser(db, ALICE_ID, () =>
      db.exec(`
        insert into public.b2b_invoices (
          connection_id, sender_business_id, receiver_business_id,
          invoice_number, title, currency, issue_date, due_date,
          subtotal, vat_rate, vat_amount, wht_rate, wht_amount, gross_total, net_payable, status, created_by
        ) values (
          '${connAB}', '${BIZ_A}', '${BIZ_B}',
          'INV-BAD-TOTAL', 'Tampered Totals', 'GBP', current_date, current_date + 30,
          1000, 20, 50, 5, 50, 1050, 1000, 'draft', '${ALICE_ID}'
        );
      `)
    )
  );

  // Sender CAN edit tax_note while draft
  await asUser(db, ALICE_ID, () =>
    db.exec(`update public.b2b_invoices set tax_note = 'Updated draft note' where id = '${invAB}'`)
  );
  console.log('  PASS: Sender can update tax_note on a draft');

  // Sender CANNOT void a draft (must delete drafts instead)
  await expectFail('Sender cannot void a draft invoice', () =>
    asUser(db, ALICE_ID, () =>
      db.exec(`update public.b2b_invoices set status = 'void' where id = '${invAB}'`)
    )
  );

  // Block tampering with all 7 system-managed fields
  for (const [label, setClause] of [
    ['created_by', `created_by = '${BOB_ID}'`],
    ['created_at', `created_at = now() - interval '10 days'`],
    ['sent_at', `sent_at = now()`],
    ['confirmed_at', `confirmed_at = now()`],
    ['confirmed_by', `confirmed_by = '${BOB_ID}'`],
    ['disputed_at', `disputed_at = now()`],
    ['disputed_by', `disputed_by = '${BOB_ID}'`],
    ['dispute_reason by sender', `dispute_reason = 'fake reason'`],
  ] as Array<[string, string]>) {
    await expectFail(`Block updating ${label}`, () =>
      asUser(db, ALICE_ID, () => db.exec(`update public.b2b_invoices set ${setClause} where id = '${invAB}'`))
    );
  }

  // Send invoice -> trigger sets sent_at
  const sentRow = await asUser(db, ALICE_ID, async () => {
    const r = await db.query<{ sent_at: string | null }>(`
      update public.b2b_invoices set status = 'sent' where id = '${invAB}' returning sent_at;
    `);
    return r.rows[0];
  });
  assert.ok(sentRow.sent_at, 'Trigger must set sent_at');
  console.log('  PASS: Trigger set sent_at on send');

  // Sender cannot edit tax_note after sending
  await expectFail('Sender cannot edit tax_note after send', () =>
    asUser(db, ALICE_ID, () => db.exec(`update public.b2b_invoices set tax_note = 'Tampered' where id = '${invAB}'`))
  );

  // Carol (3rd account) cannot see invoice A<->B
  const carolSees = await asUser(db, CAROL_ID, () =>
    db.query<{ id: string }>(`select id from public.b2b_invoices where id = '${invAB}'`)
  );
  assert.equal(carolSees.rows.length, 0, 'Carol must not see invoice between Alice and Bob');
  console.log('  PASS: Third account Carol cannot see invoice A<->B');

  // Receiver Bob cannot set dispute_reason while confirming
  await expectFail('Bob cannot set dispute_reason when confirming', () =>
    asUser(db, BOB_ID, () =>
      db.exec(`update public.b2b_invoices set status = 'confirmed', dispute_reason = 'bad' where id = '${invAB}'`)
    )
  );

  // Receiver Bob confirms -> trigger sets confirmed_at & confirmed_by
  const confirmedRow = await asUser(db, BOB_ID, async () => {
    const r = await db.query<{ confirmed_at: string | null; confirmed_by: string | null }>(`
      update public.b2b_invoices set status = 'confirmed' where id = '${invAB}' returning confirmed_at, confirmed_by;
    `);
    return r.rows[0];
  });
  assert.ok(confirmedRow.confirmed_at);
  assert.equal(confirmedRow.confirmed_by, BOB_ID);
  console.log('  PASS: Receiver confirmed; trigger set confirmed_at and confirmed_by');

  // Receiver Bob disputes with reason -> trigger sets disputed_at & disputed_by
  const disputedRow = await asUser(db, BOB_ID, async () => {
    const r = await db.query<{ disputed_at: string | null; disputed_by: string | null; dispute_reason: string | null }>(`
      update public.b2b_invoices set status = 'disputed', dispute_reason = 'VAT rate mismatch'
      where id = '${invAB}'
      returning disputed_at, disputed_by, dispute_reason;
    `);
    return r.rows[0];
  });
  assert.ok(disputedRow.disputed_at);
  assert.equal(disputedRow.disputed_by, BOB_ID);
  assert.equal(disputedRow.dispute_reason, 'VAT rate mismatch');
  console.log('  PASS: Receiver disputed with reason; trigger set disputed_at and disputed_by');

  console.log('\n5. Testing comments & attachments author business guard (Item 5):');
  await expectFail('Alice cannot comment on A<->B using her other business D', () =>
    asUser(db, ALICE_ID, () =>
      db.exec(`
        insert into public.b2b_invoice_comments (invoice_id, author_business_id, author_user_id, body)
        values ('${invAB}', '${BIZ_D}', '${ALICE_ID}', 'Spoofed business comment');
      `)
    )
  );
  await expectFail('Alice cannot attach on A<->B using her other business D', () =>
    asUser(db, ALICE_ID, () =>
      db.exec(`
        insert into public.b2b_invoice_attachments (invoice_id, uploaded_by_business_id, uploaded_by_user_id, attachment_type, file_name, mime_type, file_size, storage_path)
        values ('${invAB}', '${BIZ_D}', '${ALICE_ID}', 'receipt', 'r.pdf', 'application/pdf', 1000, '${invAB}/r.pdf');
      `)
    )
  );
  await expectFail('Carol cannot comment on A<->B', () =>
    asUser(db, CAROL_ID, () =>
      db.exec(`
        insert into public.b2b_invoice_comments (invoice_id, author_business_id, author_user_id, body)
        values ('${invAB}', '${BIZ_C}', '${CAROL_ID}', 'Unauthorized comment');
      `)
    )
  );
  await asUser(db, BOB_ID, () =>
    db.exec(`
      insert into public.b2b_invoice_comments (invoice_id, author_business_id, author_user_id, body)
      values ('${invAB}', '${BIZ_B}', '${BOB_ID}', 'Please double-check VAT.');
      insert into public.b2b_invoice_attachments (invoice_id, uploaded_by_business_id, uploaded_by_user_id, attachment_type, file_name, mime_type, file_size, storage_path)
      values ('${invAB}', '${BIZ_B}', '${BOB_ID}', 'receipt', 'receipt.pdf', 'application/pdf', 1024, '${invAB}/receipt.pdf');
      insert into storage.objects (bucket_id, name, owner)
      values ('b2b-attachments', '${invAB}/receipt.pdf', '${BOB_ID}');
    `)
  );
  console.log('  PASS: Legitimate party B commented, attached, and uploaded to storage');

  console.log('\n6. Testing revoked connection behavior (Item 7 — Read-Only Tax Archive):');
  await asUser(db, ALICE_ID, () =>
    db.exec(`update public.business_connections set status = 'revoked' where id = '${connAB}'`)
  );
  const bobSharedAfterRevoke = await asUser(db, BOB_ID, async () => ({
    invoices: (await db.query(`select id from public.b2b_invoices where id = '${invAB}'`)).rows.length,
    comments: (await db.query(`select id from public.b2b_invoice_comments where invoice_id = '${invAB}'`)).rows.length,
    attachments: (await db.query(`select id from public.b2b_invoice_attachments where invoice_id = '${invAB}'`)).rows.length,
    storage: (await db.query(`select id from storage.objects where name = '${invAB}/receipt.pdf'`)).rows.length,
    audit: (await db.query(`select id from public.b2b_audit_log where invoice_id = '${invAB}'`)).rows.length,
  }));
  assert.equal(bobSharedAfterRevoke.invoices, 1);
  assert.equal(bobSharedAfterRevoke.comments, 1);
  assert.equal(bobSharedAfterRevoke.attachments, 1);
  assert.equal(bobSharedAfterRevoke.storage, 1);
  assert.ok(bobSharedAfterRevoke.audit >= 3);
  console.log('  PASS: Both parties retain read-only archive after revocation');

  await expectFail('Cannot create new draft after revocation', () =>
    asUser(db, ALICE_ID, () =>
      db.exec(`
        insert into public.b2b_invoices (
          connection_id, sender_business_id, receiver_business_id,
          invoice_number, title, currency, issue_date, due_date,
          subtotal, gross_total, net_payable, status, created_by
        ) values (
          '${connAB}', '${BIZ_A}', '${BIZ_B}',
          'INV-AFTER-REVOKE', 'Blocked', 'GBP', current_date, current_date + 30,
          100, 100, 100, 'draft', '${ALICE_ID}'
        );
      `)
    )
  );
  await expectFail('Cannot comment after revocation', () =>
    asUser(db, BOB_ID, () =>
      db.exec(`
        insert into public.b2b_invoice_comments (invoice_id, author_business_id, author_user_id, body)
        values ('${invAB}', '${BIZ_B}', '${BOB_ID}', 'After revoke');
      `)
    )
  );
  await expectFail('Cannot upload attachment after revocation', () =>
    asUser(db, BOB_ID, () =>
      db.exec(`
        insert into storage.objects (bucket_id, name, owner)
        values ('b2b-attachments', '${invAB}/late.pdf', '${BOB_ID}');
      `)
    )
  );
  await expectFail('Cannot transition invoice status after revocation', () =>
    asUser(db, ALICE_ID, () => db.exec(`update public.b2b_invoices set status = 'sent' where id = '${invAB}'`))
  );

  console.log('\n7. Testing reconnect after revoked and declined invitations:');
  // Cannot jump straight from revoked -> accepted
  await expectFail('Cannot jump directly from revoked to accepted', () =>
    asUser(db, BOB_ID, () =>
      db.exec(`update public.business_connections set status = 'accepted' where id = '${connAB}'`)
    )
  );
  // Original recipient (Bob) sends reconnect request -> pending, requested_by = Bob
  const reconnRow = await asUser(db, BOB_ID, async () => {
    const r = await db.query<{ status: string; requested_by: string; accepted_at: string | null; responded_by: string | null }>(`
      update public.business_connections
      set status = 'pending', requested_by = '${BOB_ID}'
      where id = '${connAB}'
      returning status, requested_by, accepted_at, responded_by;
    `);
    return r.rows[0];
  });
  assert.equal(reconnRow.status, 'pending');
  assert.equal(reconnRow.requested_by, BOB_ID);
  assert.equal(reconnRow.accepted_at, null);
  assert.equal(reconnRow.responded_by, null);

  // While pending reconnect, Bob still has read-only access to old shared invoice but cannot comment
  const bobArchiveDuringPending = await asUser(db, BOB_ID, () =>
    db.query(`select id from public.b2b_invoices where id = '${invAB}'`)
  );
  assert.equal(bobArchiveDuringPending.rows.length, 1);
  await expectFail('Cannot comment while reconnect is still pending', () =>
    asUser(db, BOB_ID, () =>
      db.exec(`
        insert into public.b2b_invoice_comments (invoice_id, author_business_id, author_user_id, body)
        values ('${invAB}', '${BIZ_B}', '${BOB_ID}', 'Too early');
      `)
    )
  );
  // Bob cannot accept his own reconnect invite
  await expectFail('Reconnector Bob cannot accept own reconnect invite', () =>
    asUser(db, BOB_ID, () =>
      db.exec(`update public.business_connections set status = 'accepted' where id = '${connAB}'`)
    )
  );
  // Alice (original requester) accepts Bob's reconnect invite -> accepted again!
  await asUser(db, ALICE_ID, () =>
    db.exec(`update public.business_connections set status = 'accepted' where id = '${connAB}'`)
  );
  // Now sender Alice can void the disputed shared invoice!
  await asUser(db, ALICE_ID, () =>
    db.exec(`update public.b2b_invoices set status = 'void' where id = '${invAB}'`)
  );
  console.log('  PASS: Revoked connection reconnected via mutual consent (Bob invited, Alice accepted) and Alice voided disputed invoice');

  // Reconnect after declined invitation (B <-> C)
  const connBC = (
    await asUser(db, BOB_ID, async () => {
      const r = await db.query<{ id: string }>(`
        insert into public.business_connections (requester_business_id, recipient_business_id, status, requested_by)
        values ('${BIZ_B}', '${BIZ_C}', 'pending', '${BOB_ID}')
        returning id;
      `);
      return r.rows[0].id;
    })
  );
  await asUser(db, CAROL_ID, () =>
    db.exec(`update public.business_connections set status = 'declined' where id = '${connBC}'`)
  );
  await asUser(db, BOB_ID, () =>
    db.exec(`update public.business_connections set status = 'pending', requested_by = '${BOB_ID}' where id = '${connBC}'`)
  );
  await expectFail('Bob cannot accept own re-sent invite after decline', () =>
    asUser(db, BOB_ID, () =>
      db.exec(`update public.business_connections set status = 'accepted' where id = '${connBC}'`)
    )
  );
  await asUser(db, CAROL_ID, () =>
    db.exec(`update public.business_connections set status = 'accepted' where id = '${connBC}'`)
  );
  console.log('  PASS: Declined invitation reconnected after mutual acceptance');

  // Revoke A<->B again before testing account deletion & blocked reconnect to deleted account
  await asUser(db, ALICE_ID, () =>
    db.exec(`update public.business_connections set status = 'revoked' where id = '${connAB}'`)
  );

  console.log('\n8. Testing account deletion preserves partner records (Item 6):');
  // Delete Alice's account (who created connAB, connAC, invAB, and owns BIZ_A & BIZ_D)
  await db.exec(`reset role; set request.jwt.claim.sub = ''; delete from auth.users where id = '${ALICE_ID}';`);

  const afterDel = await db.query<{
    owner_user_id: string | null;
    contact_email: string;
    address: string | null;
    owner_deleted_at: string | null;
  }>(`select owner_user_id, contact_email, address, owner_deleted_at from public.businesses where id = '${BIZ_A}'`);
  assert.equal(afterDel.rows[0].owner_user_id, null);
  assert.equal(afterDel.rows[0].address, null);
  assert.ok(afterDel.rows[0].owner_deleted_at);
  assert.match(afterDel.rows[0].contact_email, /@deleted\.invalid$/);

  // Cannot reconnect to a deleted business account
  await expectFail('Cannot reconnect to deleted business account', () =>
    asUser(db, BOB_ID, () =>
      db.exec(`update public.business_connections set status = 'pending', requested_by = '${BOB_ID}' where id = '${connAB}'`)
    )
  );

  // Carol's active connection A<->C must be auto-revoked on Alice's deletion
  const connACStatus = await db.query<{ status: string }>(`select status from public.business_connections where id = '${connAC}'`);
  assert.equal(connACStatus.rows[0].status, 'revoked');

  // Bob's shared invoice, comment, attachment, and audit log must ALL still exist
  const bobStillHas = await asUser(db, BOB_ID, async () => ({
    invoices: (await db.query<{ id: string; created_by: string | null }>(`select id, created_by from public.b2b_invoices where id = '${invAB}'`)).rows,
    comments: (await db.query(`select id from public.b2b_invoice_comments where invoice_id = '${invAB}'`)).rows.length,
    attachments: (await db.query(`select id from public.b2b_invoice_attachments where invoice_id = '${invAB}'`)).rows.length,
    partner: (await db.query<{ legal_name: string; owner_deleted: boolean }>(`select legal_name, owner_deleted from public.get_partner_businesses(array['${BIZ_A}'::uuid])`)).rows,
  }));
  assert.equal(bobStillHas.invoices.length, 1);
  assert.equal(bobStillHas.invoices[0].created_by, null);
  assert.equal(bobStillHas.comments, 1);
  assert.equal(bobStillHas.attachments, 1);
  assert.equal(bobStillHas.partner[0].owner_deleted, true);
  console.log('  PASS: Account deletion succeeded, scrubbed Alice PII, auto-revoked A<->C, blocked reconnect, and preserved Bob records');

  console.log('\nALL 3-ACCOUNT B2B SQL & RLS TESTS PASSED.');
}

main().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
