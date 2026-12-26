import { useState } from 'react';
import { Plus, Edit2, Archive, Stethoscope, Clock } from 'lucide-react';
import { usePhysioStore } from '../store/usePhysioStore';
import { ROLES } from '../data/roles';
import { toast } from '../store/useToastStore';
import type { ServiceRecord, ShiftType, TherapistRecord, TherapistStatus } from '../types/domain';
import { serviceSchema, therapistSchema } from '../utils/validation';
import { formatInr, nextRefId } from '../utils/domainRules';
import {
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/ui/Primitives';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function TherapistsPage() {
  const {
    activeRole,
    therapists,
    services,
    bookings,
    settings,
    createTherapist,
    updateTherapist,
    archiveTherapist,
    createService,
    updateService,
    archiveService,
  } = usePhysioStore();
  const perms = ROLES[activeRole].permissions.therapists;

  const [tab, setTab] = useState<'therapists' | 'services'>('therapists');
  const [tModal, setTModal] = useState(false);
  const [editingT, setEditingT] = useState<TherapistRecord | null>(null);
  const [tForm, setTForm] = useState({
    refId: '',
    alias: '',
    roleSpecialtyLabel: 'Senior Physiotherapist',
    shift: 'Full Day' as ShiftType,
    shiftStart: '09:00',
    shiftEnd: '17:00',
    workingDays: [1, 2, 3, 4, 5, 6] as number[],
    serviceIds: [] as string[],
    maxDailySessions: 8,
    branch: 'Adyar Main',
    status: 'active' as TherapistStatus,
  });
  const [tErr, setTErr] = useState<Record<string, string>>({});

  const [sModal, setSModal] = useState(false);
  const [editingS, setEditingS] = useState<ServiceRecord | null>(null);
  const [sForm, setSForm] = useState({
    refId: '',
    code: '',
    name: '',
    category: 'Standard Session',
    durationMinutes: 45,
    priceInr: 750,
    packageEligible: true,
    description: '',
    status: 'active' as 'active' | 'archived',
  });
  const [sErr, setSErr] = useState<Record<string, string>>({});

  const openNewTherapist = () => {
    setEditingT(null);
    setTForm({
      refId: nextRefId(settings.numberingPrefixes.therapist, therapists.map((t) => t.refId)),
      alias: '',
      roleSpecialtyLabel: settings.dictionaries.specialtyLabels[0] ?? 'Senior Physiotherapist',
      shift: 'Full Day',
      shiftStart: '09:00',
      shiftEnd: '17:00',
      workingDays: [1, 2, 3, 4, 5, 6],
      serviceIds: services.filter((s) => s.status === 'active').slice(0, 2).map((s) => s.id),
      maxDailySessions: 8,
      branch: settings.branches[0] ?? 'Adyar Main',
      status: 'active',
    });
    setTErr({});
    setTModal(true);
  };

  const openEditTherapist = (t: TherapistRecord) => {
    setEditingT(t);
    setTForm({
      refId: t.refId,
      alias: t.alias,
      roleSpecialtyLabel: t.roleSpecialtyLabel,
      shift: t.shift,
      shiftStart: t.shiftStart,
      shiftEnd: t.shiftEnd,
      workingDays: t.workingDays,
      serviceIds: t.serviceIds,
      maxDailySessions: t.maxDailySessions,
      branch: t.branch,
      status: t.status,
    });
    setTErr({});
    setTModal(true);
  };

  const submitTherapist = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = therapistSchema.safeParse({
      ...tForm,
      maxDailySessions: Number(tForm.maxDailySessions),
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const i of parsed.error.issues) if (i.path[0]) next[String(i.path[0])] = i.message;
      setTErr(next);
      return;
    }
    const res = editingT ? updateTherapist(editingT.id, parsed.data) : createTherapist(parsed.data);
    if (!res.ok) {
      toast.error('Failed to save therapist', res.error);
      return;
    }
    toast.success(editingT ? 'Therapist updated' : 'Therapist added', parsed.data.alias);
    setTModal(false);
  };

  const openNewService = () => {
    setEditingS(null);
    setSForm({
      refId: nextRefId(settings.numberingPrefixes.service, services.map((s) => s.refId)),
      code: '',
      name: '',
      category: settings.dictionaries.serviceCategories[0] ?? 'Standard Session',
      durationMinutes: settings.defaultSlotDuration,
      priceInr: 750,
      packageEligible: true,
      description: '',
      status: 'active',
    });
    setSErr({});
    setSModal(true);
  };

  const openEditService = (sv: ServiceRecord) => {
    setEditingS(sv);
    setSForm({
      refId: sv.refId,
      code: sv.code,
      name: sv.name,
      category: sv.category,
      durationMinutes: sv.durationMinutes,
      priceInr: sv.priceInr,
      packageEligible: sv.packageEligible,
      description: sv.description,
      status: sv.status,
    });
    setSErr({});
    setSModal(true);
  };

  const submitService = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = serviceSchema.safeParse({
      ...sForm,
      durationMinutes: Number(sForm.durationMinutes),
      priceInr: Number(sForm.priceInr),
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const i of parsed.error.issues) if (i.path[0]) next[String(i.path[0])] = i.message;
      setSErr(next);
      return;
    }
    const res = editingS ? updateService(editingS.id, parsed.data) : createService(parsed.data);
    if (!res.ok) {
      toast.error('Failed to save service', res.error);
      return;
    }
    toast.success(editingS ? 'Service updated' : 'Service added', parsed.data.name);
    setSModal(false);
  };

  const toggleDay = (day: number) => {
    setTForm((f) => ({
      ...f,
      workingDays: f.workingDays.includes(day)
        ? f.workingDays.filter((d) => d !== day)
        : [...f.workingDays, day].sort(),
    }));
  };

  const toggleService = (sid: string) => {
    setTForm((f) => ({
      ...f,
      serviceIds: f.serviceIds.includes(sid)
        ? f.serviceIds.filter((x) => x !== sid)
        : [...f.serviceIds, sid],
    }));
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Therapists & Services"
        subtitle="Configure shift availability, daily capacities, service durations, and INR demo pricing. No treatment selection advice."
        actions={
          perms.create && (
            <Button size="sm" onClick={tab === 'therapists' ? openNewTherapist : openNewService}>
              <Plus className="h-3.5 w-3.5" /> {tab === 'therapists' ? 'Add Therapist' : 'Add Service'}
            </Button>
          )
        }
      />

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setTab('therapists')}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            tab === 'therapists'
              ? 'border-brand-600 text-brand-700 dark:text-brand-300'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <Stethoscope className="h-4 w-4" /> Therapists ({therapists.length})
        </button>
        <button
          onClick={() => setTab('services')}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            tab === 'services'
              ? 'border-brand-600 text-brand-700 dark:text-brand-300'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <Clock className="h-4 w-4" /> Service Catalogue ({services.length})
        </button>
      </div>

      {tab === 'therapists' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {therapists.map((t) => {
            const bookedCount = bookings.filter((b) => b.therapistId === t.id && b.visitStatus !== 'cancelled').length;
            const assignedServices = services.filter((s) => t.serviceIds.includes(s.id));
            return (
              <Card key={t.id} className="p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-[10px] text-slate-400">{t.refId}</div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t.alias}</h3>
                      <p className="text-xs text-sage-700 dark:text-sage-400">{t.roleSpecialtyLabel}</p>
                    </div>
                    <StatusBadge status={t.status} />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-[11px] dark:bg-slate-950/60">
                    <div>
                      <span className="text-slate-400">Shift:</span>{' '}
                      <span className="font-medium text-slate-700 dark:text-slate-200">{t.shift}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Hours:</span>{' '}
                      <span className="font-medium text-slate-700 dark:text-slate-200">{t.shiftStart}–{t.shiftEnd}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Branch:</span>{' '}
                      <span className="font-medium text-slate-700 dark:text-slate-200">{t.branch}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Max/Day:</span>{' '}
                      <span className="font-medium text-slate-700 dark:text-slate-200">{t.maxDailySessions} ({bookedCount} total)</span>
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {DAY_LABELS.map((lbl, idx) => (
                      <span
                        key={lbl}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          t.workingDays.includes(idx)
                            ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                            : 'bg-slate-100 text-slate-400 dark:bg-slate-800'
                        }`}
                      >
                        {lbl}
                      </span>
                    ))}
                  </div>
                  <div className="mt-2.5 text-[11px] text-slate-500">
                    Services: {assignedServices.map((s) => s.code).join(', ') || 'None'}
                  </div>
                </div>
                {perms.update && (
                  <div className="flex items-center justify-end gap-1 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                    <Button variant="ghost" size="sm" onClick={() => openEditTherapist(t)}>
                      <Edit2 className="h-3.5 w-3.5" /> Edit
                    </Button>
                    {perms.archive && t.status !== 'archived' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          archiveTherapist(t.id);
                          toast.info('Therapist archived', t.alias);
                        }}
                      >
                        <Archive className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Service Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Demo Price (INR)</th>
                  <th className="px-4 py-3">Package Eligible</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {services.map((sv) => (
                  <tr key={sv.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-semibold text-brand-700 dark:text-brand-300">{sv.code}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{sv.name}</div>
                      <div className="text-[11px] text-slate-500">{sv.description}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{sv.category}</td>
                    <td className="px-4 py-3 font-medium">{sv.durationMinutes} min</td>
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">{formatInr(sv.priceInr)}</td>
                    <td className="px-4 py-3">
                      <span className={sv.packageEligible ? 'text-emerald-700 font-medium dark:text-emerald-400' : 'text-slate-400'}>
                        {sv.packageEligible ? 'Eligible' : 'Direct only'}
                      </span>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={sv.status} /></td>
                    <td className="px-4 py-3 text-right">
                      {perms.update && (
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={() => openEditService(sv)}>
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          {perms.archive && sv.status !== 'archived' && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                archiveService(sv.id);
                                toast.info('Service archived', sv.code);
                              }}
                            >
                              <Archive className="h-3.5 w-3.5 text-rose-500" />
                            </Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Therapist Modal */}
      <Modal
        open={tModal}
        onClose={() => setTModal(false)}
        title={editingT ? `Edit Therapist — ${editingT.refId}` : 'Add Therapist Profile'}
        footer={
          <>
            <Button variant="outline" onClick={() => setTModal(false)}>Cancel</Button>
            <Button type="submit" form="therapist-form">{editingT ? 'Save Changes' : 'Add Therapist'}</Button>
          </>
        }
      >
        <form id="therapist-form" onSubmit={submitTherapist} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Reference ID" required error={tErr.refId}>
            <Input value={tForm.refId} onChange={(e) => setTForm({ ...tForm, refId: e.target.value })} />
          </Field>
          <Field label="Therapist Alias" required error={tErr.alias}>
            <Input value={tForm.alias} onChange={(e) => setTForm({ ...tForm, alias: e.target.value })} placeholder="PT Name (Demo)" />
          </Field>
          <Field label="Role / Specialty Label" required>
            <Select value={tForm.roleSpecialtyLabel} onChange={(e) => setTForm({ ...tForm, roleSpecialtyLabel: e.target.value })}>
              {settings.dictionaries.specialtyLabels.map((lbl) => (
                <option key={lbl} value={lbl}>{lbl}</option>
              ))}
            </Select>
          </Field>
          <Field label="Shift" required>
            <Select value={tForm.shift} onChange={(e) => setTForm({ ...tForm, shift: e.target.value as ShiftType })}>
              <option>Morning</option>
              <option>Afternoon</option>
              <option>Full Day</option>
              <option>Weekend</option>
            </Select>
          </Field>
          <Field label="Shift Start" required error={tErr.shiftStart}>
            <Input type="time" value={tForm.shiftStart} onChange={(e) => setTForm({ ...tForm, shiftStart: e.target.value })} />
          </Field>
          <Field label="Shift End" required error={tErr.shiftEnd}>
            <Input type="time" value={tForm.shiftEnd} onChange={(e) => setTForm({ ...tForm, shiftEnd: e.target.value })} />
          </Field>
          <Field label="Max Daily Sessions" required error={tErr.maxDailySessions}>
            <Input type="number" min={1} max={24} value={tForm.maxDailySessions} onChange={(e) => setTForm({ ...tForm, maxDailySessions: Number(e.target.value) })} />
          </Field>
          <Field label="Branch" required>
            <Select value={tForm.branch} onChange={(e) => setTForm({ ...tForm, branch: e.target.value })}>
              {settings.branches.map((br) => (
                <option key={br} value={br}>{br}</option>
              ))}
            </Select>
          </Field>
          <Field label="Status" required>
            <Select value={tForm.status} onChange={(e) => setTForm({ ...tForm, status: e.target.value as TherapistStatus })}>
              <option value="active">Active</option>
              <option value="on_leave">On Leave</option>
              <option value="archived">Archived</option>
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Working Days" required error={tErr.workingDays}>
              <div className="flex flex-wrap gap-1.5">
                {DAY_LABELS.map((lbl, idx) => (
                  <button
                    type="button"
                    key={lbl}
                    onClick={() => toggleDay(idx)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
                      tForm.workingDays.includes(idx)
                        ? 'bg-brand-600 text-white ring-brand-600'
                        : 'bg-white text-slate-600 ring-slate-300 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Assigned Services" required error={tErr.serviceIds}>
              <div className="flex flex-wrap gap-1.5">
                {services.filter((s) => s.status === 'active').map((sv) => (
                  <button
                    type="button"
                    key={sv.id}
                    onClick={() => toggleService(sv.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
                      tForm.serviceIds.includes(sv.id)
                        ? 'bg-sage-600 text-white ring-sage-600'
                        : 'bg-white text-slate-600 ring-slate-300 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
                    }`}
                  >
                    {sv.code} — {sv.durationMinutes}m
                  </button>
                ))}
              </div>
            </Field>
          </div>
        </form>
      </Modal>

      {/* Service Modal */}
      <Modal
        open={sModal}
        onClose={() => setSModal(false)}
        title={editingS ? `Edit Service — ${editingS.code}` : 'Add Service Item'}
        footer={
          <>
            <Button variant="outline" onClick={() => setSModal(false)}>Cancel</Button>
            <Button type="submit" form="service-form">{editingS ? 'Save Service' : 'Create Service'}</Button>
          </>
        }
      >
        <form id="service-form" onSubmit={submitService} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Reference ID" required error={sErr.refId}>
            <Input value={sForm.refId} onChange={(e) => setSForm({ ...sForm, refId: e.target.value })} />
          </Field>
          <Field label="Service Code" required error={sErr.code}>
            <Input value={sForm.code} onChange={(e) => setSForm({ ...sForm, code: e.target.value.toUpperCase() })} placeholder="e.g., MOB-45" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Service Name" required error={sErr.name}>
              <Input value={sForm.name} onChange={(e) => setSForm({ ...sForm, name: e.target.value })} />
            </Field>
          </div>
          <Field label="Category" required>
            <Select value={sForm.category} onChange={(e) => setSForm({ ...sForm, category: e.target.value })}>
              {settings.dictionaries.serviceCategories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </Select>
          </Field>
          <Field label="Duration (Minutes)" required error={sErr.durationMinutes}>
            <Input type="number" min={15} max={180} value={sForm.durationMinutes} onChange={(e) => setSForm({ ...sForm, durationMinutes: Number(e.target.value) })} />
          </Field>
          <Field label="Demo Price (INR)" required error={sErr.priceInr}>
            <Input type="number" min={0} value={sForm.priceInr} onChange={(e) => setSForm({ ...sForm, priceInr: Number(e.target.value) })} />
          </Field>
          <Field label="Package Eligibility">
            <label className="mt-2 flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={sForm.packageEligible}
                onChange={(e) => setSForm({ ...sForm, packageEligible: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-brand-600"
              />
              Eligible for session wallet redemption
            </label>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Description">
              <Textarea rows={2} value={sForm.description} onChange={(e) => setSForm({ ...sForm, description: e.target.value })} />
            </Field>
          </div>
        </form>
      </Modal>
    </div>
  );
}
