'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';

export default function ProfilePage() {
  const user = useQuery(api.users.loggedInUser, {});
  const updateProfile = useMutation(api.users.updateProfile);
  const bootstrapAdmin = useMutation(api.users.bootstrapMigrationAdmin);
  const seedDemoData = useMutation(api.demoSeed.seedProfileDemoData);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedResult, setSeedResult] = useState<{ batchId: string; insertedCount: number } | null>(null);
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setMessage('');
    const formData = new FormData(event.currentTarget);
    const displayName = String(formData.get('displayName') ?? '');
    try { await updateProfile({ displayName }); setMessage('Profile saved.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to save profile.'); }
    finally { setSaving(false); }
  }
  async function makeMigrationAdmin() {
    setMessage('');
    try { await bootstrapAdmin({}); setMessage('Migration administrator enabled. Reload the page to confirm the role.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to enable migration administrator.'); }
  }
  async function importLocalData() {
    setImporting(true); setMessage('');
    try {
      const response = await fetch('/api/migration/local-json', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedUserId: user?._id }),
      });
      const payload = await response.json() as { error?: string; result?: Record<string, { inserted: number; skipped: number }> };
      if (!response.ok || !payload.result) throw new Error(payload.error ?? 'Unable to import local data.');
      const totals = Object.values(payload.result).reduce((total, count) => ({
        inserted: total.inserted + count.inserted, skipped: total.skipped + count.skipped,
      }), { inserted: 0, skipped: 0 });
      setMessage(`Local import complete: ${totals.inserted} records added, ${totals.skipped} already present.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to import local data.');
    } finally { setImporting(false); }
  }
  async function seedDemoDataNow() {
    setSeeding(true); setMessage('');
    try {
      const result = await seedDemoData({});
      setSeedResult({ batchId: result.batchId, insertedCount: result.insertedCount });
      setMessage(`Added ${result.insertedCount} calls with sample stages, questions, and summaries. Existing records were kept.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to seed demo data.');
    } finally { setSeeding(false); }
  }
  if (user === undefined) return <main className="mx-auto max-w-3xl p-8"><p>Loading profile…</p></main>;
  if (user === null) return <main className="mx-auto max-w-3xl p-8"><p>Account unavailable.</p></main>;
  return <main className="mx-auto max-w-3xl p-8">
    <p className="cg-eyebrow">ACCOUNT / PROFILE</p><h1>Profile</h1>
    <section className="cg-panel mt-6">
      <p>Username: <strong>{user.username ?? 'Unavailable'}</strong></p><p>Role: <strong>{user.role ?? 'user'}</strong></p>
      <form className="mt-6 grid gap-4" onSubmit={save}>
        <label className="grid gap-1">Display name<input className="cg-input" name="displayName" maxLength={120} defaultValue={user.displayName ?? ''} /></label>
        {message ? <p role="status">{message}</p> : null}
        <button className="cg-primary-button" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</button>
      </form>
      <section className="mt-8 border-t border-current/15 pt-6" aria-labelledby="demo-seed-title">
        <p className="cg-eyebrow">TEMPORARY TOOL</p><h2 id="demo-seed-title">Seed demo data</h2>
        <p className="mt-2 max-w-2xl text-sm opacity-75">Each click appends 250 sample calls to this account, with stages, answers, outcomes, and clearly labeled sample summaries. Existing records are kept. Each click creates a new batch ID.</p>
        <button type="button" className="cg-secondary-button mt-4" onClick={() => void seedDemoDataNow()} disabled={seeding}>
          {seeding ? 'Seeding demo data…' : 'Seed demo data'}
        </button>
        {seedResult ? <div className="mt-4 break-words text-xs opacity-75"><p>Latest batch: {seedResult.insertedCount} calls</p><p className="mt-1">Batch ID: <code>{seedResult.batchId}</code></p></div> : null}
      </section>
      <button className="cg-secondary-button mt-6" onClick={() => void importLocalData()} disabled={importing}>{importing ? 'Importing local data…' : 'Import local data into this account'}</button>
      {user.role !== 'admin' ? <button className="cg-secondary-button mt-4 ml-3" onClick={makeMigrationAdmin}>Enable migration administrator</button> : null}
      <p className="mt-5"><Link href="/dashboard">Back to dashboard</Link></p>
    </section>
  </main>;
}
