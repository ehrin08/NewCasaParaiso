# Email templates for Supabase

- **Date:** 2026-12-25
- **From:** [0003](../decisions/0003-foundation-and-sign-in-design.md), section 5. The rules there win. The wording here is proposed.
- **Where:** Supabase, Authentication > Email Templates. Set all of them for `casa-test`, and again for `casa-prod` at launch.

**No template may contain `ConfirmationURL`.** Supabase's default templates do, and that link acts as soon as anyone, or an email scanner, opens it.

Paste each subject and body exactly. The parts in double curly brackets are filled in by Supabase.

## 1. Confirm sign up

Subject:

```text
Confirm your email for Casa Paraiso
```

Body:

```html
<h2>Confirm your email</h2>
<p>Thank you for creating an account with Casa Paraiso Body and Wellness Spa.</p>
<p><a href="{{ .SiteURL }}/confirm-email#token={{ .Token }}">Confirm your email</a></p>
<p>You will be asked for the email and password you signed up with. The link works for 60 minutes.</p>
<p>If you did not create this account, you can ignore this message.</p>
```

## 2. Reset password

Subject:

```text
Set a new password for Casa Paraiso
```

Body:

```html
<h2>Set a new password</h2>
<p>Someone asked to reset the password of your Casa Paraiso Body and Wellness Spa account.</p>
<p><a href="{{ .SiteURL }}/reset-password#token_hash={{ .TokenHash }}">Set a new password</a></p>
<p>The link works once, for 60 minutes.</p>
<p>If you did not ask for this, you can ignore this message. Your password stays the same.</p>
```

## 3. Change email address

Subject:

```text
Email change request
```

Body:

```html
<p>Someone asked to use this address for a Casa Paraiso account. Email changes are not available this way. You can ignore this message.</p>
```

## 4. Magic link, and 5. Invite user

Use the same subject and body for both.

Subject:

```text
Casa Paraiso
```

Body:

```html
<p>This type of email is not in use. You can ignore this message.</p>
```

## Leave as it is

**Reauthentication.** Its code goes to the account's own address and only allows a password change.

## Check afterwards

Open every template again and confirm that none contains `ConfirmationURL`.
