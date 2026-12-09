E-APPROVAL DEMONSTRATOR — GITHUB PAGES

WHAT IS INCLUDED
- index.html: dashboard
- new-request.html: create a request
- request.html: workflow, approve/decline actions and audit trail
- outbox.html: simulated email outbox
- certificate.html: completion record with print/save as PDF
- styles.css and app.js: design and browser-side behaviour

PUBLISH ON GITHUB PAGES
1. Download and unzip this folder.
2. Open your GitHub repository: cis6501-e-approval
3. Click Add file > Upload files.
4. Upload ALL files from this folder (not the folder itself). Ensure index.html is in the repository root.
5. Commit changes to the main branch.
6. Open Settings > Pages. Select Deploy from a branch, branch main, folder /(root), then Save.
7. Wait for the Pages build, then open:
   https://akash65-commits.github.io/cis6501-e-approval/

IMPORTANT LIMITATIONS
This is a static frontend demonstrator. Data is stored in localStorage in the current browser.
- It does not send real emails.
- It does not upload or retain PDF documents; it records the selected filename.
- The outbox is simulated.
- Access codes and links are demonstration data, not secure authentication.
- It does not prove legal identity or provide legally certified signatures.
- Different users/devices do not share data.
- Clearing browser data may remove demo requests.

For your university report, describe it as a front-end feasibility demonstrator, not a deployed production approval system.

TEST SUGGESTION
Create a request with:
1, Alice Supervisor, alice@example.com
2, Bob Dean, bob@example.com
2, Carol Registrar, carol@example.com
Approve Stage 1, then approve both Stage 2 reviewers. Check that the workflow completes and the certificate becomes available.
