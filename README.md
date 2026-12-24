 https://adviksingh-code.github.io/My-Attendance/
# LPU Attendance Risk Predictor

A web portal that catches low attendance **early**, while there is still time to fix it. It reads class records, works out every student's percentage, and shows exactly how many classes they must attend to get back above the limit. Admin, faculty and students all work on the same live data.

Built for **Hack-Nova 2026** by **Advik Singh Parmar**, B.Tech CSE, Lovely Professional University.

**Live demo:** https://adviksingh-code.github.io/My-Attendance/

---

## The problem

Students usually find out that their attendance is short only near the exams, when it is too late. Teachers cannot track every student by hand. And attendance alone does not show the full picture, because a student can attend and still be weak in tests and assignments.

## The solution

One portal that turns plain attendance and marks data into an early warning and a clear action for every student.

## Features

### Early warning and planning
- **Risk levels** for every student: Safe, Watch or High risk (limit is 75% by default and can be changed in Settings).
- **Classes needed:** exactly how many classes in a row a student must attend to get back above the limit.
- **Bunk calculator:** how many classes can still be missed safely.
- **Forecast to semester end** based on the recent pace, and a **goal setting** tool.
- **Sudden drop** detection (3 classes missed in a row) and a printable **shortage notice**.
- **Performance estimate:** 40% attendance + 40% tests + 20% assignments (an estimate to support students, not a guarantee).

### Taking attendance (faculty)
- **Live class code:** a 4-digit code that changes every 30 seconds, with a QR code that is drawn inside the portal, so it needs no internet.
- **In-app QR scanner** for students, or they can type the code.
- **Location check:** only students inside the class area (50, 100 or 200 m) can mark themselves present. The student's location is read once and is not stored.
- **Same-phone check:** one phone cannot mark two different students for the same class.
- **Live join list:** the teacher sees who joined, when and how far away, and can mark extra names absent. Closing the class marks everyone else absent.
- Manual marking and CSV import, with medical and duty leave counted as present.
- **Leave requests** with approval. Approved leave is filled in automatically when the teacher marks that day.

### Timetable
- Teachers add weekly slots for each subject. Students see **today's classes** and can add their timetable to their phone calendar (.ics file).
- **Clash check:** a room that is already occupied, a teacher who is already teaching, or a subject already booked at that time cannot be saved again.

### Admin tools
- Manage students, faculty, programs and subjects.
- **Faculty by program** and **faculty for each subject:** only faculty of the same program can be assigned to a subject.
- **Program overview:** overall attendance of the chosen program, then subject-wise.
- Analytics: subject-wise attendance, weekly trend and weekly summary.
- Clean **print reports** (students and performance) with names and numbers, CSV export and import, backup and restore, and an activity log.
- The admin does not mark attendance. Only faculty do.

### For students
- Own dashboard with per-subject attendance, forecast, goal, streaks and badges, and a rule-based assistant ("How many classes can I miss?").
- Alerts and ready-made WhatsApp or email messages for students below the limit.

### Experience
- **Hindi and English** (button on the sign-in page and bottom right).
- 8 colour themes, light and dark mode, an animated LPU campus background, and a **guided tour** for each role.
- Show or hide password buttons, a responsive layout for phones, and an installable app (PWA) with an offline shell.

## Roles

| Role | What they can do |
|---|---|
| **Admin** | Set up programs, subjects, faculty and students. View reports, analytics and alerts. Approve faculty. Manage timetable and leave. |
| **Faculty** | Mark attendance (live code, manual, CSV) for their own subjects. See their students. Approve leave. Set the timetable. |
| **Student** | See own attendance, risk, forecast and performance. Join live classes. Apply for leave. See today's classes. |

Students sign in with their 8-digit registration number. Faculty accounts need admin approval.

## Tech stack

- Plain **HTML, CSS and JavaScript**. No frameworks and no build step.
- **Firebase Realtime Database** (REST API) for live sharing of data between phones.
- Hosted on **GitHub Pages**.
- Without a server the portal still works in **local mode**, and data stays in that browser.

## Project structure

```
index.html            page and sign-in screens
app.js                core app: data, login, students, attendance, alerts, settings
style.css             base styles and colour themes
lpu.css, lpu.js       LPU campus theme, animations, hover effects, watermark
extras.js, extras.css live class code, location check, QR scanner, leave, print reports
more.js, more.css     analytics, timetable, streaks, Hindi/English, guided tour, program views
requiredcontact.js    makes email and WhatsApp number compulsory for student sign-up
sw.js, manifest.json  installable app and offline shell
icon-*.png            app icons
campus.jpg            optional background photo (shown faintly behind the portal)
```

## Setup

1. **Fork or download** this repository.
2. **Create a Firebase project** and add a **Realtime Database** (choose a region near you, for example Singapore).
3. In the database **Rules** tab, publish the rules below.
4. Copy the database URL (it ends with `firebasedatabase.app`) and paste it into the `server-url` line at the top of `index.html`:
   ```html
   <meta name="server-url" content="https://YOUR-PROJECT-default-rtdb.REGION.firebasedatabase.app">
   ```
   Use the **database URL**, not the Firebase console link.
5. Turn on **GitHub Pages** (Settings, Pages, deploy from the main branch).
6. Open the site. The first visit asks you to create the **admin account**. Tick "Add sample students and attendance" for a demo.

Rules for a demo:

```json
{ "rules": { "abp": { ".read": true, ".write": true } } }
```

## Quick demo (about 3 minutes)

1. Sign in as **admin**. Show the dashboard: who is at high risk, the forecast, and subject-wise attendance.
2. Open **Students**, choose a program, and show its overall attendance and subject-wise attendance. Press **Print report**.
3. Sign in as **faculty** and start a **live class code**. Show the QR.
4. On a second phone, sign in as a **student** and scan or type the code. The teacher's list updates with the time and distance.
5. Show the student's forecast, **Today's classes** and the **Hindi** button.
6. Press **Guided tour** to walk through the rest.

## Limitations

- This is a **prototype**. Sign-in is checked in the browser and the database rules above are open, so it is **not ready for real student records**. The next step is Firebase Authentication and strict database rules.
- The location check can be fooled by fake-GPS apps, and indoor GPS can be off by tens of metres. Together with the rotating code and the teacher's live list it makes proxy attendance much harder, but not impossible.
- Percentages, forecasts and performance scores are estimates to help with support, not guaranteed results.
- The in-app QR scanner needs camera permission. On browsers without built-in QR detection it loads a small decoder from the internet.

## Future scope

- Firebase Authentication and server-side rules and checks.
- Real email and WhatsApp alerts, and notifications for parents.
- Subject-wise and faculty-wise analytics for management.
- Timetable import and electives or sections.

## Author

**Advik Singh Parmar**
B.Tech Computer Science and Engineering, Lovely Professional University
Interests: cyber security, networking, web security and cloud.

**Advik Singh Parmar**
B.Tech Computer Science and Engineering, Lovely Professional University
Interests: cyber security, networking, web security and cloud.
