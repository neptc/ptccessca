import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { CheckCircle2, ImagePlus, Plus, Trash2 } from 'lucide-react';
import { api, LIVE_REFRESH_INTERVAL_MS } from '../lib/api';
import {
  ALUMNI_OPTIONS,
  CLINIC_OPTIONS,
  CULTURE_ACTIONS,
  CULTURE_GROUPS,
  SCHOLARSHIP_TYPES,
  SPORTS_OPTIONS,
  getAdminPortal,
  INSTITUTIONAL_EMAIL_DOMAIN,
  isInstitutionalEmail,
  type AdminDepartment,
  type EmailNotificationResult,
  type MedicineItem,
  type PlumagePost,
  type ServiceSubmission,
  type UserProfile,
} from '../types/portal';

type PortalCategory = 'cessca' | 'sports' | 'culture' | 'organizations';

type CesscaOffice =
  | 'Admission Center'
  | 'Scholarship Program'
  | 'Guidance'
  | 'Discipline'
  | 'Alumni Center'
  | 'Clinic Center'
  | 'Good Moral';

type OrganizationName =
  | 'SSC'
  | 'JPCS'
  | 'Plumage'
  | 'U.G'
  | 'DLC'
  | 'SF HDE'
  | 'JPASADS'
  | 'ATHLETES'
  | 'IMAGE';

const AVAILABLE_APPOINTMENT_TIMES = Array.from({ length: 37 }, (_, index) => {
  const totalMinutes = 8 * 60 + index * 15;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const value = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  const displayHours = hours % 12 || 12;
  const period = hours < 12 ? 'AM' : 'PM';
  return {
    value,
    label: `${displayHours}:${String(minutes).padStart(2, '0')} ${period}`,
  };
});

interface ServicePortalsProps {
  portal: PortalCategory;
  user: UserProfile | null;
  token: string;
  onSubmissionCreated: (submission: ServiceSubmission) => void;
}

export function ServicePortals({
  portal,
  user,
  token,
  onSubmissionCreated,
}: ServicePortalsProps) {
  const [cesscaOffice, setCesscaOffice] = useState<CesscaOffice>('Admission Center');
  const [selectedOrg, setSelectedOrg] = useState<OrganizationName>('SSC');

  // Contextual sub-options
  const [scholarshipType, setScholarshipType] = useState<string>(SCHOLARSHIP_TYPES[0]);
  const [alumniOption, setAlumniOption] = useState<string>(ALUMNI_OPTIONS[0]);
  const [clinicOption, setClinicOption] = useState<string>(CLINIC_OPTIONS[0]);
  const [sportsOption, setSportsOption] = useState<string>(SPORTS_OPTIONS[0]);
  const [sportDiscipline, setSportDiscipline] = useState('');
  const [cultureGroup, setCultureGroup] = useState<string>(CULTURE_GROUPS[0]);
  const [cultureAction, setCultureAction] = useState<string>(CULTURE_ACTIONS[0]);
  const [plumageMode, setPlumageMode] = useState<'Report / News' | 'Contribution' | 'Appointment'>('Report / News');

  // Applicant fields
  const [applicantName, setApplicantName] = useState(user?.role === 'user' ? user.fullName : '');
  const [applicantEmail, setApplicantEmail] = useState(user?.role === 'user' ? user.email : '');
  const [studentId, setStudentId] = useState(
    user?.role === 'user' ? user.studentOrEmployeeId : ''
  );
  const [applicantSection, setApplicantSection] = useState(
    user?.role === 'user' ? user.section : ''
  );
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredTime, setPreferredTime] = useState('');
  const [notes, setNotes] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmedRef, setConfirmedRef] = useState<ServiceSubmission | null>(null);
  const [emailNotification, setEmailNotification] = useState<EmailNotificationResult | null>(null);

  // Clinic Medicines state
  const [medicines, setMedicines] = useState<MedicineItem[]>([]);
  const [loadingMedicines, setLoadingMedicines] = useState(false);
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('');
  const [medCategory, setMedCategory] = useState('');
  const [medStock, setMedStock] = useState(0);
  const [medUnit, setMedUnit] = useState('tablets');
  const [medNotes, setMedNotes] = useState('');

  // Plumage state
  const [plumagePosts, setPlumagePosts] = useState<PlumagePost[]>([]);
  const [loadingPlumage, setLoadingPlumage] = useState(false);
  const [plumageTitle, setPlumageTitle] = useState('');
  const [plumageContent, setPlumageContent] = useState('');
  const [plumageImage, setPlumageImage] = useState('');
  const [plumageAuthor, setPlumageAuthor] = useState(user?.fullName || '');

  useEffect(() => {
    if (user) {
      if (user.role === 'user') {
        setApplicantName(user.fullName);
        setApplicantEmail(user.email);
        setStudentId(user.studentOrEmployeeId);
        setApplicantSection(user.section);
      }
      setPlumageAuthor(user.fullName);
    }
  }, [user]);

  useEffect(() => {
    if (user?.role !== 'admin' || getAdminPortal(user.department) !== portal) return;
    if (
      portal === 'cessca' &&
      [
        'Admission Center',
        'Scholarship Program',
        'Guidance',
        'Discipline',
        'Alumni Center',
        'Clinic Center',
        'Good Moral',
      ].includes(user.department)
    ) {
      setCesscaOffice(user.department as CesscaOffice);
    }
    if (portal === 'organizations') {
      if (user.department === 'Organizations') setSelectedOrg('U.G');
      else if (['SSC', 'JPCS', 'Plumage'].includes(user.department)) {
        setSelectedOrg(user.department as OrganizationName);
      }
    }
  }, [portal, user]);

  useEffect(() => {
    setConfirmedRef(null);
    setSubmitError('');
  }, [portal, cesscaOffice, selectedOrg, plumageMode]);

  useEffect(() => {
    if (portal !== 'cessca' || cesscaOffice !== 'Clinic Center') return;

    let active = true;
    let inFlight = false;
    let initialLoad = true;
    async function refreshMedicines() {
      if (inFlight) return;
      inFlight = true;
      try {
        const result = await api.listMedicines();
        if (active) setMedicines(result.medicines);
      } catch (error) {
        if (active) console.error('Unable to refresh clinic medicines:', error);
      } finally {
        inFlight = false;
        if (active && initialLoad) {
          initialLoad = false;
          setLoadingMedicines(false);
        }
      }
    }

    setLoadingMedicines(true);
    void refreshMedicines();
    const intervalId = window.setInterval(
      () => void refreshMedicines(),
      LIVE_REFRESH_INTERVAL_MS
    );
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [portal, cesscaOffice]);

  useEffect(() => {
    if (portal !== 'organizations' || selectedOrg !== 'Plumage') return;

    let active = true;
    let inFlight = false;
    let initialLoad = true;
    async function refreshPlumagePosts() {
      if (inFlight) return;
      inFlight = true;
      try {
        const result = await api.listPlumagePosts(token);
        if (active) setPlumagePosts(result.posts);
      } catch (error) {
        if (active) console.error('Unable to refresh Plumage posts:', error);
      } finally {
        inFlight = false;
        if (active && initialLoad) {
          initialLoad = false;
          setLoadingPlumage(false);
        }
      }
    }

    setLoadingPlumage(true);
    void refreshPlumagePosts();
    const intervalId = window.setInterval(
      () => void refreshPlumagePosts(),
      LIVE_REFRESH_INTERVAL_MS
    );
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [portal, selectedOrg, token]);

  const canManageClinic =
    user?.role === 'super_admin' ||
    (user?.role === 'admin' && user.department === 'Clinic Center');

  const canManagePlumage =
    user?.role === 'super_admin' ||
    (user?.role === 'admin' && user.department === 'Plumage');

  function resolveSubmissionMetadata(): {
    division: ServiceSubmission['division'];
    department: AdminDepartment;
    serviceName: string;
    subOption: string;
    counselor: string;
  } {
    if (portal === 'cessca') {
      switch (cesscaOffice) {
        case 'Admission Center':
          return {
            division: 'CESSCA Services',
            department: 'Admission Center',
            serviceName: 'Admission Center — Admit Students',
            subOption: 'Student Admission Application',
            counselor: '',
          };
        case 'Scholarship Program':
          return {
            division: 'CESSCA Services',
            department: 'Scholarship Program',
            serviceName: 'Scholarship Program',
            subOption: scholarshipType,
            counselor: '',
          };
        case 'Guidance':
          return {
            division: 'CESSCA Services',
            department: 'Guidance',
            serviceName: 'Guidance (Mental Problems)',
            subOption: 'Counseling Session',
            counselor: '',
          };
        case 'Discipline':
          return {
            division: 'CESSCA Services',
            department: 'Discipline',
            serviceName: 'Discipline — Behavioral Intervention',
            subOption: 'Behavioral',
            counselor: '',
          };
        case 'Alumni Center':
          return {
            division: 'CESSCA Services',
            department: 'Alumni Center',
            serviceName: 'Alumni Center',
            subOption: alumniOption,
            counselor: '',
          };
        case 'Clinic Center':
          return {
            division: 'CESSCA Services',
            department: 'Clinic Center',
            serviceName: 'Clinic Center',
            subOption: clinicOption,
            counselor: '',
          };
        case 'Good Moral':
          return {
            division: 'CESSCA Services',
            department: 'Good Moral',
            serviceName: 'Good Moral',
            subOption: 'Certificate of Good Moral Request & Appointment',
            counselor: '',
          };
      }
    }

    if (portal === 'sports') {
      return {
        division: 'Sports',
        department: 'Sports',
        serviceName: 'Sports',
        subOption: sportDiscipline.trim()
          ? `${sportsOption} — ${sportDiscipline.trim()}`
          : sportsOption,
        counselor: '',
      };
    }

    if (portal === 'culture') {
      return {
        division: 'Culture and the Arts',
        department: 'Culture and the Arts',
        serviceName: cultureGroup,
        subOption: cultureAction,
        counselor: '',
      };
    }

    if (selectedOrg === 'SSC') {
      return {
        division: 'Other Services',
        department: 'SSC',
        serviceName: 'SSC — Supreme Student Council',
        subOption: 'General Appointment',
        counselor: '',
      };
    }
    if (selectedOrg === 'JPCS') {
      return {
        division: 'Other Services',
        department: 'JPCS',
        serviceName: 'JPCS — Junior Philippine Computer Society',
        subOption: 'Membership',
        counselor: '',
      };
    }
    if (selectedOrg === 'Plumage') {
      return {
        division: 'Other Services',
        department: 'Plumage',
        serviceName: 'Plumage',
        subOption: 'Appointment',
        counselor: '',
      };
    }
    return {
      division: 'Other Services',
      department: 'Organizations',
      serviceName: selectedOrg,
      subOption: 'General Appointment',
      counselor: '',
    };
  }

  const submissionMetadata = resolveSubmissionMetadata();
  const canSubmitForStudent =
    user?.role === 'super_admin' ||
    (user?.role === 'admin' && user.department === submissionMetadata.department);
  const studentDetails = user?.role === 'user';

  async function handleAttachmentUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !token) return;
    setUploadingFile(true);
    setSubmitError('');
    try {
      const res = await api.uploadFile(token, file, 'attachments');
      setAttachmentUrl(res.url);
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  }

  async function handleAppointmentSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isInstitutionalEmail(applicantEmail)) {
      setSubmitError(
        `Use the student's institutional email ending in @${INSTITUTIONAL_EMAIL_DOMAIN}.`
      );
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    setConfirmedRef(null);
    setEmailNotification(null);

    const meta = resolveSubmissionMetadata();
    try {
      const res = await api.createAppointment(
        {
          division: meta.division,
          department: meta.department,
          serviceName: meta.serviceName,
          subOption: meta.subOption,
          counselorName: meta.counselor,
          applicantName,
          applicantEmail,
          studentId,
          applicantSection,
          submitForStudent: canSubmitForStudent,
          preferredDate,
          preferredTime,
          notes,
          attachmentUrl,
        },
        token
      );
      setConfirmedRef(res.appointment);
      setEmailNotification(res.emailNotification);
      onSubmissionCreated(res.appointment);
      setNotes('');
      setAttachmentUrl('');
      setSportDiscipline('');
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddMedicine(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    try {
      const res = await api.createMedicine(token, {
        name: medName,
        dosage: medDosage,
        category: medCategory,
        stockCount: medStock,
        unit: medUnit,
        notes: medNotes,
      });
      setMedicines((prev) => [...prev, res.medicine].sort((a, b) => a.name.localeCompare(b.name)));
      setMedName('');
      setMedDosage('');
      setMedCategory('');
      setMedStock(0);
      setMedNotes('');
    } catch (err) {
      setSubmitError((err as Error).message);
    }
  }

  async function handleAdjustStock(item: MedicineItem, delta: number) {
    if (!token) return;
    const nextStock = Math.max(0, item.stockCount + delta);
    try {
      const res = await api.updateMedicine(token, item.id, { stockCount: nextStock });
      setMedicines((prev) => prev.map((m) => (m.id === item.id ? res.medicine : m)));
    } catch (err) {
      setSubmitError((err as Error).message);
    }
  }

  async function handleDeleteMedicine(id: string) {
    if (!token) return;
    try {
      await api.deleteMedicine(token, id);
      setMedicines((prev) => prev.filter((m) => m.id !== id));
    } catch (err) {
      setSubmitError((err as Error).message);
    }
  }

  async function handlePlumageImageUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !token) return;
    setUploadingFile(true);
    try {
      const res = await api.uploadFile(token, file, 'plumage');
      setPlumageImage(res.url);
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  }

  async function handleCreatePlumagePost(e: FormEvent, type: 'Report / News' | 'Contribution') {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await api.createPlumagePost(
        {
          postType: type,
          title: plumageTitle,
          content: plumageContent,
          imageUrl: plumageImage,
          authorName: plumageAuthor,
        },
        token
      );
      setPlumagePosts((prev) => [res.post, ...prev]);
      setPlumageTitle('');
      setPlumageContent('');
      setPlumageImage('');
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePublishContribution(id: string) {
    if (!token) return;
    try {
      const res = await api.updatePlumageStatus(token, id, 'Published');
      setPlumagePosts((prev) => prev.map((p) => (p.id === id ? res.post : p)));
    } catch (err) {
      setSubmitError((err as Error).message);
    }
  }

  const showAppointmentForm =
    !(portal === 'organizations' && selectedOrg === 'Plumage' && plumageMode !== 'Appointment');

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Navigation Column */}
        <aside className="lg:col-span-4 bg-white border border-stone-200 rounded-xl p-4 sm:p-5">
          {portal === 'cessca' && (
            <>
              <p className="text-xs font-medium text-stone-500">Division I</p>
              <h2 className="font-display text-2xl font-semibold text-stone-900 mt-0.5 mb-4">
                CESSCA Services
              </h2>
              <div className="space-y-1.5">
                {(
                  [
                    { id: 'Admission Center', desc: 'Admit students' },
                    { id: 'Scholarship Program', desc: 'Academic & Non-Academic Incentives' },
                    { id: 'Guidance', desc: 'Mental Problems · 4 Counselors' },
                    { id: 'Discipline', desc: 'Behavioral interventions' },
                    { id: 'Alumni Center', desc: 'Registration, Job & Company Network' },
                    { id: 'Clinic Center', desc: 'Inpatient, Outpatient & Medicines' },
                    { id: 'Good Moral', desc: 'Certificate request & appointment' },
                  ] as const
                )
                  .filter((item) => user?.role !== 'admin' || item.id === user.department)
                  .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCesscaOffice(item.id)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                      cesscaOffice === item.id
                        ? 'bg-emerald-900 text-white border-emerald-900'
                        : 'bg-stone-50 text-stone-800 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    <div className="text-sm font-semibold">{item.id}</div>
                    <div
                      className={`text-xs mt-0.5 ${
                        cesscaOffice === item.id ? 'text-emerald-100' : 'text-stone-500'
                      }`}
                    >
                      {item.desc}
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}

          {portal === 'sports' && (
            <>
              <p className="text-xs font-medium text-stone-500">Division II</p>
              <h2 className="font-display text-2xl font-semibold text-stone-900 mt-0.5 mb-2">
                Sports
              </h2>
              <p className="text-sm text-stone-600 leading-relaxed mb-4">
                Schedule athletic tryouts (new applicants or re-applications) and PTC E-sports team tryouts.
              </p>
              <div className="space-y-1.5">
                {SPORTS_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSportsOption(opt)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-lg border text-sm font-medium transition-colors ${
                      sportsOption === opt
                        ? 'bg-emerald-900 text-white border-emerald-900'
                        : 'bg-stone-50 text-stone-800 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </>
          )}

          {portal === 'culture' && (
            <>
              <p className="text-xs font-medium text-stone-500">Division III</p>
              <h2 className="font-display text-2xl font-semibold text-stone-900 mt-0.5 mb-2">
                Culture and the Arts
              </h2>
              <p className="text-sm text-stone-600 leading-relaxed mb-4">
                Select an official PTC cultural ensemble and choose Tryouts or Appointments.
              </p>
              <div className="space-y-1.5">
                {CULTURE_GROUPS.map((group) => (
                  <button
                    key={group}
                    type="button"
                    onClick={() => setCultureGroup(group)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-lg border text-sm font-medium transition-colors ${
                      cultureGroup === group
                        ? 'bg-emerald-900 text-white border-emerald-900'
                        : 'bg-stone-50 text-stone-800 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    {group}
                  </button>
                ))}
              </div>
            </>
          )}

          {portal === 'organizations' && (
            <>
              <p className="text-xs font-medium text-stone-500">Other Services</p>
              <h2 className="font-display text-2xl font-semibold text-stone-900 mt-0.5 mb-4">
                All Organizations
              </h2>
              <div className="space-y-1.5">
                {(
                  [
                    { id: 'SSC', desc: 'Supreme Student Council · General Appointment' },
                    { id: 'JPCS', desc: 'Junior Philippine Computer Society · Membership' },
                    { id: 'Plumage', desc: 'Contribution · Appointment · Report / News' },
                    { id: 'U.G', desc: 'Organization service request' },
                    { id: 'DLC', desc: 'Organization service request' },
                    { id: 'SF HDE', desc: 'Organization service request' },
                    { id: 'JPASADS', desc: 'Organization service request' },
                    { id: 'ATHLETES', desc: 'Organization service request' },
                    { id: 'IMAGE', desc: 'Organization service request' },
                  ] as const
                )
                  .filter((org) => {
                    if (user?.role !== 'admin') return true;
                    if (user.department === 'Organizations') {
                      return !['SSC', 'JPCS', 'Plumage'].includes(org.id);
                    }
                    return org.id === user.department;
                  })
                  .map((org) => (
                  <button
                    key={org.id}
                    type="button"
                    onClick={() => setSelectedOrg(org.id)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                      selectedOrg === org.id
                        ? 'bg-emerald-900 text-white border-emerald-900'
                        : 'bg-stone-50 text-stone-800 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    <div className="text-sm font-semibold">{org.id}</div>
                    <div
                      className={`text-xs mt-0.5 ${
                        selectedOrg === org.id ? 'text-emerald-100' : 'text-stone-500'
                      }`}
                    >
                      {org.desc}
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </aside>

        {/* Right Interactive Workspace */}
        <div className="lg:col-span-8 space-y-6">
          {/* Clinic Medicines Inventory Panel */}
          {portal === 'cessca' && cesscaOffice === 'Clinic Center' && (
            <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-stone-200">
                <div>
                  <h3 className="font-display text-xl font-semibold text-stone-900">
                    Clinic Center — Medicines Inventory
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Live medicine stock records stored in the portal database.
                  </p>
                </div>
              </div>

              {canManageClinic && (
                <form
                  onSubmit={handleAddMedicine}
                  className="mt-4 p-4 bg-stone-50 border border-stone-200 rounded-lg grid grid-cols-1 sm:grid-cols-6 gap-3"
                >
                  <input
                    type="text"
                    required
                    value={medName}
                    onChange={(e) => setMedName(e.target.value)}
                    placeholder="Medicine name"
                    className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={medDosage}
                    onChange={(e) => setMedDosage(e.target.value)}
                    placeholder="Dosage (e.g. 500mg)"
                    className="px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg"
                  />
                  <input
                    type="number"
                    min={0}
                    required
                    value={medStock}
                    onChange={(e) => setMedStock(Number(e.target.value))}
                    placeholder="Stock"
                    className="px-3 py-2 text-xs font-mono tabular-nums bg-white border border-stone-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={medUnit}
                    onChange={(e) => setMedUnit(e.target.value)}
                    placeholder="Unit"
                    className="px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-emerald-900 rounded-lg hover:bg-emerald-800"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </form>
              )}

              <div className="mt-4 overflow-x-auto">
                {loadingMedicines ? (
                  <p className="text-xs text-stone-500 py-4">Loading clinic medicines...</p>
                ) : medicines.length === 0 ? (
                  <p className="text-sm text-stone-500 py-4">
                    No medicines recorded yet. Clinic Center Admin or CESSCA Super Admin can add medicines above.
                  </p>
                ) : (
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-stone-200 text-xs text-stone-500">
                        <th className="py-2 pr-4 font-medium">Medicine</th>
                        <th className="py-2 pr-4 font-medium">Dosage</th>
                        <th className="py-2 pr-4 font-medium text-right">Stock</th>
                        {canManageClinic && <th className="py-2 text-right font-medium">Manage</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {medicines.map((med) => (
                        <tr key={med.id} className="border-b border-stone-100">
                          <td className="py-2.5 pr-4 font-medium text-stone-900">{med.name}</td>
                          <td className="py-2.5 pr-4 text-stone-600">{med.dosage || '—'}</td>
                          <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-stone-800">
                            {med.stockCount} {med.unit}
                          </td>
                          {canManageClinic && (
                            <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleAdjustStock(med, -1)}
                                className="px-2 py-0.5 text-xs border border-stone-300 rounded hover:bg-stone-100"
                              >
                                -1
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAdjustStock(med, 1)}
                                className="px-2 py-0.5 text-xs border border-stone-300 rounded hover:bg-stone-100"
                              >
                                +1
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteMedicine(med.id)}
                                aria-label={`Delete ${med.name}`}
                                className="p-1 text-stone-400 hover:text-red-700 align-middle"
                              >
                                <Trash2 className="w-3.5 h-3.5 inline" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* Plumage Switcher */}
          {portal === 'organizations' && selectedOrg === 'Plumage' && (
            <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-200">
                <div>
                  <h3 className="font-display text-2xl font-semibold text-stone-900">
                    Plumage
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Official student publication &amp; editorial services.
                  </p>
                </div>
                <div className="max-w-full overflow-x-auto overscroll-x-contain rounded-lg">
                  <div className="flex w-max items-center gap-1 rounded-lg bg-stone-100 p-1">
                    {(['Report / News', 'Contribution', 'Appointment'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setPlumageMode(tab)}
                        className={`min-h-11 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          plumageMode === tab
                            ? 'bg-white text-stone-900 border border-stone-200'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {plumageMode === 'Report / News' && (
                <div className="mt-5 space-y-6">
                  {canManagePlumage && (
                    <form
                      onSubmit={(e) => handleCreatePlumagePost(e, 'Report / News')}
                      className="p-4 bg-stone-50 border border-stone-200 rounded-lg space-y-3"
                    >
                      <p className="text-xs font-semibold text-stone-800">
                        Publish Official Plumage Report / News
                      </p>
                      <input
                        type="text"
                        required
                        value={plumageTitle}
                        onChange={(e) => setPlumageTitle(e.target.value)}
                        placeholder="Headline"
                        className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg"
                      />
                      <textarea
                        rows={3}
                        required
                        value={plumageContent}
                        onChange={(e) => setPlumageContent(e.target.value)}
                        placeholder="Article body or report summary..."
                        className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg"
                      />
                      <div className="flex items-center justify-between gap-3">
                        <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium bg-white border border-stone-300 rounded-lg cursor-pointer hover:bg-stone-100">
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>{uploadingFile ? 'Uploading...' : plumageImage ? 'Photo Ready' : 'Upload Photo'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={handlePlumageImageUpload}
                            className="sr-only"
                          />
                        </label>
                        <button
                          type="submit"
                          disabled={submitting}
                          className="px-4 py-2 text-xs font-semibold text-white bg-emerald-900 rounded-lg hover:bg-emerald-800"
                        >
                          Publish Report / News
                        </button>
                      </div>
                    </form>
                  )}

                  {loadingPlumage ? (
                    <p className="text-xs text-stone-500">Loading Plumage reports...</p>
                  ) : plumagePosts.length === 0 ? (
                    <p className="text-sm text-stone-500 py-4">
                      No Plumage reports or news articles published yet.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {plumagePosts.map((post) => (
                        <article
                          key={post.id}
                          className="p-4 border border-stone-200 rounded-lg space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
                            <span>
                              {post.postType} · {post.authorName} · {new Date(post.createdAt).toLocaleDateString()} · {post.status}
                            </span>
                            {canManagePlumage && post.status === 'Pending Review' && (
                              <button
                                type="button"
                                onClick={() => handlePublishContribution(post.id)}
                                className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-900 rounded hover:bg-emerald-800"
                              >
                                Approve &amp; Publish
                              </button>
                            )}
                          </div>
                          <h4 className="font-display text-lg font-semibold text-stone-900">
                            {post.title}
                          </h4>
                          {post.imageUrl && (
                            <img
                              src={post.imageUrl}
                              alt={post.title}
                              referrerPolicy="no-referrer"
                              className="w-full max-h-64 object-cover rounded-lg border border-stone-200"
                            />
                          )}
                          <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-line">
                            {post.content}
                          </p>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {plumageMode === 'Contribution' && (
                <form
                  onSubmit={(e) => handleCreatePlumagePost(e, 'Contribution')}
                  className="mt-5 space-y-4"
                >
                  <p className="text-sm text-stone-600">
                    Submit a written article, literary piece, or photojournalism contribution to Plumage for editorial review.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1.5">
                        Contributor Name
                      </label>
                      <input
                        type="text"
                        required
                        value={plumageAuthor}
                        onChange={(e) => setPlumageAuthor(e.target.value)}
                        placeholder="Your full name"
                        className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1.5">
                        Submission Title
                      </label>
                      <input
                        type="text"
                        required
                        value={plumageTitle}
                        onChange={(e) => setPlumageTitle(e.target.value)}
                        placeholder="Article or piece title"
                        className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1.5">
                      Contribution Content
                    </label>
                    <textarea
                      rows={5}
                      required
                      value={plumageContent}
                      onChange={(e) => setPlumageContent(e.target.value)}
                      placeholder="Write or paste your contribution here..."
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  {token && (
                    <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium bg-stone-100 border border-stone-200 rounded-lg cursor-pointer hover:bg-stone-200">
                      <ImagePlus className="w-4 h-4" />
                      <span>{uploadingFile ? 'Uploading...' : plumageImage ? 'Photo Attached' : 'Attach Photo (Optional)'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handlePlumageImageUpload}
                        className="sr-only"
                      />
                    </label>
                  )}
                  <div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-5 py-2.5 text-xs font-semibold text-white bg-emerald-900 rounded-lg hover:bg-emerald-800"
                    >
                      {submitting ? 'Submitting...' : 'Submit Contribution'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Unified Service Appointment / Registration Form */}
          {showAppointmentForm && (
            <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-6">
              <div className="pb-4 border-b border-stone-200">
                <p className="text-xs font-medium text-stone-500">
                  PTC Service Request &amp; Appointment Scheduler
                </p>
                <h3 className="font-display text-2xl font-semibold text-stone-900 mt-0.5">
                  {portal === 'cessca' && cesscaOffice}
                  {portal === 'sports' && 'Sports — Tryouts & E-sports'}
                  {portal === 'culture' && `Culture and the Arts — ${cultureGroup}`}
                  {portal === 'organizations' && `${selectedOrg} Service Request`}
                </h3>
              </div>

              {confirmedRef && (
                <div className="mt-4 p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-900 shrink-0 mt-0.5" />
                  <div className="text-xs sm:text-sm text-emerald-950">
                    <p className="font-semibold">
                      Submitted · Reference Code:{' '}
                      <span className="font-mono tabular-nums">{confirmedRef.referenceCode}</span>
                    </p>
                    <p className="mt-1 text-emerald-900">
                      {confirmedRef.serviceName}
                      {confirmedRef.subOption ? ` — ${confirmedRef.subOption}` : ''}
                      {confirmedRef.counselorName ? ` (${confirmedRef.counselorName})` : ''}.
                    </p>
                    {emailNotification && (
                      <p
                        className={`mt-2 ${emailNotification.sent ? 'text-emerald-800' : 'text-amber-800'}`}
                        role="status"
                      >
                        {emailNotification.sent
                          ? `Resend accepted the confirmation for delivery to ${applicantEmail}. Check Inbox and Spam.`
                          : emailNotification.message}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <form onSubmit={handleAppointmentSubmit} className="mt-5 space-y-4">
                {canSubmitForStudent && (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-950">
                    You are submitting on behalf of a student. Enter their details below; the student may be unable to access the website.
                  </p>
                )}
                {studentDetails &&
                  (!user.studentOrEmployeeId || !user.section || !user.fullName || !user.email) && (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                      Complete your name, institutional email, Student ID, and section in your Profile before submitting.
                    </p>
                  )}
                {/* Contextual Service Options */}
                {portal === 'cessca' && cesscaOffice === 'Scholarship Program' && (
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1.5">
                      Scholarship / Incentive Category
                    </label>
                    <select
                      value={scholarshipType}
                      onChange={(e) => setScholarshipType(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
                    >
                      {SCHOLARSHIP_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {portal === 'cessca' && cesscaOffice === 'Discipline' && (
                  <p className="text-xs text-stone-600 bg-stone-50 border border-stone-200 rounded-lg p-3">
                    Behavioral Intervention Desk: Schedule a behavioral intervention conference, counseling referral, or clearance consultation.
                  </p>
                )}

                {portal === 'cessca' && cesscaOffice === 'Alumni Center' && (
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1.5">
                      Alumni Center Request Type
                    </label>
                    <select
                      value={alumniOption}
                      onChange={(e) => setAlumniOption(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
                    >
                      {ALUMNI_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {portal === 'cessca' && cesscaOffice === 'Clinic Center' && (
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1.5">
                      Clinic Appointment Type
                    </label>
                    <select
                      value={clinicOption}
                      onChange={(e) => setClinicOption(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
                    >
                      {CLINIC_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {portal === 'sports' && (
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1.5">
                      Sport or E-sports Title
                    </label>
                    <input
                      type="text"
                      required
                      value={sportDiscipline}
                      onChange={(e) => setSportDiscipline(e.target.value)}
                      placeholder={
                        sportsOption === 'E-sports'
                          ? 'e.g. Mobile Legends, Valorant, League of Legends'
                          : 'e.g. Basketball, Volleyball, Badminton, Athletics'
                      }
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
                    />
                  </div>
                )}

                {portal === 'culture' && (
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-2">
                      Select Purpose for {cultureGroup}
                    </label>
                    <div className="flex items-center gap-2">
                      {CULTURE_ACTIONS.map((act) => (
                        <button
                          key={act}
                          type="button"
                          onClick={() => setCultureAction(act)}
                          className={`px-4 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                            cultureAction === act
                              ? 'bg-emerald-900 text-white border-emerald-900'
                              : 'bg-stone-50 text-stone-800 border-stone-200 hover:bg-stone-100'
                          }`}
                        >
                          {act}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1.5">Full Name</label>
                    <input
                      type="text"
                      required
                      maxLength={160}
                      readOnly={studentDetails}
                      value={applicantName}
                      onChange={(e) => setApplicantName(e.target.value)}
                      placeholder="Student / Applicant full name"
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg read-only:bg-stone-100 focus:outline-none focus:border-emerald-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1.5">
                      Institutional Gmail
                    </label>
                    <input
                      type="email"
                      required
                      maxLength={254}
                      readOnly={studentDetails}
                      value={applicantEmail}
                      onChange={(e) => setApplicantEmail(e.target.value)}
                      placeholder={`student@${INSTITUTIONAL_EMAIL_DOMAIN}`}
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg read-only:bg-stone-100 focus:outline-none focus:border-emerald-900"
                    />
                    <p className="mt-1 text-xs text-stone-500">
                      Use an address ending in @{INSTITUTIONAL_EMAIL_DOMAIN}.
                    </p>
                    {studentDetails && (
                      <p className="mt-1 text-xs text-stone-500">
                        Confirmation and request updates will be sent to this address.
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1.5">
                      Student ID #
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={64}
                      readOnly={studentDetails}
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      placeholder="e.g. 2026-0142"
                      className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg read-only:bg-stone-100 focus:outline-none focus:border-emerald-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1.5">
                      Section
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      readOnly={studentDetails}
                      value={applicantSection}
                      onChange={(e) => setApplicantSection(e.target.value)}
                      placeholder="Student section"
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg read-only:bg-stone-100 focus:outline-none focus:border-emerald-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1.5">
                      Preferred Date
                    </label>
                    <input
                      type="date"
                      value={preferredDate}
                      onChange={(e) => setPreferredDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1.5">
                      Preferred Time
                    </label>
                    <select
                      required
                      value={preferredTime}
                      onChange={(e) => setPreferredTime(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-emerald-900"
                    >
                      <option value="" disabled>
                        Select an available time
                      </option>
                      {AVAILABLE_APPOINTMENT_TIMES.map((time) => (
                        <option key={time.value} value={time.value}>
                          {time.label}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-xs text-stone-500">Available every day from 8:00 AM to 5:00 PM.</p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">
                    Details / Notes / Program &amp; Year Level
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Provide relevant details for this request or appointment..."
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
                  <div>
                    {token ? (
                      <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-stone-700 bg-stone-100 border border-stone-200 rounded-lg cursor-pointer hover:bg-stone-200 transition-colors">
                        <ImagePlus className="w-4 h-4" />
                        <span>
                          {uploadingFile
                            ? 'Uploading...'
                            : attachmentUrl
                              ? 'Document Attached'
                              : 'Attach Supporting File (Optional)'}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,application/pdf"
                          onChange={handleAttachmentUpload}
                          disabled={uploadingFile}
                          className="sr-only"
                        />
                      </label>
                    ) : (
                      <span className="text-xs text-stone-500">
                        Sign in at the top to track appointments and attach files.
                      </span>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || uploadingFile}
                    className="px-6 py-2.5 text-sm font-semibold text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors"
                  >
                    {submitting ? 'Submitting...' : 'Submit Request'}
                  </button>
                </div>

                {submitError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {submitError}
                  </p>
                )}
              </form>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
