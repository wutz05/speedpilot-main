#!/usr/bin/env node
/**
 * SpeedPilot Leaderboard Test-User Seeder
 *
 * Erstellt Mock-User für Friends, Local und Country Leaderboard-Tests.
 *
 * Usage:
 *   SUPABASE_SERVICE_ROLE_KEY=<key> node scripts/seed-leaderboard-users.js <YOUR_USER_UUID>
 *
 * Was das Script macht:
 *   - Liest dein Profil (city + country) aus Supabase
 *   - Erstellt 8 Mock-User in auth.users + profiles + trips
 *   - Fügt 3 davon als Freunde hinzu
 *   - Löscht vorherige Mock-User bei erneutem Ausführen (idempotent)
 */

const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://irwelmjsrrhygikfcjtw.supabase.co';
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const MY_USER_UUID = process.argv[2];

if (!SERVICE_ROLE_KEY) {
  console.error('❌  Missing SUPABASE_SERVICE_ROLE_KEY');
  console.error('   export SUPABASE_SERVICE_ROLE_KEY=eyJ...');
  process.exit(1);
}
if (!MY_USER_UUID || !MY_USER_UUID.match(/^[0-9a-f-]{36}$/i)) {
  console.error('❌  Missing or invalid USER_UUID');
  console.error('   node scripts/seed-leaderboard-users.js <UUID>');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function rand(min, max) {
  return Math.round((Math.random() * (max - min) + min) * 10) / 10;
}

const MOCK_EMAIL_TAG = '+speedpilot_mock_leaderboard@';

// ── Mock user definitions ─────────────────────────────────────────────────────
// Built dynamically after reading the real user's profile.

function buildMockUsers(myCity, myCountry) {
  return [
    // ── Friends (same city, same country, are friends with you) ───────────────
    {
      tag: 'friend_local_1',
      username: 'MaxBurner',
      city: myCity,
      country: myCountry,
      isFriend: true,
      trips: [
        { maxSpeed: 278, accel0: 3.8, accel100: 8.4, label: 'friend fast run' },
        { maxSpeed: 241, accel0: 4.5, accel100: 10.2, label: 'friend normal run' },
      ],
    },
    {
      tag: 'friend_local_2',
      username: 'LenaSpeed',
      city: myCity,
      country: myCountry,
      isFriend: true,
      trips: [
        { maxSpeed: 255, accel0: 4.1, accel100: 9.3, label: 'friend fast run' },
      ],
    },
    {
      tag: 'friend_foreign',
      username: 'TomRacer',
      city: 'Vienna',
      country: 'Austria',
      isFriend: true,
      trips: [
        { maxSpeed: 298, accel0: 3.5, accel100: 7.8, label: 'foreign friend fast' },
      ],
    },

    // ── Local only (same city, NOT friends) ───────────────────────────────────
    {
      tag: 'local_1',
      username: 'PilotK9',
      city: myCity,
      country: myCountry,
      isFriend: false,
      trips: [
        { maxSpeed: 302, accel0: 3.3, accel100: 7.2, label: 'local #1 run' },
        { maxSpeed: 265, accel0: 3.9, accel100: 8.9, label: 'local #1 slow' },
      ],
    },
    {
      tag: 'local_2',
      username: 'FahrProfi',
      city: myCity,
      country: myCountry,
      isFriend: false,
      trips: [
        { maxSpeed: 233, accel0: 4.8, accel100: 11.0, label: 'local #2 run' },
      ],
    },

    // ── Country only (different city, same country, NOT friends) ──────────────
    {
      tag: 'country_1',
      username: 'AutoHans',
      city: myCity === 'Berlin' ? 'Munich' : 'Berlin',
      country: myCountry,
      isFriend: false,
      trips: [
        { maxSpeed: 315, accel0: 3.1, accel100: 6.9, label: 'country #1 run' },
      ],
    },
    {
      tag: 'country_2',
      username: 'VroomVroom',
      city: myCity === 'Hamburg' ? 'Cologne' : 'Hamburg',
      country: myCountry,
      isFriend: false,
      trips: [
        { maxSpeed: 287, accel0: 3.6, accel100: 8.1, label: 'country #2 run' },
      ],
    },

    // ── Foreign (different country — should NOT appear in any local/country scope) ──
    {
      tag: 'foreign_1',
      username: 'SpeedoFR',
      city: 'Paris',
      country: 'France',
      isFriend: false,
      trips: [
        { maxSpeed: 320, accel0: 2.9, accel100: 6.5, label: 'foreign run' },
      ],
    },
  ];
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  console.log('\n🏎  SpeedPilot Leaderboard User Seeder');
  console.log(`   Your UUID: ${MY_USER_UUID}\n`);

  // ── 1. Read current user's profile ─────────────────────────────────────────
  const { data: myProfile, error: profileErr } = await supabase
    .from('profiles')
    .select('username, city, country')
    .eq('id', MY_USER_UUID)
    .single();

  if (profileErr || !myProfile) {
    console.error('❌  Could not read your profile:', profileErr?.message);
    console.error('   Make sure you are logged in and your profile exists.');
    process.exit(1);
  }

  const myCity    = myProfile.city    ?? 'Hannover';
  const myCountry = myProfile.country ?? 'Germany';

  console.log(`   Your profile: ${myProfile.username}`);
  console.log(`   City:    ${myCity}`);
  console.log(`   Country: ${myCountry}\n`);

  const mockUsers = buildMockUsers(myCity, myCountry);

  // ── 2. Clean up previous mock users ────────────────────────────────────────
  console.log('🧹  Cleaning up previous mock users…');

  // Find existing mock users by email tag
  const { data: existingUsers } = await supabase.auth.admin.listUsers({ perPage: 200 });
  const prevMockUsers = (existingUsers?.users ?? []).filter(u =>
    u.email?.includes(MOCK_EMAIL_TAG.replace('@', ''))
  );

  for (const u of prevMockUsers) {
    // Remove friendships
    await supabase.from('friendships').delete()
      .or(`user_id.eq.${MY_USER_UUID},friend_id.eq.${MY_USER_UUID}`)
      .or(`user_id.eq.${u.id},friend_id.eq.${u.id}`);
    // trips + coordinates cascade delete via FK
    await supabase.from('trips').delete().eq('user_id', u.id);
    await supabase.from('profiles').delete().eq('id', u.id);
    await supabase.auth.admin.deleteUser(u.id);
    process.stdout.write('.');
  }
  if (prevMockUsers.length > 0) console.log(` removed ${prevMockUsers.length} users`);
  else console.log('   Nothing to clean up.');

  // ── 3. Create mock users ────────────────────────────────────────────────────
  console.log('\n👥  Creating mock users…\n');

  const NOW = Date.now();
  const DAY = 86_400_000;
  const createdIds: string[] = [];

  for (const mock of mockUsers) {
    const email = `speedpilot_mock_${mock.tag}${MOCK_EMAIL_TAG}example.com`;

    // Create auth user
    const { data: authData, error: authErr } = await supabase.auth.admin.createUser({
      email,
      password: 'speedpilot_mock_password_123',
      email_confirm: true,
    });

    if (authErr || !authData?.user) {
      console.error(`   ❌ Auth user ${mock.username}: ${authErr?.message}`);
      continue;
    }

    const uid = authData.user.id;

    // Create profile
    const { error: profErr } = await supabase.from('profiles').upsert({
      id: uid,
      username: mock.username,
      city: mock.city,
      country: mock.country,
      avatar_url: null,
      car_make: null,
      car_model: null,
      car_year: null,
      onboarding_completed: true,
    });

    if (profErr) {
      console.error(`   ❌ Profile ${mock.username}: ${profErr.message}`);
      continue;
    }

    // Create trips
    let tripCount = 0;
    for (const t of mock.trips) {
      const tripId = crypto.randomUUID ? crypto.randomUUID() :
        'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
          const r = Math.random() * 16 | 0;
          return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
        });

      const duration = rand(35, 90) * 60;
      const endTs = NOW - rand(1, 20) * DAY;

      const { error: tripErr } = await supabase.from('trips').insert({
        id: tripId,
        user_id: uid,
        trip_type: 'normal',
        start_time: endTs - duration * 1000,
        end_time: endTs,
        duration,
        distance: rand(80, 300),
        max_speed: t.maxSpeed,
        avg_speed: rand(130, 200),
        score: rand(100, 200),
        start_location: mock.city,
        end_location: 'Autobahn',
        acceleration_0_100: t.accel0,
        acceleration_100_200: t.accel100,
      });

      if (!tripErr) tripCount++;
    }

    // Add friendship if needed
    if (mock.isFriend) {
      await supabase.from('friendships').insert({
        user_id: MY_USER_UUID,
        friend_id: uid,
      });
    }

    const scopeLabel = mock.isFriend
      ? `friend + ${mock.city === myCity ? 'local' : 'foreign'}`
      : mock.country === myCountry
        ? mock.city === myCity ? 'local + country' : 'country only'
        : 'foreign (hidden)';

    console.log(`   ✅ ${mock.username.padEnd(14)} | ${mock.city.padEnd(12)} | ${mock.country.padEnd(10)} | ${tripCount} trips | ${scopeLabel}`);
    createdIds.push(uid);
  }

  // ── 4. Summary ─────────────────────────────────────────────────────────────
  console.log(`\n🎉  Done! Created ${createdIds.length} mock users.\n`);
  console.log('   Expected leaderboard results:');
  console.log(`   • Friends  → 3 users (MaxBurner, LenaSpeed, TomRacer + yourself)`);
  console.log(`   • Local    → users in "${myCity}" (MaxBurner, LenaSpeed, PilotK9, FahrProfi + yourself)`);
  console.log(`   • Country  → all in "${myCountry}" (all except SpeedoFR + yourself)`);
  console.log('\n   Reload the app to test.\n');
}

main().catch(e => { console.error(e); process.exit(1); });
