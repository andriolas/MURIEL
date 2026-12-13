# Muriel's pet profile

A replacement for the discontinued RoamTag pet profile page.

- **index.html**: the public page a finder sees after scanning the tag. It pops up "This pet may be lost!" and asks to share their location with you.
- **edit.html**: owner login, reached from the ☰ menu. You and your co-owner can edit details, upload a photo, see locations finders shared, and turn on phone alerts.
- **config.js**: your Supabase settings.
- **supabase/setup.sql**: creates the database, security rules and photo storage. You run it once.
- **.github/workflows/keepalive.yml**: keeps the free Supabase project from pausing.

The site is hosted free on GitHub Pages. Logins and data use a free Supabase project.

---

## 1. Create the Supabase project

1. Sign up at **supabase.com** and click **New project**. Choose any name and region, and save the database password somewhere safe. The site doesn't use it.
2. Open **SQL Editor → New query**.
3. Paste in all of `supabase/setup.sql`. Near the bottom, change `YOUR-EMAIL@example.com` to the email you'll log in with. Then click **Run**. It should say "Success".

## 2. Set up logins

1. **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up". Only people you add can have accounts.
2. **Authentication → Users → Add user → Create new user**: enter your email and a strong password, and tick **Auto confirm user**.
3. For a co-owner, use **Invite user** with their email. Add the same email on the edit page under "Who can edit", or in `setup.sql` before you run it.

## 3. Connect the pages

1. In Supabase, go to **Project Settings → API Keys** (or **API**). Copy the **Project URL** and the **anon / publishable** key. Never use the secret or `service_role` key.
2. Paste both into `config.js`. They're safe to publish: the security rules only let the public read the profile and add a location.

## 4. Put it on GitHub Pages

1. Create a **public** repository on github.com. This one is `MURIEL`, in capitals, so the QR code can use QR's compact capitals-only mode (see step 8).
2. Click **uploading an existing file** and drag in everything in this folder: `index.html`, `edit.html`, `config.js`, `menu.js`, `styles.css`, plus the `.github` and `supabase` folders. Then click **Commit changes**.
   - The `.github` folder is hidden in Windows Explorer by default. Turn on View → Show → Hidden items, or add `.github/workflows/keepalive.yml` afterwards with **Add file → Create new file**.
3. Go to **Settings → Pages**, set Source to **Deploy from a branch**, set Branch to **main / (root)**, and click **Save**.
4. After about a minute, the page is live at `https://andriolas.github.io/MURIEL/`. The path is case-sensitive: `/muriel/` won't work.

## 5. Let password-reset and invite emails find the page

In Supabase, go to **Authentication → URL Configuration**:
- **Site URL**: `https://andriolas.github.io/MURIEL/edit.html`
- **Redirect URLs**: add the same address.

## 6. Turn on phone alerts (recommended)

1. Install the free **ntfy** app (iPhone or Android).
2. On your page, open ☰ → **Owner login** and log in. Under **Phone alerts**, tap **Generate**, then **Save alert topic**.
3. In the ntfy app, tap **+** and subscribe to that exact topic. Your co-owner can subscribe too.

Now, when a finder taps **Okay**, your phone gets a notification with a map link. Every shared location is also listed on the edit page.

### Email alerts (optional, no app needed)

Every owner on the **Who can edit** list gets an email from a dedicated Gmail address with a map link, the time and how accurate the location is. The email is sent once per shared location.

1. **Make the alert address.** Create a new Gmail account just for alerts, for example `muriel.location.alerts@gmail.com`. Turn on **2-Step Verification** (Google Account → Security).
2. **Make an app password.** In that account, go to Google Account → Security → **App passwords**. Create one called `Supabase`. Google shows a 16-character password. Copy it into the next step only. Don't put it in any file on this site.
3. **Add the secrets.** In Supabase, open **Edge Functions → Secrets** and add:
   - `GMAIL_USER`: the alert address
   - `GMAIL_APP_PASSWORD`: the app password (spaces don't matter)
4. **Deploy the function.** In Supabase, open **Edge Functions → Deploy a new function → Via Editor**.
   - Name it `email-alert`, exactly that.
   - Replace the sample code with everything in `supabase/functions/email-alert/index.ts`.
   - Click **Deploy**.
5. **Let the database call it.** Open the `email-alert` function's settings and turn **off** JWT verification (the switch may be called *Verify JWT* or *Enforce JWT verification*). Save.

   This is safe: the database only sends the location's id. The function looks up everything else itself, only emails the pet's owners, and never sends the same location twice.
6. **Connect it.** In the **SQL Editor**, run `supabase/email-alerts.sql`.
7. **Show the contact card.** In `config.js`, set `alertEmail` to the alert address and upload the change. The owner page then shows **Save "Muriel Found Alert" to contacts**.

   On iPhone, save the contact, then open any alert email, tap the sender and choose **Add to VIP**. To let alerts through Focus, add the contact under Settings → Focus → *your Focus* → People.
8. **Test it.** Scan the tag, tap **Okay**, and check that the email arrives.

   If it doesn't, open **Edge Functions → email-alert → Logs** in Supabase. "Email not set up" means a secret is missing. "Sending failed" usually means the app password is wrong.

If you use the Supabase command line instead of the dashboard, deploy with:
`supabase functions deploy email-alert --no-verify-jwt --project-ref tkffcaolyaactakdbvmv`

## 7. Keep it running

- **Keep-alive**: free Supabase projects pause after about a week without activity. The included GitHub job pings the database every 3 days. Check it under **Actions** in your repository, where you can also click **Run workflow** to test it. GitHub turns off scheduled jobs in repositories with no changes for 60 days and emails you first. Click the link in that email, or make any small edit, to keep it on.
- **Backup contact**: `backupName` and `backupPhone` in `config.js` appear if the profile can't load. A finder can always reach you.
- **Test it** every so often: scan the tag with your phone, tap **Okay**, and check the alert arrives.

## 8. The QR code

The QR code encodes `https://andriolas.github.io/MURIEL/`: 29×29 squares at damage-protection level M (about 15% of the code can be damaged and it still scans), with the standard 4-square white border. The path is case-sensitive, so keep `MURIEL` in capitals.

The codes come straight from the standard Python `qrcode` library and are never redrawn or edited. Redrawn copies made phone camera apps treat the code as text. Tag files:
- `muriel-uv-face.svg` / `.png`: the library's code on its white square, centered in a 28 mm black circle (white square is 19 mm). `muriel-uv-face-preview.png` is for test-scanning on screen.
- `muriel-uv-face-inverted.svg` / `.png` (**final design**): white code on black, like the original RoamTag, with "MURIEL" at the top and "SCAN TO HELP" at the bottom. The text sits outside the code's border, and in the SVG it's converted to shapes so the print shop doesn't need the font. The library draws the colors itself. `muriel-uv-face-inverted-preview.png` is for test-scanning on screen. It scanned on both an iPhone 12 and an Android phone camera.
- `muriel-qr.svg` / `.png`: the plain library code, for engraving or general use. If you ever buy a domain, add it under **Settings → Pages → Custom domain** and use that for the QR code instead. Then you can move hosts later without reprinting.

---

### Editing the look in VS Code

The layout is in `index.html`, and colors and spacing are in `styles.css`. The color variables at the top, such as `--navy`, change the whole theme. To preview locally, run `python -m http.server` in this folder and open http://localhost:8000. Opening the file directly won't load the styles.
