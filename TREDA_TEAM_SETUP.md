# TREDA shared development setup

Use this only on trusted development machines. Everyone using this workflow
receives the same three backend credentials privately from Michelle. There is
no separate Supabase project, account or password to create per teammate.
These credentials grant direct access outside the LMS. Anyone holding them
may be able to change shared records or retrieve private files. Removing
someone from GitHub does not revoke them. Rotate shared credentials when
access changes or a device is compromised.

## Before running the prompt

Clone https://github.com/MichelleDevasia/Service_Learning_Treda.git and open
the repository root in your local coding tool. Copy .env.team.example to
.env and backend/.env.team.example to backend/.env if the private files do
not already exist. The frontend template can stay blank for this launcher.
Fill in only the three backend placeholders privately. Use the PostgreSQL
direct or session pooler URI on port 5432, the raw database password and
the server storage secret. Quote values as needed for dotenv syntax.
Keep every credential out of chat, screenshots, tickets and Git.

## Master prompt to paste into your local coding tool

    Set up and run this existing TREDA checkout on Windows. Execute the
    steps below and verify the results. Preserve existing work and settings.

    1. Locate the Git root containing package.json and backend. Confirm
       origin belongs to MichelleDevasia/Service_Learning_Treda without
       printing embedded credentials. Check the branch and working tree.
       Verify .env and backend/.env exist, are ignored and are untracked.
       Never display their contents or include credentials in commands.
       If either file is tracked, stop and alert me privately.

    2. Fetch origin main. On a clean main branch with no local commits,
       update using git pull --ff-only origin main and confirm HEAD equals
       origin/main. If already current, continue. If a branch change,
       conflict or local work needs attention, stop and explain. Never
       reset, stash, overwrite, commit or push my work.

    3. Check Git, Node, npm and Python compatibility using the repository.
       Install missing tools with permission. Run npm.cmd ci from the root.
       Create backend/.venv using Python if absent. Use its Scripts/python.exe
       to install backend/requirements.txt with pip. Keep secrets out of
       installation output and do not change the tracked dependency files.

    4. From backend run .\.venv\Scripts\python.exe shared_api.py --check.
       This reads SUPABASE_DATABASE_URL, SUPABASE_DB_PASSWORD and
       SUPABASE_STORAGE_SECRET_KEY from backend/.env. Michelle supplies
       those three values privately. Do not request them in chat or
       provision individual credentials. The launcher builds the psycopg
       URL and identifies the storage project in memory. Check the reported
       revision against the repository migration head. Stop on mismatch
       or failed checks. Never migrate, seed, reset, upload or modify data
       during setup. Never fall back to demo data or local PostgreSQL.

    5. Create a reusable START_TREDA_LOCAL.cmd in the repository root.
       First exclude /START_TREDA_LOCAL.cmd via the local Git info/exclude
       file. Preserve any existing custom launcher. The script must use
       cd /d "%~dp0" and setlocal. Check ports 8000, 5173 and 5174 before
       starting. Reuse verified running TREDA services or report conflicts.
       Never terminate unrelated processes. Set VITE_PORTAL_URL to
       http://localhost:5173, VITE_ADMIN_URL to http://localhost:5174 and
       VITE_API_BASE_URL to http://localhost:8000 in the launcher process.
       Never copy a backend secret into Vite or the launcher.

    6. Have the script start .\.venv\Scripts\python.exe shared_api.py
       from backend in its own console. Wait up to 60 seconds for a
       successful http://127.0.0.1:8000/health response before starting
       npm.cmd run dev:portal and npm.cmd run dev:admin from the root
       in separate consoles. Use loopback only. Run the launcher now.
       Verify both portal URLs and the public login page API without
       printing response bodies. Report the checked revision, service
       status, URLs, restart instructions and any blockers. Confirm that
       Git still ignores local settings and the generated launcher.

## What runs locally

The shared launcher selects Supabase Storage even if an older backend
file specifies local storage. It disables FastAPI lifespan jobs to avoid
starting duplicate background workers. Email uses local development files.
Real email delivery, Google sign-in and scheduled background processing
are unavailable through this launcher. Use an authorized TREDA test login.
Regular portal actions can change shared data immediately. Coordinate
edits with teammates. Git pulls update application code separately.

The existing team_api.py remains available for restricted setups.
Use shared_api.py only for the shared development workflow above.
