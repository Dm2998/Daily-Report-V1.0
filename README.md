# Daily Vending Report V1.0

A standalone mobile inspection and restock app. 28 machine IDs, 8 locations/categories, 37 products per machine. Includes temperature in Celsius (or N/A), glass-cleaned and inspection checkboxes, notes, date history, pending/restocked items, a consolidated packing list with optional quantities, actual PDF reports, copy, print, and backup/restore. No libraries, cloud database, API keys, or AI dependencies.

## Files
- docs/index.html: interface and navigation
- docs/style.css: responsive light/navy theme
- docs/app.js: machine and product inventory, localStorage and IndexedDB, report/PDF, restock lifecycle
- docs/.nojekyll: optional GitHub Pages marker
- test.cjs: dependency-free Node.js tests
- .gitignore: exclude private backups and reports

## Run locally (Windows)
Extract the ZIP. Open the daily-vending-project folder in VS Code. In the terminal:
    py -m http.server 5501 --directory docs

Open http://localhost:5501. macOS/Linux: use python3 instead of py. Stop with Ctrl+C. A separate port avoids interfering with your existing Collection Money local server.

## GitHub
Create a new empty repository named daily-vending-report on https://github.com/new. Use a private repository if available with your preferred host. Only commit application source. Never upload real inspection records, backups or PDFs. From the project root:
    git init
    git add docs README.md .gitignore test.cjs
    git commit -m "Initial Daily Vending Report"
    git branch -M main
    git remote add origin https://github.com/YOUR_USERNAME/daily-vending-report.git
    git push -u origin main
Replace YOUR_USERNAME. If Git asks, configure your identity and sign in using the credential manager. If GitHub already has a remote or commits, inspect git remote -v and git status before running these commands.

## Vercel
Open https://vercel.com/new and import the new GitHub repository. Set project name daily-vending-report, root directory docs, application preset Other. Leave build/install overrides off and output directory default (or . if necessary). No environment variables. Deploy, then use the production domain under Domains. Vercel Hobby is for personal/non-commercial use only; confirm hosting terms for workplace use. GitHub Pages is another possible static hosting provider (Settings > Pages > Deploy from branch > main > /docs), subject to its own terms.

## Notion
Copy the actual stable production URL. Paste into your private Notion page as a bookmark or link, open in normal Chrome/Safari rather than an embedded HTML preview. Use the same URL and browser every time. Do not publish actual records. Data lives in browser storage, not on Vercel/GitHub/Notion. PC and phone don't sync automatically. Backup and restore JSON privately if moving devices, URLs, or browsers. Use a device passcode and do not clear site data. Browser storage may be deleted by the browser/OS; keep regular external backups.

## Use
Machines > select ID > record temperature and glass cleaning > enter notes > mark inspection completed if appropriate > choose products that need refilling and optionally quantities. Save inspection & return saves without silently marking an incomplete inspection completed.
Restock > review pending tasks across dates > pack by product (cans and bottles counted separately) > mark refilled after returning. Unknown quantities remain separate. Reminders are visual in-app, not push notifications or background alarms.
Report > Prepare PDF > Download, Open, Share, or Print/Save PDF. Historical reports include daily inspection/restock activity plus a clearly labeled current outstanding queue, not a historical snapshot of that queue. PDF uses basic Latin text and 'deg C'; print retains displayed symbols.
History > review saved dates, back up, request browser persistence, or restore. Reset requires confirmation and only clears the selected day's inspection fields; restock tasks and other dates remain. There are no assumed safe machine temperature thresholds; follow workplace procedures.

## Update
    git add docs
    git commit -m "Update daily vending report"
    git push origin main
The existing production address should stay the same. Keep storage keys and schema compatible. Use one browser tab to edit at a time.

## Tests (optional)
Install Node.js and run:
    node test.cjs
For sample PDF files:
    node test.cjs --write-pdf
Tests cover data model, all IDs/products, localStorage recovery, restock quantities and rollover, task completion, and PDF structure. Physical mobile browser download/IndexedDB behavior must be checked after deployment.
