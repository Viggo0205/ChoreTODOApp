# Chore Sync

A lightweight roommate chore tracker built with vanilla HTML/CSS/JavaScript and Supabase for shared cloud sync.

## Features

- Shared sync across devices using Supabase
- Manage two roommate names
- Add chores with assignee, priority, notes, and due date
- Track status: To Do, Doing, Done
- Filter by status, assignee, and text search
- Live dashboard stats

## Supabase Setup

1. Create a Supabase project.
2. Open SQL Editor in Supabase and run [supabase/schema.sql](supabase/schema.sql).
3. Open [config.js](config.js) and set:
	- `SUPABASE_URL`
	- `SUPABASE_ANON_KEY`
	- `HOUSEHOLD_ID` (same value on both devices)

`schema.sql` is demo mode (easy start, permissive anon access).

For production-grade security, use [supabase/schema.secure.sql](supabase/schema.secure.sql) with Supabase Auth and household membership rules.

## Run

### Option 1: dotnet run

1. In this folder run `dotnet run`
2. Open `http://localhost:5000`

### Option 2: Static host (GitHub Pages)

1. Push this repo to GitHub.
2. In repository settings, enable Pages with source set to GitHub Actions.
3. Add repository secrets:
	- `SUPABASE_URL`
	- `SUPABASE_ANON_KEY`
	- `HOUSEHOLD_ID`
4. Push to `main` and let [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml) deploy.

The workflow generates `config.js` at deploy time so you do not have to commit production values.

Use [config.example.js](config.example.js) as your local template.

## Notes

- Keep [config.js](config.js) local. It is ignored by [.gitignore](.gitignore).
- Never use Supabase service-role keys in frontend code.
