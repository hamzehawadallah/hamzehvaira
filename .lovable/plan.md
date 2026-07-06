# Activities become the unit of assessment

Activities replace organizations as the owner of assessment links, attempts, and aggregate reports. Every attempt belongs to exactly one activity. Organizations group activities; a "Public" pseudo-org covers activities with no specific organization.

## Concepts

- **Activity**: name + (organization | Public) + assessment version + participants + status. Owns the invite link and all attempts taken under it.
- **Organization**: a container for activities. A single org can have many activities. No assessments are sent at the org level anymore.
- **Public activity**: `organization_id IS NULL`. Used for open links not tied to a client org.
- **Duplicate rule** (per earlier clarification): the "already submitted, retake?" prompt fires only when the same email already has a `completed` attempt **within the same activity**. Attempts in other activities are invisible to this check.

## Data model

New tables (migration):

1. `assessment_activities`
   - `name text not null`
   - `organization_id uuid null references organizations(id) on delete cascade` (null = Public)
   - `version_id uuid not null references assessment_versions(id)`
   - `status text not null default 'active'` (active | closed)
   - `created_by uuid`, timestamps
   - Unique partial indexes so the name is unique inside a scope:
     - `unique (organization_id, lower(name)) where organization_id is not null`
     - `unique (lower(name)) where organization_id is null`

2. `activity_participants`
   - `activity_id uuid not null references assessment_activities(id) on delete cascade`
   - `email text not null` (lowercased), `name text`
   - `invite_token text not null unique`
   - `invited_at`, `last_emailed_at`
   - `unique (activity_id, email)`

Existing tables:

3. `assessment_attempts`
   - Add `activity_id uuid references assessment_activities(id) on delete set null`
   - Index `(activity_id, lower(respondent_email))`
   - `organization_id` stays for now (derived from the activity at insert time) so existing org-level queries keep working until they are migrated.

## One-time data migration: "Test 1"

In the same migration, for every organization that already has at least one attempt:

1. Create an `assessment_activities` row named `Test 1`, `organization_id` = that org, `version_id` = the org's current `version_id` (fall back to the most recent active version), `status = 'active'`.
2. `UPDATE assessment_attempts SET activity_id = <new> WHERE organization_id = <org> AND activity_id IS NULL`.

For attempts with `organization_id IS NULL`:
- Create one Public activity named `Test 1` with `version_id` = current active version.
- Backfill those attempts to it.

Existing `organization_invitations` rows are left untouched (legacy) but the org-level invite UI is removed (see below).

## Server-side changes

New `src/lib/activities.functions.ts`:
- `listActivities({ organizationId? | 'public' | 'all' })` — counts of participants / in-progress / completed.
- `getActivity({ id })` — activity + participants with their attempt status + report token.
- `createActivity({ name, organizationId|null, versionId, participants })` — inserts activity, participants with `invite_token`, sends invite emails.
- `addParticipants`, `removeParticipant`, `resendInvite`, `closeActivity`, `reopenActivity`.
- Anon: `resolveInvite({ token })` → `{ activity, participant, duplicate, previousAttempt? }` where `duplicate` is computed only from `assessment_attempts` rows with the **same `activity_id`** and `status = 'completed'`.
- Anon: `beginActivityAttempt({ token, resubmit? })` — reuses in-progress attempt for `(activity_id, email)` if any, else creates a fresh attempt with `activity_id` set; never touches attempts from other activities.

`src/lib/assessment.functions.ts`:
- `beginAttempt` accepts optional `activityId`; persisted on the attempt; the finalize email link is unchanged.

`src/lib/organizations.functions.ts`:
- Remove `inviteToOrganization` / `revokeInvitation` from the UI surface (functions can stay but become unused).
- `getOrganization` returns the list of activities for the org instead of the invitations table; the "members/respondents" section is replaced by a per-activity breakdown.
- Member count on the org list = distinct respondent emails across all activities of that org (current behaviour, unchanged).

`src/lib/org-aggregate.functions.ts`:
- Switch from "aggregate for organization X" to "aggregate for activity Y". New entry `getActivityAggregate({ activityId })`. Org-level aggregate is removed from the UI; can stay as a thin wrapper that unions all activities of an org if we ever need it.

## UI / routes

New:
- `src/routes/_authenticated/admin/activities/index.tsx` — global list of activities (filter by org / Public), with counts and status.
- `src/routes/_authenticated/admin/activities/new.tsx` — 5-step wizard: name → organization (or Public) → assessment version → participants (multi-select from org members/past respondents + paste emails; for Public, paste only) → review & save.
- `src/routes/_authenticated/admin/activities/$id.tsx` — participants table, resend / remove, close/reopen, link to the activity aggregate report.
- `src/routes/assessment.invite.$token.tsx` — landing page that calls `resolveInvite`; if `duplicate` shows the retake prompt; otherwise begins a new attempt and forwards into the existing `/assessment` flow.

Changed:
- `src/routes/_authenticated/admin/organizations/$id.tsx` — replace the Invitations + Respondents sections with an Activities table (name, version, participants, completed, status, "Open"). "Invite people" button becomes "New activity" preselecting this org.
- `src/routes/_authenticated/org/$id.index.tsx` and `org/$id.aggregate.tsx` — switch the participant list and aggregate to be activity-scoped (with an activity picker at the top). Default to the most recent activity of the org.
- `src/components/site-chrome.tsx` — add "Activities" admin nav entry. Keep "Organizations".
- `src/routes/assessment.tsx` — the existing `?org=slug` and `?invite=...` flows are kept working for backward compatibility, but the admin UI no longer exposes ways to create new such links. Any new attempt created through them is auto-attached to the Public "Test 1" activity (or the org's "Test 1" if applicable) so the rule "every attempt has an activity" holds.

## Out of scope

- Cross-activity rollups inside an organization (possible follow-up).
- CSV import of participants (wizard accepts pasted emails).
- Deleting or renaming the legacy `organization_invitations` table.

## Risks / migration notes

- Backfill runs inside the migration; if an org has no `version_id` and no active version exists, the migration aborts with a clear error rather than guessing.
- `assessment_attempts.activity_id` is nullable + `on delete set null`, so deleting an activity preserves history; the UI will still show those attempts under "no activity" until reattached.
- After the migration ships, the next step (separate task) is to make `activity_id` NOT NULL once we are confident every code path sets it.
