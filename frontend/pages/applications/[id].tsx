import React, { useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  FileText,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import PortalLayout from '@/components/PortalLayout';
import NativeModal from '@/components/NativeModal';
import { usePortal } from '@/lib/store';
import { maskAccountNumber, maskPan, statusBadgeClass, validatePanForCategory } from '@/lib/types';

export default function DsaDetailPage() {
  const router = useRouter();
  const { id } = router.query;
  const { user, role, dsas, updateStatus, markPanVerified, getDocumentUrl } = usePortal();

  const dsa = dsas.find((d) => d.id === id);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  if (!dsa) {
    return (
      <PortalLayout title="DSA Not Found">
        <div className="card">
          <p>DSA record not found.</p>
          <Link href="/" className="btn btn-outline">
            <ArrowLeft size={15} /> Back to Home
          </Link>
        </div>
      </PortalLayout>
    );
  }

  if (role === 'DSA' && user && dsa.email.toLowerCase() !== user.email.toLowerCase()) {
    return (
      <PortalLayout title="Access Denied">
        <div className="card">
          <p>You can only view your own DSA partner profile.</p>
          <Link href="/" className="btn btn-outline">
            <ArrowLeft size={15} /> Back to My Status
          </Link>
        </div>
      </PortalLayout>
    );
  }

  const panCheck = validatePanForCategory(dsa.pan, dsa.category);

  return (
    <PortalLayout title={dsa.fullName}>
      <div
        style={{
          marginBottom: '1rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <Link href="/" className="btn btn-outline btn-sm">
          <ArrowLeft size={15} /> Back to DSA Network
        </Link>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span className={`badge ${statusBadgeClass(dsa.status)}`}>{dsa.status}</span>
          {dsa.dsaCode && <span className="badge badge-active mono">{dsa.dsaCode}</span>}
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">{dsa.businessName}</h2>
            <p className="card-subtitle">
              Ref: <span className="mono">{dsa.referenceNo}</span> • {dsa.category} • {dsa.city}
            </p>
          </div>
          {role === 'ADMIN' && dsa.status !== 'Active' && (
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="btn btn-teal btn-sm"
                onClick={() => updateStatus(dsa.id, 'Active', 'Approved by Admin')}
              >
                <CheckCircle2 size={15} /> Approve &amp; Generate Code
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setRejectOpen(true)}
              >
                <XCircle size={15} /> Reject
              </button>
            </div>
          )}
        </div>

        <div className="form-grid" style={{ fontSize: '0.9rem', lineHeight: 1.9 }}>
          <div>
            <div><strong>Full Name:</strong> {dsa.fullName}</div>
            <div><strong>Email:</strong> {dsa.email}</div>
            <div><strong>Mobile:</strong> +91 {dsa.phone}</div>
            <div><strong>PAN:</strong> <span className="mono">{role === 'ADMIN' ? dsa.pan : maskPan(dsa.pan)}</span></div>
            <div><strong>Address:</strong> {dsa.address}</div>
          </div>
          <div>
            <div><strong>Bank Name:</strong> {dsa.bankName}</div>
            <div><strong>Account Number:</strong> <span className="mono">{maskAccountNumber(dsa.bankAccountNumber)}</span></div>
            <div><strong>IFSC Code:</strong> <span className="mono">{dsa.ifsc}</span></div>
            <div>
              <strong>Documents:</strong>{' '}
              {dsa.kycDocId || dsa.chequeDocId || dsa.kycFileName || dsa.chequeFileName ? (
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                  {dsa.kycDocId ? (
                    <a
                      href={getDocumentUrl(dsa.kycDocId)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-outline btn-sm"
                    >
                      <FileText size={13} /> View PAN ({dsa.kycFileName || 'File'}) <ExternalLink size={12} />
                    </a>
                  ) : dsa.kycFileName ? (
                    <span className="muted">{dsa.kycFileName} (name only)</span>
                  ) : null}
                  {dsa.chequeDocId ? (
                    <a
                      href={getDocumentUrl(dsa.chequeDocId)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-outline btn-sm"
                    >
                      <FileText size={13} /> View Cheque ({dsa.chequeFileName || 'File'}) <ExternalLink size={12} />
                    </a>
                  ) : dsa.chequeFileName ? (
                    <span className="muted">{dsa.chequeFileName} (name only)</span>
                  ) : null}
                </div>
              ) : (
                'None uploaded'
              )}
            </div>
            {dsa.remarks && (
              <div><strong>Remarks:</strong> {dsa.remarks}</div>
            )}
          </div>
        </div>
      </div>

      {/* Free Official KYC Verification Card */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">
              <ShieldCheck size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              PAN &amp; Aadhaar KYC Verification (Free Official Channels)
            </h3>
            <p className="card-subtitle">
              Cross-check PAN on the official Income Tax portal and review UIDAI Offline XML Aadhaar verification.
            </p>
          </div>
        </div>

        <div className="form-grid" style={{ fontSize: '0.88rem' }}>
          <div style={{ padding: '0.9rem', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <strong>PAN Verification</strong>
              <span className={`badge ${dsa.panVerifiedByAdmin ? 'badge-active' : 'badge-clarification'}`}>
                {dsa.panVerifiedByAdmin ? 'Verified' : 'Pending Check'}
              </span>
            </div>
            <div className="muted" style={{ fontSize: '0.82rem', marginBottom: '0.65rem' }}>
              Entity Type: <strong>{dsa.panEntityType || panCheck.entityType || '—'}</strong>
              {panCheck.warning && (
                <div style={{ color: 'var(--status-warn)', marginTop: 3 }}>{panCheck.warning}</div>
              )}
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <a
                href="https://eportal.incometax.gov.in/iec/foservices/#/pre-login/verifyYourPAN"
                target="_blank"
                rel="noreferrer"
                className="btn btn-outline btn-sm"
              >
                Verify on Income Tax Portal <ExternalLink size={13} />
              </a>
              {role === 'ADMIN' && (
                <button
                  type="button"
                  className={dsa.panVerifiedByAdmin ? 'btn btn-outline btn-sm' : 'btn btn-teal btn-sm'}
                  onClick={() => markPanVerified(dsa.id, !dsa.panVerifiedByAdmin)}
                >
                  {dsa.panVerifiedByAdmin ? 'Unmark Verified' : 'Mark PAN Verified'}
                </button>
              )}
            </div>
          </div>

          <div style={{ padding: '0.9rem', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <strong>Aadhaar Verification (UIDAI Offline XML)</strong>
              <span className={`badge ${dsa.aadhaarVerified ? 'badge-active' : 'badge-draft'}`}>
                {dsa.aadhaarVerified ? 'Verified via XML' : 'Not Uploaded'}
              </span>
            </div>
            <div className="muted" style={{ fontSize: '0.82rem', marginBottom: '0.65rem' }}>
              {dsa.aadhaarVerified ? (
                <>
                  Masked Aadhaar: <strong className="mono">{dsa.aadhaarMasked}</strong>
                  {dsa.aadhaarName && <> • UIDAI Name: <strong>{dsa.aadhaarName}</strong></>}
                </>
              ) : (
                'DSA has not uploaded a UIDAI Offline e-KYC XML file yet.'
              )}
            </div>
            <a
              href="https://myaadhaar.uidai.gov.in/check-aadhaar-validity"
              target="_blank"
              rel="noreferrer"
              className="btn btn-outline btn-sm"
            >
              myAadhaar Validity Check <ExternalLink size={13} />
            </a>
          </div>
        </div>
      </div>

      <NativeModal
        open={rejectOpen}
        title={`Reject ${dsa.fullName}`}
        onClose={() => setRejectOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn-outline"
              autoFocus
              onClick={() => setRejectOpen(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                updateStatus(dsa.id, 'Rejected', rejectReason.trim() || 'Rejected by Admin');
                setRejectOpen(false);
                setRejectReason('');
              }}
            >
              Confirm Reject
            </button>
          </>
        }
      >
        <div className="field">
          <label htmlFor="reject-reason">Reason for Rejection</label>
          <textarea
            id="reject-reason"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Optional rejection reason..."
          />
        </div>
      </NativeModal>
    </PortalLayout>
  );
}
