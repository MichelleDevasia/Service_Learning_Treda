# TREDA team setup for Windows

Use a coding assistant with local terminal and filesystem access. The maintainer
must first provision an individual restricted PostgreSQL login for an authorised
development dataset and a TREDA test account. For a new role, review table grants
and RLS policies, including access required for login and session writes. A
connection string alone does not grant application permissions. A developer
running local code can query everything granted to their database role directly.
Use anonymised data. Do not distribute an owner URI or a storage secret.

Use .env.team.example at the repository root and backend/.env.team.example as
templates for .env and backend/.env respectively. Only fill the assigned
connection details privately. The team launcher accepts SUPABASE_DATABASE_URL
and optional SUPABASE_DB_PASSWORD or a complete DATABASE_URL, which takes
priority. Use a single URL. Leave the storage secret empty.

## Copy this prompt into the coding assistant

Act as my TREDA setup assistant. Execute the following steps on my Windows
computer using PowerShell, checking each result. Do not simply give commands.
Keep my credentials private. Never print, upload, stage or commit environment
files, tokens, development emails or database contents. Never run migrations,
seeding, database resets, or a regular mail worker. Do not push or deploy.

1. Locate the existing checkout of https://github.com/MichelleDevasia/Service_Learning_Treda.git
   in the workspace. If absent, clone main into a new folder. If I supplied
   .env and backend/.env in the parent staging folder, copy those two files
   locally into the matching paths in the fresh checkout without overwriting
   existing files. Never clone over an existing folder or use git clean/reset.
   Verify the origin and use the directory containing package.json as the root.
2. Check Git, Node.js 22.12+ or a newer supported LTS, npm and Python 3.12.
   Install missing tools from official sources if permitted, using the normal
   system approval prompts. Check git status and fetch origin. For a clean
   main checkout, run git pull --ff-only origin main. On a feature branch or
   with local edits, preserve all work, report whether main has newer changes
   and avoid switching branches, merging or stashing without my agreement.
3. Confirm that .env and backend/.env are ignored and untracked. Check variable
   names and presence programmatically without displaying values. Use the
   .env.team.example templates for missing files. Ensure the frontend uses
   VITE_API_BASE_URL=http://localhost:8000. Never put a private key in VITE_.
   The backend needs my individual development connection. Leave the storage
   secret empty. Never use an administrator URL, production secrets or demo data.
4. From the root run npm.cmd ci on first setup or after package-lock.json changes.
   Create backend/.venv if missing with py -3.12 -m venv backend\.venv.
   Run backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt.
   Run backend\.venv\Scripts\python.exe backend\team_api.py --check.
   If it fails, stop before launching. Report only the missing variable names
   or a sanitised connectivity/permissions error. Ask me to obtain the individual
   account from Michelle and enter it privately in backend/.env.
5. Inspect listeners on ports 8000, 5173 and 5174. Reuse verified TREDA team
   processes only. Never terminate unrelated processes or silently switch ports.
   Start these three long-running processes separately from the repository root,
   in the background with hidden windows, and keep them running after setup.
   - backend\.venv\Scripts\python.exe backend\team_api.py
   - npm.cmd run dev:portal
   - npm.cmd run dev:admin
6. Wait for startup. Verify http://127.0.0.1:8000/health and the database-backed
   /api/v1/public/login-page using HTTP status only. Check http://localhost:5173
   and http://localhost:5174 and open both in the browser if allowed. Report
   main revision, status of each service, addresses, process IDs and how to stop
   only those processes. Leave sign-in to me with my assigned TREDA test account.
   Do not claim full application access from a health check.
7. Explain the limits. No external email or Google login credentials are supplied.
   Development email files may contain sensitive links and must stay private.
   The team launcher disables the live-class mail worker and file storage,
   including shared downloads, uploads and file-backed certificate operations.
   Avoid file and email workflows, real records and destructive operations.
   Accessible features depend on both database permissions and TREDA role.
   On subsequent runs repeat the safe main update and dependency checks.
