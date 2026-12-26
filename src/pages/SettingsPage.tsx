import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Building2, ShieldCheck, SlidersHorizontal, Database, History, Download, Upload, RotateCcw } from 'lucide-react';
import { usePhysioStore } from '../store/usePhysioStore';
import { ROLES, ROLE_LIST } from '../data/roles';
import { toast } from '../store/useToastStore';
import { formatDateTime } from '../utils/domainRules';
import type { DeductionPolicy } from '../types/domain';
import {
  Button,
  Card,
  ConfirmDialog,
  Field,
  Input,
  PageHeader,
  Select,
  Textarea,
} from '../components/ui/Primitives';

export function SettingsPage() {
  const {
    activeRole,
    settings,
    activities,
    updateSettings,
    exportBackupJson,
    importBackupJson,
    resetDemoData,
  } = usePhysioStore();
  const perms = ROLES[activeRole].permissions.settings;
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<'profile' | 'rules' | 'roles' | 'data' | 'audit'>(
    (searchParams.get('tab') as 'audit') === 'audit' ? 'audit' : 'profile'
  );
  const [profileForm, setProfileForm] = useState(settings);
  const [resetConfirm, setResetConfirm] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(profileForm);
    toast.success('Settings saved', 'Changes persist in local browser storage and print headers.');
  };

  const handleDownloadBackup = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `LEO-PhysioTrack-Backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Backup exported', 'Validated JSON snapshot downloaded.');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importBackupJson(String(reader.result ?? ''));
      if (!res.ok) toast.error('Restore rejected', res.error);
      else toast.success('Backup restored', res.data?.summary);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const tabs = [
    { id: 'profile', label: 'Centre Profile', icon: Building2 },
    { id: 'rules', label: 'Policies & Formats', icon: SlidersHorizontal },
    { id: 'roles', label: 'Role Matrix (Demo)', icon: ShieldCheck },
    { id: 'data', label: 'Backup & Reset', icon: Database },
    { id: 'audit', label: `Audit Log (${activities.length})`, icon: History },
  ] as const;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings & Data Governance"
        subtitle="Configure centre details, printable branding, policies, demo role permissions, and local browser backups."
      />

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 dark:border-slate-800">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                tab === t.id
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'profile' && (
        <Card className="p-5">
          <form onSubmit={handleSaveProfile} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Product Name (Locked Branding)">
              <Input value={profileForm.productName} disabled />
            </Field>
            <Field label="Company Name">
              <Input value={profileForm.companyName} disabled />
            </Field>
            <Field label="Centre Display Name">
              <Input value={profileForm.centreName} onChange={(e) => setProfileForm({ ...profileForm, centreName: e.target.value })} disabled={!perms.update} />
            </Field>
            <Field label="Demo Phone">
              <Input value={profileForm.phoneDemo} onChange={(e) => setProfileForm({ ...profileForm, phoneDemo: e.target.value })} disabled={!perms.update} />
            </Field>
            <Field label="Demo Email">
              <Input value={profileForm.emailDemo} onChange={(e) => setProfileForm({ ...profileForm, emailDemo: e.target.value })} disabled={!perms.update} />
            </Field>
            <Field label="Website">
              <Input value={profileForm.website} onChange={(e) => setProfileForm({ ...profileForm, website: e.target.value })} disabled={!perms.update} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Centre Address (Reflected on Printable PDFs)">
                <Textarea rows={2} value={profileForm.address} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} disabled={!perms.update} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Print / PDF Footer Disclaimer">
                <Textarea rows={2} value={profileForm.printFooter} onChange={(e) => setProfileForm({ ...profileForm, printFooter: e.target.value })} disabled={!perms.update} />
              </Field>
            </div>
            <div className="sm:col-span-2 flex justify-end">
              {perms.update && <Button type="submit">Save Profile Settings</Button>}
            </div>
          </form>
        </Card>
      )}

      {tab === 'rules' && (
        <Card className="p-5">
          <form onSubmit={handleSaveProfile} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Working Hours Start">
              <Input type="time" value={profileForm.workingHoursStart} onChange={(e) => setProfileForm({ ...profileForm, workingHoursStart: e.target.value })} disabled={!perms.update} />
            </Field>
            <Field label="Working Hours End">
              <Input type="time" value={profileForm.workingHoursEnd} onChange={(e) => setProfileForm({ ...profileForm, workingHoursEnd: e.target.value })} disabled={!perms.update} />
            </Field>
            <Field label="Default Slot Duration (mins)">
              <Input type="number" min={15} max={120} value={profileForm.defaultSlotDuration} onChange={(e) => setProfileForm({ ...profileForm, defaultSlotDuration: Number(e.target.value) })} disabled={!perms.update} />
            </Field>
            <Field label="Date Display Format">
              <Select value={profileForm.dateFormat} onChange={(e) => setProfileForm({ ...profileForm, dateFormat: e.target.value as typeof profileForm.dateFormat })} disabled={!perms.update}>
                <option value="dd MMM yyyy">26 Dec 2026</option>
                <option value="dd/MM/yyyy">26/12/2026</option>
                <option value="yyyy-MM-dd">2026-12-26</option>
              </Select>
            </Field>
            <Field label="Late Arrival Policy">
              <Select value={profileForm.lateDeductionPolicy} onChange={(e) => setProfileForm({ ...profileForm, lateDeductionPolicy: e.target.value as DeductionPolicy })} disabled={!perms.update}>
                <option value="late_deduct">Deduct session</option>
                <option value="waived">Waived</option>
              </Select>
            </Field>
            <Field label="No-Show Policy">
              <Select value={profileForm.noShowDeductionPolicy} onChange={(e) => setProfileForm({ ...profileForm, noShowDeductionPolicy: e.target.value as DeductionPolicy })} disabled={!perms.update}>
                <option value="no_show_deduct">Deduct session</option>
                <option value="waived">Waived</option>
              </Select>
            </Field>
            <Field label="Theme Appearance">
              <Select value={profileForm.theme} onChange={(e) => setProfileForm({ ...profileForm, theme: e.target.value as typeof profileForm.theme })}>
                <option value="light">Light (Calm White)</option>
                <option value="dark">Dark Slate</option>
                <option value="system">System Default</option>
              </Select>
            </Field>
            <Field label="DEMO Watermark on PDFs">
              <label className="mt-2 flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={profileForm.showDemoWatermark}
                  onChange={(e) => setProfileForm({ ...profileForm, showDemoWatermark: e.target.checked })}
                  disabled={!perms.update}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                Show DEMO watermark
              </label>
            </Field>
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
              {perms.update && <Button type="submit">Save Policies</Button>}
            </div>
          </form>
        </Card>
      )}

      {tab === 'roles' && (
        <Card className="p-5 space-y-3">
          <p className="text-xs text-slate-500">
            Simulated frontend-only permission matrix. Not production-grade security or authentication. Use the role switcher in the top header to test access levels.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <tr>
                  <th className="px-4 py-2.5">Module</th>
                  {ROLE_LIST.map((r) => (
                    <th key={r.id} className="px-4 py-2.5">{r.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(['clients', 'therapists', 'bookings', 'sessions', 'packages', 'billing', 'reports', 'settings'] as const).map((mod) => (
                  <tr key={mod}>
                    <td className="px-4 py-2.5 font-semibold capitalize text-slate-800 dark:text-slate-200">{mod}</td>
                    {ROLE_LIST.map((r) => {
                      const p = r.permissions[mod] as Record<string, boolean>;
                      const allowed = Object.entries(p).filter(([, v]) => v).map(([k]) => k);
                      return (
                        <td key={r.id} className="px-4 py-2.5 text-[11px] text-slate-600 dark:text-slate-400">
                          {allowed.length > 0 ? allowed.join(', ') : 'No access'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Export JSON Backup</h3>
            <p className="text-xs text-slate-500">Download a complete snapshot of all locally persisted demo records and settings.</p>
            <Button size="sm" variant="outline" onClick={handleDownloadBackup}>
              <Download className="h-3.5 w-3.5" /> Download Backup
            </Button>
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Restore JSON Backup</h3>
            <p className="text-xs text-slate-500">Validates schema and foreign-key integrity before applying. Invalid files preserve existing data.</p>
            <input ref={fileRef} type="file" accept="application/json" onChange={handleImportFile} className="hidden" />
            <Button size="sm" variant="outline" disabled={!perms.backupRestore} onClick={() => fileRef.current?.click()}>
              <Upload className="h-3.5 w-3.5" /> Select Backup File
            </Button>
          </Card>

          <Card className="p-5 space-y-3 border-rose-200 dark:border-rose-900/60">
            <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-400">Reset Demo Data</h3>
            <p className="text-xs text-slate-500">Restores the initial synthetic Tamil Nadu / INR dataset and clears all custom edits.</p>
            <Button size="sm" variant="danger" disabled={!perms.resetData} onClick={() => setResetConfirm(true)}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
            </Button>
          </Card>
        </div>
      )}

      {tab === 'audit' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor / Role</th>
                  <th className="px-4 py-3">Module</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activities.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDateTime(a.timestamp)}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-200">{a.actor}</td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">{a.module}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-brand-700 dark:text-brand-300">{a.action}</td>
                    <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{a.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={resetConfirm}
        onClose={() => setResetConfirm(false)}
        title="Reset All Demo Data?"
        description="This will replace all records in your browser storage with the original synthetic demo seed. Export a JSON backup first if you want to keep your changes."
        confirmLabel="Yes, Reset Data"
        danger
        onConfirm={() => {
          resetDemoData();
          toast.success('Demo data reset', 'Restored initial synthetic dataset.');
        }}
      />
    </div>
  );
}
