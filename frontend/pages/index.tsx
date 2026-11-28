import React, { useState } from 'react';
import Link from 'next/link';
import { UserPlus, ArrowRight, Check, X, Users } from 'lucide-react';
import PortalLayout from '@/components/PortalLayout';
import { usePortal } from '@/lib/store';
import { DsaStatus, maskAccountNumber, maskPan, statusBadgeClass } from '@/lib/types';

export default function HomePage() {
  const { user, role, dsas, updateStatus } = usePortal();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | DsaStatus>('ALL');

  // ==================== DSA PARTNER VIEW ====================
  if (role === 'DSA') {
    const myProfile = dsas.find(
      (d) => user && d.email.toLowerCase() === user.email.toLowerCase()
    );

    if (!myProfile) {
      return (
        <PortalLayout title="My DSA Status">
          <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.5rem' }}>
            <Users size={40} color="var(--text-muted)" style={{ margin: '0 auto 0.75rem' }} />
            <h2 style={{ margin: '0 0 0.4rem' }}>No DSA Profile Found</h2>
            <p className="muted" style={{ maxWidth: 420, margin: '0 auto 1.25rem', fontSize: '0.9rem' }}>
              No registration is linked to <strong>{user?.email}</strong> yet. Complete the registration form to join the Ramoli Finance DSA network.
            </p>
            <Link href="/register" className="btn btn-teal">
              <UserPlus size={16} /> Register as DSA
            </Link>
          </div>
        </PortalLayout>
      );
    }

    return (
      <PortalLayout title="My DSA Status">
        <div
          className="card"
          style={{
            marginBottom: '1.25rem',
            background: 'linear-gradient(135deg, #0b1f3a, #13365e)',
            color: '#fff',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '1rem',
            }}
          >
            <div>
              <div style={{ fontSize: '0.78rem', color: '#94a3b8', textTransform: 'uppercase' }}>
                Ramoli Finance DSA Partner
              </div>
              <h2 style={{ margin: '0.25rem 0 0.3rem', fontSize: '1.35rem' }}>
                {myProfile.fullName}
              </h2>
              <div style={{ fontSize: '0.88rem', color: '#cbd5e1' }}>
                {myProfile.businessName} • {myProfile.city}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.75rem', color: '#cbd5e1', marginBottom: 4 }}>DSA Code</div>
              <div
                className="mono"
                style={{
                  fontSize: '1.1rem',
                  fontWeight: 800,
                  color: '#f8d58c',
                  background: 'rgba(255,255,255,0.1)',
                  padding: '0.45rem 0.85rem',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                {myProfile.dsaCode || 'Pending Approval'}
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Partner Profile</h3>
              <p className="card-subtitle">Ref: {myProfile.referenceNo}</p>
            </div>
            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
              <span className={`badge ${statusBadgeClass(myProfile.status)}`}>
                {myProfile.status}
              </span>
              <Link href="/register" className="btn btn-teal btn-sm">
                <UserPlus size={14} /> New Registration
              </Link>
            </div>
          </div>

          <div className="form-grid" style={{ fontSize: '0.9rem', lineHeight: 1.8 }}>
            <div>
              <div><strong>Category:</strong> {myProfile.category}</div>
              <div><strong>Email:</strong> {myProfile.email}</div>
              <div><strong>Mobile:</strong> +91 {myProfile.phone}</div>
              <div><strong>PAN:</strong> <span className="mono">{maskPan(myProfile.pan)}</span></div>
            </div>
            <div>
              <div><strong>Bank:</strong> {myProfile.bankName}</div>
              <div><strong>Account:</strong> <span className="mono">{maskAccountNumber(myProfile.bankAccountNumber)}</span></div>
              <div><strong>IFSC:</strong> <span className="mono">{myProfile.ifsc}</span></div>
              <div><strong>Address:</strong> {myProfile.address}</div>
            </div>
          </div>
        </div>
      </PortalLayout>
    );
  }

  // ==================== ADMIN: DSA NETWORK DIRECTORY ====================
  const total = dsas.length;
  const activeCount = dsas.filter((d) => d.status === 'Active').length;
  const pendingCount = dsas.filter((d) => d.status === 'Pending').length;
  const draftCount = dsas.filter((d) => d.status === 'Draft').length;

  const filtered = dsas.filter((d) => {
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      d.fullName.toLowerCase().includes(q) ||
      d.businessName.toLowerCase().includes(q) ||
      d.city.toLowerCase().includes(q) ||
      (d.dsaCode || '').toLowerCase().includes(q) ||
      d.referenceNo.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'ALL' || d.status === statusFilter;
    return matchesQ && matchesStatus;
  });

  return (
    <PortalLayout title="DSA Network Directory">
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Total DSAs</span>
          <span className="kpi-value">{total}</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Active Partners</span>
          <span className="kpi-value" style={{ color: 'var(--status-success)' }}>
            {activeCount}
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Pending Approval</span>
          <span className="kpi-value" style={{ color: 'var(--status-warn)' }}>
            {pendingCount}
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Drafts</span>
          <span className="kpi-value" style={{ color: 'var(--text-secondary)' }}>
            {draftCount}
          </span>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">All DSA Partners</h2>
            <p className="card-subtitle">
              Search DSAs, view generated DSA codes, or approve/reject pending registrations.
            </p>
          </div>
          <Link href="/register" className="btn btn-teal">
            <UserPlus size={16} /> Add New DSA
          </Link>
        </div>

        <div className="toolbar">
          <input
            type="search"
            className="search-input"
            placeholder="Search name, business, city, DSA code..."
            aria-label="Search DSA network"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="filter-select"
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | DsaStatus)}
          >
            <option value="ALL">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Pending">Pending</option>
            <option value="Draft">Draft</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
            <Users size={36} color="var(--text-muted)" style={{ margin: '0 auto 0.6rem' }} />
            <div style={{ fontWeight: 600, marginBottom: '0.3rem' }}>
              {dsas.length === 0 ? 'No DSA partners registered yet' : 'No matching DSA partners'}
            </div>
            <p className="muted" style={{ fontSize: '0.86rem', margin: '0 0 1rem' }}>
              {dsas.length === 0
                ? 'Start by adding your first DSA partner to the network.'
                : 'Try adjusting your search query or status filter.'}
            </p>
            {dsas.length === 0 && (
              <Link href="/register" className="btn btn-teal btn-sm">
                <UserPlus size={15} /> Add First DSA
              </Link>
            )}
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="dsa-network-caption"
            className="table-wrapper"
          >
            <table className="data-table">
              <caption id="dsa-network-caption">
                Showing {filtered.length} of {dsas.length} DSA partners
              </caption>
              <thead>
                <tr>
                  <th>DSA Code / Ref</th>
                  <th>Partner &amp; Business</th>
                  <th>City</th>
                  <th>PAN</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((dsa) => (
                  <tr key={dsa.id}>
                    <th className="mono">{dsa.dsaCode || dsa.referenceNo}</th>
                    <td data-label="Partner & Business">
                      <div style={{ fontWeight: 600 }}>{dsa.fullName}</div>
                      <div className="muted" style={{ fontSize: '0.78rem' }}>
                        {dsa.businessName} • {dsa.category}
                      </div>
                    </td>
                    <td data-label="City">{dsa.city}</td>
                    <td data-label="PAN" className="mono">
                      {maskPan(dsa.pan)}
                    </td>
                    <td data-label="Status">
                      <span className={`badge ${statusBadgeClass(dsa.status)}`}>{dsa.status}</span>
                    </td>
                    <td data-label="Actions">
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        {dsa.status === 'Pending' && (
                          <>
                            <button
                              type="button"
                              className="btn btn-teal btn-sm"
                              onClick={() => updateStatus(dsa.id, 'Active', 'Approved by Admin')}
                              title="Approve & generate DSA code"
                            >
                              <Check size={14} /> Approve
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => updateStatus(dsa.id, 'Rejected', 'Rejected by Admin')}
                              title="Reject application"
                            >
                              <X size={14} />
                            </button>
                          </>
                        )}
                        <Link href={`/applications/${dsa.id}`} className="btn btn-outline btn-sm">
                          View <ArrowRight size={13} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
