import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { CheckCircle2, Save, Send, Upload, AlertTriangle } from 'lucide-react';
import PortalLayout from '@/components/PortalLayout';
import RecaptchaBox, { executeRecaptcha } from '@/components/RecaptchaBox';
import { usePortal } from '@/lib/store';
import { DsaCategory, validatePanForCategory } from '@/lib/types';

export default function RegisterPage() {
  const router = useRouter();
  const { user, role, saveDsa, uploadDocument } = usePortal();

  const [fullName, setFullName] = useState('');
  const [category, setCategory] = useState<DsaCategory>('Individual');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [pan, setPan] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [kycFileName, setKycFileName] = useState('');
  const [kycDocId, setKycDocId] = useState('');
  const [chequeFileName, setChequeFileName] = useState('');
  const [chequeDocId, setChequeDocId] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState<'PAN' | 'CHEQUE' | null>(null);

  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedRef, setSavedRef] = useState<{ ref: string; isDraft: boolean } | null>(null);

  // Pre-fill signed-in DSA partner's email so their submission links to My Status automatically
  useEffect(() => {
    if (user && role === 'DSA' && !email) {
      setEmail(user.email);
      if (!fullName && user.name) setFullName(user.name);
    }
  }, [user, role, email, fullName]);

  const panCheck = validatePanForCategory(pan, category);

  const handleDocUpload = async (
    file: File | undefined,
    docType: 'PAN' | 'CHEQUE'
  ) => {
    if (!file) return;
    setSubmitError('');
    setUploadingDoc(docType);
    const res = await uploadDocument(file, docType);
    setUploadingDoc(null);
    if (!res.ok || !res.id) {
      setSubmitError(res.error || 'Failed to upload document.');
      return;
    }
    if (docType === 'PAN') {
      setKycFileName(res.fileName || file.name);
      setKycDocId(res.id);
    } else {
      setChequeFileName(res.fileName || file.name);
      setChequeDocId(res.id);
    }
  };

  const handleSubmit = async (e: React.FormEvent, asDraft: boolean) => {
    e.preventDefault();
    setSubmitError('');
    setSaving(true);

    let captchaToken: string | undefined;
    if (process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY) {
      try {
        const token = await executeRecaptcha('register_dsa');
        if (!token) {
          setSaving(false);
          setSubmitError('Could not complete Google reCAPTCHA check. Please try again.');
          return;
        }
        captchaToken = token;
      } catch {
        setSaving(false);
        setSubmitError('Google reCAPTCHA check failed. Please refresh and try again.');
        return;
      }
    }

    const result = await saveDsa(
      {
        fullName,
        category,
        email,
        phone,
        pan: pan.toUpperCase(),
        businessName: businessName || fullName,
        city,
        address,
        bankName,
        bankAccountNumber,
        ifsc: ifsc.toUpperCase(),
        kycFileName: kycFileName || undefined,
        kycDocId: kycDocId || undefined,
        chequeFileName: chequeFileName || undefined,
        chequeDocId: chequeDocId || undefined,
        panEntityType: panCheck.valid ? panCheck.entityType : undefined,
      },
      asDraft,
      captchaToken
    );
    setSaving(false);
    if (!result.ok || !result.member) {
      setSubmitError(result.error || 'Failed to save DSA record.');
      return;
    }
    setSavedRef({ ref: result.member.referenceNo, isDraft: asDraft });
  };

  if (savedRef) {
    return (
      <PortalLayout title="Registration Saved" allowPublic>
        <div
          className="card"
          style={{ maxWidth: 540, margin: '2rem auto', textAlign: 'center', padding: '2.25rem' }}
        >
          <CheckCircle2 size={48} color="#15803d" style={{ margin: '0 auto 0.9rem' }} />
          <h2 style={{ margin: '0 0 0.4rem' }}>
            {savedRef.isDraft ? 'Draft Saved' : 'DSA Application Submitted'}
          </h2>
          <p className="muted" style={{ marginBottom: '1.25rem' }}>
            Reference Number: <strong className="mono">{savedRef.ref}</strong>
          </p>
          <button type="button" className="btn btn-primary" onClick={() => router.push('/')}>
            Back to DSA Network
          </button>
        </div>
      </PortalLayout>
    );
  }

  return (
    <PortalLayout title="Register DSA Partner" allowPublic>
      <form className="card" onSubmit={(e) => handleSubmit(e, false)}>
        <div className="card-header">
          <div>
            <h2 className="card-title">DSA Registration Form</h2>
            <p className="card-subtitle">
              Fill in partner, business, and bank details. You can save as a draft or submit for approval.
            </p>
          </div>
        </div>

        {submitError && (
          <div className="alert alert-danger" role="alert">
            <span>{submitError}</span>
          </div>
        )}

        <div className="form-grid">
          <div className="field">
            <label htmlFor="fullName">
              Full Name <span className="req">*</span>
            </label>
            <span className="field-hint">As per PAN card.</span>
            <input
              id="fullName"
              type="text"
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              data-error="fullName-err"
            />
            <div id="fullName-err" className="error-msg">
              <span role="img" aria-label="Error">❌</span> Please enter the full name.
            </div>
          </div>

          <div className="field">
            <label htmlFor="category">
              Category <span className="req">*</span>
            </label>
            <span className="field-hint">Individual or business type.</span>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value as DsaCategory)}
            >
              <option value="Individual">Individual</option>
              <option value="Proprietorship">Proprietorship</option>
              <option value="Partnership">Partnership</option>
              <option value="LLP">LLP</option>
              <option value="Company">Company</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="email">
              Email <span className="req">*</span>
            </label>
            <span className="field-hint">Format: name@company.in</span>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              data-error="email-err"
            />
            <div id="email-err" className="error-msg">
              <span role="img" aria-label="Error">❌</span> Enter a valid email address.
            </div>
          </div>

          <div className="field">
            <label htmlFor="phone">
              Mobile Number <span className="req">*</span>
            </label>
            <span className="field-hint">10-digit Indian mobile number.</span>
            <input
              id="phone"
              type="text"
              inputMode="numeric"
              pattern="[6-9][0-9]{9}"
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
              required
              data-error="phone-err"
            />
            <div id="phone-err" className="error-msg">
              <span role="img" aria-label="Error">❌</span> Enter a valid 10-digit mobile number.
            </div>
          </div>

          <div className="field">
            <label htmlFor="pan">
              PAN Number <span className="req">*</span>
            </label>
            <span className="field-hint">10 characters (e.g., ABCDE1234F). Entity code checked automatically.</span>
            <input
              id="pan"
              type="text"
              pattern="[A-Za-z]{5}[0-9]{4}[A-Za-z]{1}"
              maxLength={10}
              value={pan}
              onChange={(e) => setPan(e.target.value.toUpperCase())}
              required
              data-error="pan-err"
            />
            <div id="pan-err" className="error-msg">
              <span role="img" aria-label="Error">❌</span> PAN must match ABCDE1234F format.
            </div>
            {panCheck.valid && !panCheck.warning && (
              <div style={{ fontSize: '0.78rem', color: 'var(--status-success)', marginTop: 4 }}>
                ✓ Valid PAN structure ({panCheck.entityType})
              </div>
            )}
            {panCheck.valid && panCheck.warning && (
              <div style={{ fontSize: '0.78rem', color: 'var(--status-warn)', marginTop: 4 }}>
                <AlertTriangle size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                {panCheck.warning}
              </div>
            )}
          </div>

          <div className="field">
            <label htmlFor="businessName">
              Business Name <span className="req">*</span>
            </label>
            <span className="field-hint">Company or trade name.</span>
            <input
              id="businessName"
              type="text"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              required
              data-error="biz-err"
            />
            <div id="biz-err" className="error-msg">
              <span role="img" aria-label="Error">❌</span> Business name is required.
            </div>
          </div>

          <div className="field">
            <label htmlFor="city">
              City <span className="req">*</span>
            </label>
            <span className="field-hint">Operating city.</span>
            <input
              id="city"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="address">
              Address <span className="req">*</span>
            </label>
            <span className="field-hint">Office or residential address.</span>
            <input
              id="address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="bankName">
              Bank Name <span className="req">*</span>
            </label>
            <span className="field-hint">e.g., HDFC Bank, SBI, ICICI Bank.</span>
            <input
              id="bankName"
              type="text"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="bankAccountNumber">
              Bank Account Number <span className="req">*</span>
            </label>
            <span className="field-hint">Masked in directory views.</span>
            <input
              id="bankAccountNumber"
              type="text"
              inputMode="numeric"
              value={bankAccountNumber}
              onChange={(e) => setBankAccountNumber(e.target.value.replace(/\D/g, ''))}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="ifsc">
              IFSC Code <span className="req">*</span>
            </label>
            <span className="field-hint">11-character IFSC (e.g., HDFC0000143).</span>
            <input
              id="ifsc"
              type="text"
              pattern="[A-Za-z]{4}0[A-Za-z0-9]{6}"
              maxLength={11}
              value={ifsc}
              onChange={(e) => setIfsc(e.target.value.toUpperCase())}
              required
              data-error="ifsc-err"
            />
            <div id="ifsc-err" className="error-msg">
              <span role="img" aria-label="Error">❌</span> Enter a valid 11-character IFSC code.
            </div>
          </div>

          <div className="field">
            <label>Documents (Optional — PDF, JPG, PNG up to 3.5 MB)</label>
            <span className="field-hint">Files are uploaded securely so Admin can preview them.</span>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} />{' '}
                {uploadingDoc === 'PAN'
                  ? 'Uploading PAN...'
                  : kycDocId
                  ? `✓ ${kycFileName}`
                  : 'Upload PAN Proof'}
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  style={{ display: 'none' }}
                  onChange={(e) => handleDocUpload(e.target.files?.[0], 'PAN')}
                />
              </label>
              <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} />{' '}
                {uploadingDoc === 'CHEQUE'
                  ? 'Uploading Cheque...'
                  : chequeDocId
                  ? `✓ ${chequeFileName}`
                  : 'Upload Cheque'}
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  style={{ display: 'none' }}
                  onChange={(e) => handleDocUpload(e.target.files?.[0], 'CHEQUE')}
                />
              </label>
            </div>
          </div>
        </div>

        <hr className="divider" />
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <RecaptchaBox />
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginLeft: 'auto' }}>
            <button
              type="button"
              className="btn btn-outline"
              disabled={saving}
              onClick={(e) => handleSubmit(e, true)}
            >
              <Save size={16} /> Save Draft
            </button>
            <button type="submit" className="btn btn-teal" disabled={saving}>
              <Send size={16} /> {saving ? 'Saving...' : 'Submit Application'}
            </button>
          </div>
        </div>
      </form>
    </PortalLayout>
  );
}
