import pg from 'pg'

export function database() {
  const url = new URL(process.env.DATABASE_URL)
  // Keep peer verification and SCRAM channel binding on for Neon.
  url.searchParams.set('sslmode', 'verify-full')
  const pool = new pg.Pool({
    connectionString: url.toString(), enableChannelBinding: true,
    max: 5, connectionTimeoutMillis: 12000, statement_timeout: 12000,
    idleTimeoutMillis: 300000, keepAlive: true
  })
  pool.on('error', error => console.error('Database connection interrupted', error.code))
  return pool
}

const starters = [
  ['Idli', 30, 'Tiffins'], ['Plain Dosa', 40, 'Dosas'], ['Medu Vada', 35, 'Tiffins'], ['Poori', 45, 'Tiffins'],
  ['Masala Dosa', 50, 'Dosas'], ['Mysore Bonda', 40, 'Tiffins'], ['Upma', 30, 'Tiffins'], ['Onion Uttapam', 55, 'Dosas'],
  ['Pongal', 40, 'Tiffins'], ['Lemon Rice', 45, 'Rice'], ['Curd Rice', 40, 'Rice'], ['Tomato Rice', 45, 'Rice'],
  ['Rava Dosa', 55, 'Dosas'], ['Pesarattu', 50, 'Dosas'], ['Filter Coffee', 20, 'Beverages'], ['Tea', 15, 'Beverages']
]

export async function initialize(pool) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock(92773521)')
    await client.query(`
      CREATE SCHEMA IF NOT EXISTS vinayaka_tifins;
      CREATE TABLE IF NOT EXISTS vinayaka_tifins.items (
        id serial PRIMARY KEY, name varchar(60) NOT NULL, price integer NOT NULL CHECK(price BETWEEN 1 AND 9999999),
        category text NOT NULL, photo integer, active boolean NOT NULL DEFAULT true
      );
      ALTER TABLE vinayaka_tifins.items
        ADD COLUMN IF NOT EXISTS full_pieces integer,
        ADD COLUMN IF NOT EXISTS half_pieces integer,
        ADD COLUMN IF NOT EXISTS half_price integer,
        ADD COLUMN IF NOT EXISTS image_key text,
        ADD COLUMN IF NOT EXISTS image_data bytea,
        ADD COLUMN IF NOT EXISTS available boolean NOT NULL DEFAULT true;
      CREATE UNIQUE INDEX IF NOT EXISTS unique_active_name ON vinayaka_tifins.items(lower(name)) WHERE active;
      CREATE TABLE IF NOT EXISTS vinayaka_tifins.bills (
        id serial PRIMARY KEY, token uuid UNIQUE NOT NULL, created timestamptz NOT NULL DEFAULT now(),
        lines jsonb NOT NULL, total bigint NOT NULL CONSTRAINT bills_total_nonnegative CHECK(total >= 0),
        payment text NOT NULL CHECK(payment IN ('Cash','UPI'))
      );
      ALTER TABLE vinayaka_tifins.bills ADD COLUMN IF NOT EXISTS discount jsonb;
      CREATE INDEX IF NOT EXISTS bill_dates ON vinayaka_tifins.bills(created);
      CREATE TABLE IF NOT EXISTS vinayaka_tifins.expenses (
        id serial PRIMARY KEY, token uuid UNIQUE NOT NULL, day date NOT NULL,
        description varchar(100) NOT NULL, amount bigint NOT NULL CHECK(amount > 0),
        active boolean NOT NULL DEFAULT true, created timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS expense_dates ON vinayaka_tifins.expenses(day) WHERE active;
      CREATE TABLE IF NOT EXISTS vinayaka_tifins.app_state (
        key text PRIMARY KEY, value boolean NOT NULL
      );
      INSERT INTO vinayaka_tifins.app_state(key,value)
        SELECT 'starter_menu_seeded', EXISTS(SELECT 1 FROM vinayaka_tifins.items)
        ON CONFLICT (key) DO NOTHING;
      DO $migration$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='vinayaka_tifins.bills'::regclass
                   AND conname='bills_total_check' AND pg_get_constraintdef(oid)='CHECK ((total > 0))') THEN
          ALTER TABLE vinayaka_tifins.bills DROP CONSTRAINT bills_total_check,
            ADD CONSTRAINT bills_total_nonnegative CHECK(total >= 0);
        END IF;
      END; $migration$;
    `)
    await client.query(`
      INSERT INTO vinayaka_tifins.items (name, price, category, photo)
      SELECT entry->>0, (entry->>1)::integer * 100, entry->>2, n
      FROM jsonb_array_elements($1) WITH ORDINALITY AS t(entry,n)
      WHERE NOT (SELECT value FROM vinayaka_tifins.app_state WHERE key='starter_menu_seeded')
        AND NOT EXISTS (SELECT FROM vinayaka_tifins.items)
      ORDER BY n
    `, [JSON.stringify(starters)])
    await client.query("UPDATE vinayaka_tifins.app_state SET value=true WHERE key='starter_menu_seeded'")
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
