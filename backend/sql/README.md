# Database files

`baseline.sql` is a **reconstruction** of the tables that were never saved in this repository. Every line marked
`GUESS` needs checking against the live database. The other files are the changes made since, one per feature.

## Build a new local database

Needs PostgreSQL with PostGIS. From the repository's main folder:

```
createdb -U postgres conflict_map
psql -U postgres -d conflict_map -f backend/sql/setup.sql
```

Then, in `backend/`, with the `DB_*` settings of `.env` pointing to this local database:

```
npm install
npm run create-admin -- <username> <password>
npm run import:borders
npm run import:fire-borders
npm run import:alert-areas
npm run import:land
```

The `countries` table starts empty, and bases, sides and weapons need it. Add the countries you need
**before** `import:borders`, which skips any country that is not in the table:

```sql
INSERT INTO countries (code, name_en, name_ar) VALUES ('YE', 'Yemen', 'اليمن');
```

`setup.sql` is for a new, empty database only. On a database that already has the tables it stops and changes nothing.

## Replace the guesses with the real structure

This reads the live database and changes nothing. `--schema-only` leaves out all rows: no events, no accounts, no passwords.

```
pg_dump --schema-only --no-owner --no-privileges -h <host> -p <port> -U <user> -d <database> -f live-schema.sql
```

It asks for the password: don't write it in the command. `pg_dump` must be the same version as the server or newer.
