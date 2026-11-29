import React, { useState } from 'react';
import Link from 'next/link';
import { UserPlus, ArrowRight, Check, X, Users, PlusCircle } from 'lucide-react';
import PortalLayout from '@/components/PortalLayout';
import NativeModal from '@/components/NativeModal';
import { usePortal } from '@/lib/store';
import {
  DsaStatus,
  LoanType,
  leadStatusBadgeClass,
  maskAccountNumber,
  maskPan,
  statusBadgeClass,
} from '@/lib/types';

export default function HomePage() {
  const { user, role, dsas, leads, updateStatus, createLead } = usePortal();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | DsaStatus>('ALL');

  // Add Lead modal state (for Active DSA Partner)
  const [leadModalOpen, setLeadModalOpen] = useState(false);
  const [loanType, setLoanType] = useState<LoanType>('Personal Loan');
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [loanAmount, setLoanAmount] = useState('');
  const [leadCity, setLeadCity] = useState('');
  const [leadNotes, setLeadNotes] = useState('');
  const [leadSaving, setLeadSaving] = useState(false);
  const [leadError, setLeadError] = useState('');

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeadError('');
    setLeadSaving(true);
    const res = await createLead({
      loanType,
      loanAmount: Number(loanAmount),
      customerName,
      customerMobile,
      city: leadCity,
      notes: leadNotes || undefined,
    });
    setLeadSaving(false);
    if (!res.ok) {
      setLeadError(res.error || 'Could not submit lead.');
      return;
    }
    setCustomerName('');
    setCustomerMobile('');
    setLoanAmount('');
    setLeadCity('');
    setLeadNotes('');
    setLeadModalOpen(false);
  };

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

    const myStats = myProfile.leadStats || { total: 0, personalLoan: 0, msmeLoan: 0, goldLoan: 0 };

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

        {/* Lead Stats for Active DSA */}
        {myProfile.status === 'Active' && (
          <>
            <div className="kpi-grid">
              <div className="kpi-card">
                <span className="kpi-label">Total Leads</span>
                <span className="kpi-value">{myStats.total}</span>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">Personal Loan</span>
                <span className="kpi-value" style={{ color: 'var(--status-info)' }}>
                  {myStats.personalLoan}
                </span>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">MSME Loan</span>
                <span className="kpi-value" style={{ color: 'var(--brand-teal)' }}>
                  {myStats.msmeLoan}
                </span>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">Gold Loan</span>
                <span className="kpi-value" style={{ color: 'var(--brand-gold)' }}>
                  {myStats.goldLoan}
                </span>
              </div>
            </div>

            <div className="card" style={{ marginBottom: '1.25rem' }}>
              <div className="card-header">
                <div>
                  <h3 className="card-title">My Generated Leads</h3>
                  <p className="card-subtitle">
                    Submit customer leads for Personal Loan, MSME Loan, or Gold Loan.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-teal btn-sm"
                  onClick={() => {
                    setLeadError('');
                    setLeadCity(myProfile.city || '');
                    setLeadModalOpen(true);
                  }}
                >
                  <PlusCircle size={15} /> Add New Lead
                </button>
              </div>

              {leads.length === 0 ? (
                <p className="muted" style={{ margin: '0.5rem 0 0', fontSize: '0.88rem' }}>
                  No leads generated yet. Click <strong>Add New Lead</strong> to submit your first customer lead.
                </p>
              ) : (
                <div tabIndex={0} role="region" aria-labelledby="my-leads-cap" className="table-wrapper">
                  <table className="data-table">
                    <caption id="my-leads-cap">My Leads ({leads.length})</caption>
                    <thead>
                      <tr>
                        <th>Lead Ref</th>
                        <th>Customer</th>
                        <th>Loan Type</th>
                        <th>Amount (₹)</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {leads.map((lead) => (
                        <tr key={lead.id}>
                          <th className="mono">{lead.leadRef}</th>
                          <td data-label="Customer">
                            <div style={{ fontWeight: 600 }}>{lead.customerName}</div>
                            <div className="muted" style={{ fontSize: '0.78rem' }}>
                              +91 {lead.customerMobile} • {lead.city}
                            </div>
                          </td>
                          <td data-label="Loan Type">{lead.loanType}</td>
                          <td data-label="Amount (₹)" className="mono">
                            ₹{lead.loanAmount.toLocaleString('en-IN')}
                          </td>
                          <td data-label="Status">
                            <span className={`badge ${leadStatusBadgeClass(lead.status)}`}>
                              {lead.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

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
              <Link href="/register" className="btn btn-outline btn-sm">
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

        <NativeModal
          open={leadModalOpen}
          title="Submit New Customer Lead"
          onClose={() => setLeadModalOpen(false)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-outline"
                autoFocus
                onClick={() => setLeadModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" form="add-lead-form" className="btn btn-teal" disabled={leadSaving}>
                {leadSaving ? 'Submitting...' : 'Submit Lead'}
              </button>
            </>
          }
        >
          <form id="add-lead-form" onSubmit={handleCreateLead} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {leadError && (
              <div className="alert alert-danger" role="alert">
                <span>{leadError}</span>
              </div>
            )}
            <div className="field">
              <label htmlFor="lead-loan-type">Loan Type <span className="req">*</span></label>
              <select
                id="lead-loan-type"
                value={loanType}
                onChange={(e) => setLoanType(e.target.value as LoanType)}
              >
                <option value="Personal Loan">Personal Loan</option>
                <option value="MSME Loan">MSME Loan</option>
                <option value="Gold Loan">Gold Loan</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="lead-cust-name">Customer Name <span className="req">*</span></label>
              <input
                id="lead-cust-name"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="lead-cust-mobile">Customer Mobile <span className="req">*</span></label>
              <input
                id="lead-cust-mobile"
                type="text"
                inputMode="numeric"
                pattern="[6-9][0-9]{9}"
                maxLength={10}
                value={customerMobile}
                onChange={(e) => setCustomerMobile(e.target.value.replace(/\D/g, ''))}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="lead-amount">Loan Amount (₹) <span className="req">*</span></label>
              <input
                id="lead-amount"
                type="number"
                min={1000}
                step={1000}
                value={loanAmount}
                onChange={(e) => setLoanAmount(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="lead-city">City</label>
              <input
                id="lead-city"
                type="text"
                value={leadCity}
                onChange={(e) => setLeadCity(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="lead-notes">Notes (Optional)</label>
              <textarea
                id="lead-notes"
                value={leadNotes}
                onChange={(e) => setLeadNotes(e.target.value)}
                placeholder="Any remarks about customer requirement..."
              />
            </div>
          </form>
        </NativeModal>
      </PortalLayout>
    );
  }

  // ==================== ADMIN: DSA NETWORK DIRECTORY ====================
  const total = dsas.length;
  const activeCount = dsas.filter((d) => d.status === 'Active').length;
  const pendingCount = dsas.filter((d) => d.status === 'Pending').length;
  const totalLeads = dsas.reduce((sum, d) => sum + (d.leadStats?.total || 0), 0);
  const totalPersonal = dsas.reduce((sum, d) => sum + (d.leadStats?.personalLoan || 0), 0);
  const totalMsme = dsas.reduce((sum, d) => sum + (d.leadStats?.msmeLoan || 0), 0);
  const totalGold = dsas.reduce((sum, d) => sum + (d.leadStats?.goldLoan || 0), 0);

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
          <span className="kpi-label">Total Leads Generated</span>
          <span className="kpi-value" style={{ color: 'var(--brand-teal)' }}>
            {totalLeads}
          </span>
          <span className="kpi-meta">
            PL: {totalPersonal} • MSME: {totalMsme} • Gold: {totalGold}
          </span>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">All DSA Partners &amp; Lead Performance</h2>
            <p className="card-subtitle">
              Track active DSA partners and leads generated by loan type (Personal, MSME, Gold).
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
                  <th>Status</th>
                  <th>Personal Loan</th>
                  <th>MSME Loan</th>
                  <th>Gold Loan</th>
                  <th>Total Leads</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((dsa) => {
                  const stats = dsa.leadStats || {
                    total: 0,
                    personalLoan: 0,
                    msmeLoan: 0,
                    goldLoan: 0,
                  };
                  const isActive = dsa.status === 'Active';
                  return (
                    <tr key={dsa.id}>
                      <th className="mono">{dsa.dsaCode || dsa.referenceNo}</th>
                      <td data-label="Partner & Business">
                        <div style={{ fontWeight: 600 }}>{dsa.fullName}</div>
                        <div className="muted" style={{ fontSize: '0.78rem' }}>
                          {dsa.businessName} • {dsa.category}
                        </div>
                      </td>
                      <td data-label="City">{dsa.city}</td>
                      <td data-label="Status">
                        <span className={`badge ${statusBadgeClass(dsa.status)}`}>{dsa.status}</span>
                      </td>
                      <td data-label="Personal Loan" className="mono">
                        {isActive ? stats.personalLoan : '—'}
                      </td>
                      <td data-label="MSME Loan" className="mono">
                        {isActive ? stats.msmeLoan : '—'}
                      </td>
                      <td data-label="Gold Loan" className="mono">
                        {isActive ? stats.goldLoan : '—'}
                      </td>
                      <td data-label="Total Leads" className="mono" style={{ fontWeight: 700 }}>
                        {isActive ? stats.total : '—'}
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
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
