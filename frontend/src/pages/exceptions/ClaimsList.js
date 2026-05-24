import React, { useState, useEffect, useCallback, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../../components/Layout';
import DashboardTemplate from '../../components/DashboardTemplate';
import { AuthContext } from '../../auth/AuthContext';
import {
  getAllClaims,
  resolveUserById,
} from '../../api/exceptionsApi';
import {
  CLAIM_STATUS_CONFIG,
} from '../../utils/constants';
import { exportCSV } from '../../utils/csvExport';
import '../../styles/Bookings.css';
import '../../styles/Exceptions.css';
import Pagination1 from '../../components/Pagination1';

// ── Formatters ───────────────────────────────────────────────────────────────

function formatClaimId(id) {
  return `CL${String(id).padStart(4, '0')}`;
}

function formatExceptionId(id) {
  return id ? `EX${String(id).padStart(4, '0')}` : '–';
}

function formatBookingId(id) {
  return id ? `BK${String(id).padStart(4, '0')}` : '–';
}

// ── Component ────────────────────────────────────────────────────────────────


export default function ClaimsList() {
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);

  // Data
  const [claims, setClaims]     = useState([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState('');

  // Filtering
  const [search, setSearch]           = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 4;
  const [openMenuId, setOpenMenuId] = useState(null);
  const [filedByNames, setFiledByNames] = useState({});

  // Status update inline — handled on ClaimDetail page

  // ── Loaders ──────────────────────────────────────────────────────────────

  const loadClaims = useCallback(() => {
    setLoading(true);
    setError('');
    getAllClaims()
      .then(setClaims)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { loadClaims(); }, [loadClaims]);

  // Resolve filedBy numeric IDs to display names
  useEffect(() => {
    if (claims.length === 0) return;
    const ids = [...new Set(claims.map((c) => c.filedBy).filter(Boolean))];
    ids.forEach((id) => {
      resolveUserById(id).then((name) => setFiledByNames((p) => ({ ...p, [id]: name })));
    });
  }, [claims]);

  // Reset to first page whenever search/filter changes
  useEffect(() => { setCurrentPage(1); }, [search, statusFilter]);

  // ── Filtering ─────────────────────────────────────────────────────────────

  const filtered = claims.filter((claim) => {
    const q = search.toLowerCase().trim();
    const exId  = claim.exception?.exceptiondto?.exceptionID;
    const bkId  = claim.exception?.exceptiondto?.bookingId;

    const matchSearch =
      !q ||
      formatClaimId(claim.claimID).toLowerCase().includes(q) ||
      formatExceptionId(exId).toLowerCase().includes(q) ||
      String(exId || '').includes(q) ||
      formatBookingId(bkId).toLowerCase().includes(q) ||
      String(bkId || '').includes(q);

    const matchStatus = statusFilter === 'ALL' || claim.status === statusFilter;

    return matchSearch && matchStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // ── Stats ─────────────────────────────────────────────────────────────────

  const stats = {
    total:       claims.length,
    open:        claims.filter((c) => c.status === 'OPEN').length,
    underReview: claims.filter((c) => c.status === 'UNDER_REVIEW').length,
    settled:     claims.filter((c) => c.status === 'SETTLED').length,
  };


  // ── Render ────────────────────────────────────────────────────────────────

  const handleExport = () => {
    const headers = ['Claim ID','Exception','Booking','Filed By','Status'];
    const rows = filtered.map((claim) => {
      const exDto = claim.exception?.exceptiondto || {};
      return [
        `CL${String(claim.claimID).padStart(4, '0')}`,
        exDto.exceptionID ? `EX${String(exDto.exceptionID).padStart(4, '0')}` : '',
        exDto.bookingId ? `BK${String(exDto.bookingId).padStart(4, '0')}` : '',
        filedByNames[claim.filedBy] || claim.filedBy || '',
        claim.status || '',
      ];
    });
    exportCSV('claims.csv', headers, rows);
  };

  return (
    <Layout>
      <DashboardTemplate
        title="Claims"
        subtitle="Manage compensation claims linked to freight exceptions"
        actionButtonLabel={['Admin', 'Shipper'].includes(user?.role) ? '+' : null}
        onActionButtonClick={() => navigate('/claims/new')}
        kpiCards={[
          { label: 'TOTAL CLAIMS', value: stats.total },
          { label: 'OPEN', value: stats.open },
          { label: 'UNDER REVIEW', value: stats.underReview },
          { label: 'SETTLED', value: stats.settled },
        ]}
        contentCardTitle="All Claims"
        searchPlaceholder="Search by Claim ID, Exception ID, or Booking ID…"
        searchValue={search}
        onSearchChange={(e) => setSearch(e.target.value)}
        filters={[
          {
            label: 'Status',
            value: statusFilter,
            options: [
              { label: 'Status', value: 'ALL' },
              ...Object.entries(CLAIM_STATUS_CONFIG).map(([k, v]) => ({ label: v.label, value: k })),
            ],
            onChange: (e) => setStatusFilter(e.target.value),
          },
        ]}
        exportButtonLabel="Export"
        onExport={handleExport}
        loading={loading}
        error={error}
      >
        {/* Table */}
        {!loading && (
          <div>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ backgroundColor: '#2e006c' }}>
                  <th style={{ color: '#ffffff', fontWeight: 600, padding: '16px', textAlign: 'left', fontSize: '13px', borderBottom: '1px solid #370a6e' }}>Claim ID</th>
                  <th style={{ color: '#ffffff', fontWeight: 600, padding: '16px', textAlign: 'left', fontSize: '13px', borderBottom: '1px solid #370a6e' }}>Exception</th>
                  <th style={{ color: '#ffffff', fontWeight: 600, padding: '16px', textAlign: 'left', fontSize: '13px', borderBottom: '1px solid #370a6e' }}>Booking</th>
                  <th style={{ color: '#ffffff', fontWeight: 600, padding: '16px', textAlign: 'left', fontSize: '13px', borderBottom: '1px solid #370a6e' }}>Filed By</th>
                  <th style={{ color: '#ffffff', fontWeight: 600, padding: '16px', textAlign: 'left', fontSize: '13px', borderBottom: '1px solid #370a6e' }}>Status</th>
                  <th style={{ color: '#ffffff', fontWeight: 600, padding: '16px', textAlign: 'left', fontSize: '13px', borderBottom: '1px solid #370a6e', width: '60px' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '32px 16px', color: '#9ca3af', fontSize: '13px' }}>
                      {claims.length === 0
                        ? (user?.role === 'Admin' || user?.role === 'Shipper'
                            ? 'No claims filed yet. Click "+" to file a claim.'
                            : 'No claims available to display.')
                        : 'No claims match your search.'}
                    </td>
                  </tr>
                ) : (
                  paginated.map((claim) => {
                    const exDto = claim.exception?.exceptiondto || {};
                    const statusCfg = CLAIM_STATUS_CONFIG[claim.status] || { label: claim.status, cls: '' };

                    return (
                      <tr
                        key={claim.claimID}
                        style={{ borderBottom: '1px solid #e5e7eb', cursor: 'pointer' }}
                        onClick={() => navigate(`/claims/${claim.claimID}`)}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f9fafb'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                      >
                        <td style={{ padding: '16px', fontSize: '13px', color: '#374151' }}>
                          {formatClaimId(claim.claimID)}
                        </td>
                        <td style={{ padding: '16px', fontSize: '13px', color: '#374151' }}>
                          <button
                            onClick={(e) => { e.stopPropagation(); navigate(`/exceptions/${exDto.exceptionID}`); }}
                            style={{ background: 'none', border: 'none', color: '#2563eb', cursor: 'pointer', textDecoration: 'underline' }}
                          >
                            {formatExceptionId(exDto.exceptionID)}
                          </button>
                        </td>
                        <td style={{ padding: '16px', fontSize: '13px', color: '#374151' }}>
                          {formatBookingId(exDto.bookingId)}
                        </td>
                        <td style={{ padding: '16px', fontSize: '13px', color: '#374151' }}>
                          {filedByNames[claim.filedBy] || (claim.filedBy ? String(claim.filedBy) : '–')}
                        </td>
                        <td style={{ padding: '16px', fontSize: '13px', color: '#374151' }}>
                          <span className={`status-badge ${statusCfg.cls}`} style={{ display: 'inline-block', padding: '6px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 600 }}>
                            {statusCfg.label}
                          </span>
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="kebab-menu-wrapper">
                            <button
                              className={`kebab-trigger ${openMenuId === claim.claimID ? 'active' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuId(openMenuId === claim.claimID ? null : claim.claimID);
                              }}
                              style={{ background: 'none', border: 'none', fontSize: '16px', color: '#6b7280', cursor: 'pointer', padding: '2px 4px', borderRadius: '4px', transition: 'all 0.2s ease', display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: '32px', height: '32px' }}
                              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f3f4f6'}
                              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                              aria-label="Actions"
                            >
                              ⋯
                            </button>
                            {openMenuId === claim.claimID && (
                              <div style={{ position: 'fixed', background: 'white', border: '1px solid #d1d5db', borderRadius: '6px', boxShadow: '0 10px 25px rgba(0, 0, 0, 0.15)', minWidth: '110px', zIndex: 9999, overflow: 'hidden' }}>
                                <button
                                  onClick={() => { setOpenMenuId(null); navigate(`/claims/${claim.claimID}`); }}
                                  style={{ width: '100%', padding: '10px 14px', background: 'none', border: 'none', textAlign: 'left', fontSize: '13px', color: '#374151', cursor: 'pointer', transition: 'background-color 0.15s ease', borderBottom: '1px solid #f3f4f6' }}
                                  onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f9fafb'}
                                  onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                >
                                  View
                                </button>
                                {user?.role === 'Admin' && (
                                  <button
                                    onClick={() => { setOpenMenuId(null); navigate(`/claims/${claim.claimID}/edit`); }}
                                    style={{ width: '100%', padding: '10px 14px', background: 'none', border: 'none', textAlign: 'left', fontSize: '13px', color: '#374151', cursor: 'pointer', transition: 'background-color 0.15s ease' }}
                                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f9fafb'}
                                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                  >
                                    Edit
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>

            {/* Pagination */}
            {totalPages > 1 && (
              <Pagination1
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
              />
            )}
          </div>
        )}
      </DashboardTemplate>
    </Layout>
  );
}
