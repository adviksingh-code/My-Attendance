# Student Attendance Risk Predictor + Performance Support (Hack-Nova 2026, PS HN-02)

A copy of the attendance portal extended with marks, assignments and a rule-based performance estimate.
It uses its own storage keys (abp_hn_*), so it does not mix data with the course project site, even on the same github.io domain.

## Put your own Firebase database

1. Go to https://console.firebase.google.com and create a project.
2. Build > Realtime Database > Create database. Pick a region and start in test mode.
3. Open the Rules tab and publish:

   { "rules": { "abp": { ".read": true, ".write": true } } }

4. Copy the database URL from the Data tab (it looks like https://YOUR-PROJECT-default-rtdb.REGION.firebasedatabase.app).
5. Open index.html and paste it into line 6:

   <meta name="server-url" content="https://YOUR-PROJECT-default-rtdb.REGION.firebasedatabase.app">

6. Upload index.html, app.js and style.css to a new GitHub repository and turn on GitHub Pages.

With the content left empty, the site works in local mode: data stays in that browser only.

## First use
Open the site, create the admin account, then Settings > "Load sample students" to get demo students, attendance and marks.

## Performance model (documented, rule-based)
score = 40% attendance + 40% tests + 20% assignments. A part with no data is left out and the others are scaled up.
65 or more: On track. 50 to 64: Needs attention. Below 50: At risk.
This is an estimate from the data entered, not a guarantee. All data is sample data.

## Third-party components
Firebase Realtime Database (optional, REST API) and GitHub Pages hosting. No paid services, no libraries.

## Note
Prototype for a hackathon. Permissions are enforced in the browser and the Firebase rules are open for the abp path, so it is not meant for real student records.

## LPU Campus theme (animated)
- `lpu.css` adds the LPU skin (orange + charcoal, light and dark), the animated campus background, hover effects and the alignment fixes.
- `lpu.js` adds floating embers, parallax, tab-open animations, number count-up and button ripple. It only changes visuals, never data.
- Optional: put a real campus photo named `campus.jpg` next to `index.html` and it fades in behind the skyline.
- The server-url in `index.html` must be the DATABASE url (https://PROJECT-default-rtdb.REGION.firebasedatabase.app), not the console.firebase.google.com link.
