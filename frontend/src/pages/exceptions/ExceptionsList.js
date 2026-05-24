import React, { useState, useEffect, useCallback, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../../components/Layout';
import DashboardTemplate from '../../components/DashboardTemplate';
import { AuthContext } from '../../auth/AuthContext';
import { getAllExceptions, resolveUserById } from '../../api/exceptionsApi';
import {
  EXCEPTION_TYPE_CONFIG,
  EXCEPTION_STATUS_CONFIG,
} from '../../utils/constants';
import { exportCSV } from '../../utils/csvExport';
import '../../styles/Bookings.css';
import '../../styles/Exceptions.css';
import '../../styles/Fleet.css';
import Pagination1 from '../../components/Pagination1';

// ── Formatters ──────────────────────────────────────────────────────────────

function formatExceptionId(id) {
  return `EX${String(id).padStart(4, '0')}`;
}

function formatBookingId(id) {
  return id ? `BK${String(id).padStart(4, '0')}` : '–';
}

function formatDateTime(dt) {
  if (!dt) return '–';
  return new Date(dt).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ── Component ───────────────────────────────────────────────────────────────

export default function ExceptionsList() {
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);

  const [exceptions, setExceptions] = useState([]);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState('');
  const [search, setSearch]         = useState('');
  const [typeFilter, setTypeFilter]     = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [reporterNames, setReporterNames] = useState({});
  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 4;
  const [openMenuId, setOpenMenuId] = useState(null);

  // ── Data loading ────────────────────────────────────────────────────────

  const loadExceptions = useCallback(() => {
    setLoading(true);
    setError('');
    getAllExceptions()
      .then(setExceptions)
      .catch((err) => {
        setError(err?.response?.data?.message || 'Unable to load exceptions.');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { loadExceptions(); }, [loadExceptions]);

  // Batch-resolve reporter names whenever the exceptions list changes
  useEffect(() => {
    if (exceptions.length === 0) return;
    const uniqueIds = [...new Set(
      exceptions.map((item) => item.exceptiondto?.reportedBy).filter(Boolean)
    )];
    uniqueIds.forEach((id) => {
      resolveUserById(id).then((name) =>
        setReporterNames((prev) => ({ ...prev, [id]: name }))
      );
    });
  }, [exceptions]);

  // Reset to first page whenever search/filter changes
  useEffect(() => { setCurrentPage(1); }, [search, typeFilter, statusFilter]);

  // ── Filtering ───────────────────────────────────────────────────────────

  const filtered = exceptions.filter((item) => {
    const ex = item.exceptiondto || {};
    const q  = search.toLowerCase().trim();

    const matchSearch =
      !q ||
      formatExceptionId(ex.exceptionID).toLowerCase().includes(q) ||
      formatBookingId(ex.bookingId).toLowerCase().includes(q) ||
      String(ex.bookingId || '').includes(q);

    const matchType   = typeFilter === 'ALL'   || ex.type   === typeFilter;
    const matchStatus = statusFilter === 'ALL' || ex.status === statusFilter;

    return matchSearch && matchType && matchStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // ── Stats ────────────────────────────────────────────────────────────────

  const stats = {
    total:    exceptions.length,
    pending:  exceptions.filter((e) => e.exceptiondto?.status === 'PENDING').length,
    inReview: exceptions.filter((e) => e.exceptiondto?.status === 'IN_REVIEW').length,
    resolved: exceptions.filter((e) => e.exceptiondto?.status === 'RESOLVED').length,
  };

  // ── Render ───────────────────────────────────────────────────────────────

  const handleExport = () => {
    const headers = ['Exception ID','Type','Booking','Reported By','Status'];
    const rows = filtered.map((item) => {
      const ex = item.exceptiondto || {};
      return [
        `EX${String(ex.exceptionID).padStart(4, '0')}`,
        (EXCEPTION_TYPE_CONFIG[ex.type]?.label) || ex.type,
        ex.bookingId ? `BK${String(ex.bookingId).padStart(4, '0')}` : '',
        reporterNames[ex.reportedBy] || ex.reportedBy || '',
        ex.status || '',
      ];
    });
    exportCSV('exceptions.csv', headers, rows);
  };

  return (
    <Layout>
      <DashboardTemplate
        title="Exceptions"
        subtitle="Track and manage freight exceptions, delays and incidents"
        actionButtonLabel={(user?.role === 'Shipper' || user?.role === 'Dispatcher') ? "+" : null}
        onActionButtonClick={() => navigate('/exceptions/new')}
        kpiCards={[
          { label: 'TOTAL EXCEPTIONS', value: stats.total },
          { label: 'PENDING', value: stats.pending },
          { label: 'IN REVIEW', value: stats.inReview },
          { label: 'RESOLVED', value: stats.resolved },
        ]}
        contentCardTitle="All Exceptions"
        searchPlaceholder="Search by Exception ID or Booking ID…"
        searchValue={search}
        onSearchChange={(e) => setSearch(e.target.value)}
        filters={[
          {
            label: 'Type',
            value: typeFilter,
            options: [
              { label: 'Type', value: 'ALL' },
              ...Object.entries(EXCEPTION_TYPE_CONFIG).map(([k, v]) => ({ label: v.label, value: k })),
            ],
            onChange: (e) => setTypeFilter(e.target.value),
          },
          {
            label: 'Status',
            value: statusFilter,
            options: [
              { label: 'Status', value: 'ALL' },
              ...Object.entries(EXCEPTION_STATUS_CONFIG).map(([k, v]) => ({ label: v.label, value: k })),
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
                  <th style={{ color: '#ffffff', fontWeight: 600, padding: '16px', textAlign: 'left', fontSize: '13px', borderBottom: '1px solid #370a6e' }}>Exception ID</th>
                  <th style={{ color: '#ffffff', fontWeight: 600, padding: '16px', textAlign: 'left', fontSize: '13px', borderBottom: '1px solid #370a6e' }}>Type</th>
                  <th style={{ color: '#ffffff', fontWeight: 600, padding: '16px', textAlign: 'left', fontSize: '13px', borderBottom: '1px solid #370a6e' }}>Booking</th>
                  <th style={{ color: '#ffffff', fontWeight: 600, padding: '16px', textAlign: 'left', fontSize: '13px', borderBottom: '1px solid #370a6e' }}>Reported By</th>
                  <th style={{ color: '#ffffff', fontWeight: 600, padding: '16px', textAlign: 'left', fontSize: '13px', borderBottom: '1px solid #370a6e' }}>Status</th>
                  <th style={{ color: '#ffffff', fontWeight: 600, padding: '16px', textAlign: 'left', fontSize: '13px', borderBottom: '1px solid #370a6e', width: '60px' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '32px 16px', color: '#9ca3af', fontSize: '13px' }}>
                      {exceptions.length === 0
                        ? (user?.role === 'Admin'
                            ? 'No exceptions available to display.'
                            : ((user?.role === 'Shipper' || user?.role === 'Dispatcher')
                                ? 'No exceptions reported yet. Click "+" to report an exception.'
                                : 'No exceptions reported yet.'))
                        : 'No exceptions match your search.'}
                    </td>
                  </tr>
                ) : (
                  paginated.map((item) => {
                    const ex = item.exceptiondto || {};
                    const typeCfg = EXCEPTION_TYPE_CONFIG[ex.type] || { label: ex.type, cls: '', icon: '' };
                    const statusCfg = EXCEPTION_STATUS_CONFIG[ex.status] || { label: ex.status, cls: '' };

                    return (
                      <tr
                        key={ex.exceptionID}
                        style={{ borderBottom: '1px solid #e5e7eb', cursor: 'pointer' }}
                        onClick={() => navigate(`/exceptions/${ex.exceptionID}`)}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f9fafb'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                      >
                        <td style={{ padding: '16px', fontSize: '13px', color: '#374151' }}>
                          {formatExceptionId(ex.exceptionID)}
                        </td>
                        <td style={{ padding: '16px', fontSize: '13px', color: '#374151' }}>
                          <span className={`status-badge ${typeCfg.cls}`} style={{ display: 'inline-block', padding: '6px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 600 }}>
                            {typeCfg.label}
                          </span>
                        </td>
                        <td style={{ padding: '16px', fontSize: '13px', color: '#374151' }}>
                          {formatBookingId(ex.bookingId)}
                        </td>
                        <td style={{ padding: '16px', fontSize: '13px', color: '#374151' }}>
                          {ex.reportedBy ? (reporterNames[ex.reportedBy] || String(ex.reportedBy)) : '–'}
                        </td>
                        <td style={{ padding: '16px', fontSize: '13px', color: '#374151' }}>
                          <span className={`status-badge ${statusCfg.cls}`} style={{ display: 'inline-block', padding: '6px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 600 }}>
                            {statusCfg.label}
                          </span>
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="kebab-menu-wrapper">
                            <button
                              className={`kebab-trigger ${openMenuId === ex.exceptionID ? 'active' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuId(openMenuId === ex.exceptionID ? null : ex.exceptionID);
                              }}
                              style={{ background: 'none', border: 'none', fontSize: '16px', color: '#6b7280', cursor: 'pointer', padding: '2px 4px', borderRadius: '4px', transition: 'all 0.2s ease', display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: '32px', height: '32px' }}
                              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f3f4f6'}
                              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                              aria-label="Actions"
                            >
                              ⋯
                            </button>
                            {openMenuId === ex.exceptionID && (
                              <div style={{ position: 'fixed', background: 'white', border: '1px solid #d1d5db', borderRadius: '6px', boxShadow: '0 10px 25px rgba(0, 0, 0, 0.15)', minWidth: '110px', zIndex: 9999, overflow: 'hidden' }}>
                                <button
                                  onClick={() => { setOpenMenuId(null); navigate(`/exceptions/${ex.exceptionID}`); }}
                                  style={{ width: '100%', padding: '10px 14px', background: 'none', border: 'none', textAlign: 'left', fontSize: '13px', color: '#374151', cursor: 'pointer', transition: 'background-color 0.15s ease', borderBottom: '1px solid #f3f4f6' }}
                                  onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f9fafb'}
                                  onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                >
                                  View
                                </button>
                              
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
