# Noryva Auth & Branded Email Setup Checklist

## 1. Supabase Redirect URLs
Open **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL:** your live Vercel domain (e.g. `https://your-noryva-domain.vercel.app`)
- **Redirect URLs** (add all of these):
  - `https://your-noryva-domain.vercel.app/workspace`
  - `https://your-noryva-domain.vercel.app/login`
  - `https://your-noryva-domain.vercel.app/**`
  - `https://ais-dev-ownhfjtgjcwen4z3dupfsn-169880953102.europe-west2.run.app/workspace`
  - `https://ais-pre-ownhfjtgjcwen4z3dupfsn-169880953102.europe-west2.run.app/workspace`
  - `https://ais-dev-ownhfjtgjcwen4z3dupfsn-169880953102.europe-west2.run.app/login`
  - `https://ais-pre-ownhfjtgjcwen4z3dupfsn-169880953102.europe-west2.run.app/login`

## 2. Google Cloud Console Redirect URI
Open **Google Cloud Console → APIs & Services → Credentials → your OAuth 2.0 Web Client**:
- **Authorized redirect URIs** must include:
  - `https://abugnyzcygmqwdeoxfri.supabase.co/auth/v1/callback`
- **OAuth consent screen**: ensure your app name is `Noryva`, and if Publishing Status is **Testing**, add test emails (or click **Publish app**).

## 3. Supabase Email Branding & Custom SMTP
Open **Supabase Dashboard → Authentication → Notifications → Email**:
- **Confirm signup** template:
  - **Subject:** `Confirm your Noryva account`
  - **Body (HTML):** paste the contents of `docs/email-templates/confirm-signup.html`
  - Keep `{{ .Token }}` in the template so users receive the confirmation code.
- **Reset password** template:
  - **Subject:** `Reset your Noryva password`
  - **Body (HTML):** paste the contents of `docs/email-templates/reset-password.html`

To replace the default **"Supabase Auth"** sender name and avoid rate limits:
Open **Supabase Dashboard → Project Settings → Authentication → SMTP Settings**:
- Enable **Custom SMTP**
- Recommended providers: **Resend**, **Brevo**, or **Postmark**
- **Sender email:** e.g. `no-reply@yourdomain.com` (verified domain in your SMTP provider)
- **Sender name:** `Noryva`
- Enter Host, Port (`465` or `587`), Username, and Password/API key from your provider.

## 4. Email Confirmation Setting
Open **Supabase Dashboard → Authentication → Providers → Email**:
- Ensure **Confirm email** is turned **ON** (already verified `mailer_autoconfirm: false` on your live project).
