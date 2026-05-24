import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Layout from '../../components/Layout';
import { getBookingById, updateBookingStatus } from '../../api/bookingsApi';
import { SITES, HANDLING_FLAGS, STATUS_CONFIG } from '../../utils/constants';
import '../../styles/Bookings.css';

function formatBookingId(id) {
  return `BK${String(id).padStart(3, '0')}`;
}

export default function EditBooking() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [booking, setBooking] = useState(null);
  const [status, setStatus] = useState('SUBMITTED');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    getBookingById(id)
      .then((bookingData) => {
        setBooking(bookingData);
        setStatus(bookingData.status || 'SUBMITTED');
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [id]);

  function formatDateTime(dt) {
    if (!dt) return '–';
    const d = new Date(dt);
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  const handleStatusChange = (e) => {
    setStatus(e.target.value);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage({ type: '', text: '' });

    try {
      await updateBookingStatus(id, status);
      setMessage({ type: 'success', text: 'Booking status updated successfully! Redirecting…' });
      setTimeout(() => navigate('/bookings'), 1500);
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to update booking status.' });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Layout><div className="empty-state">Loading booking…</div></Layout>;
  if (notFound) return <Layout><div className="empty-state">Booking not found.</div></Layout>;

  const shipper = booking?.shipper;
  const originSite = SITES.find(s => s.id === booking?.originSiteID);
  const destSite = SITES.find(s => s.id === booking?.destinationSiteID);
  const flags = booking?.specialHandlingFlags ? booking.specialHandlingFlags.split(',').filter(Boolean) : [];

  return (
    <Layout>
      <div className="booking-form-page">
        <div className="form-page-header">
          <button className="back-btn" onClick={() => navigate('/bookings')}>←</button>
          <div>
            <h1 className="page-title">Edit Booking</h1>
            <p className="page-subtitle">{formatBookingId(id)}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          {/* Shipper Information - Read Only */}
          <div className="form-section">
            <h2 className="form-section-title">Shipper Information</h2>
            <div className="form-field" style={{ maxWidth: 480 }}>
              <label>Shipper</label>
              <div style={{ padding: '10px 14px', background: '#f3f4f6', borderRadius: '6px', border: '1px solid #d1d5db', color: '#374151' }}>
                {shipper?.name || '–'}
              </div>
            </div>
          </div>

          {/* Locations - Read Only */}
          <div className="form-section">
            <h2 className="form-section-title">Pickup &amp; Delivery Locations</h2>
            <div className="form-row form-row-2">
              <div className="form-field">
                <label>Origin Site</label>
                <div style={{ padding: '10px 14px', background: '#f3f4f6', borderRadius: '6px', border: '1px solid #d1d5db', color: '#374151' }}>
                  {originSite?.name || '–'}
                </div>
              </div>
              <div className="form-field">
                <label>Destination Site</label>
                <div style={{ padding: '10px 14px', background: '#f3f4f6', borderRadius: '6px', border: '1px solid #d1d5db', color: '#374151' }}>
                  {destSite?.name || '–'}
                </div>
              </div>
            </div>
          </div>

          {/* Windows - Read Only */}
          <div className="form-section">
            <h2 className="form-section-title">Pickup &amp; Delivery Windows</h2>
            <div className="form-row form-row-2">
              {[
                ['pickupWindowStart', 'Pickup Window Start', booking?.pickupWindowStart],
                ['pickupWindowEnd', 'Pickup Window End', booking?.pickupWindowEnd],
                ['deliveryWindowStart', 'Delivery Window Start', booking?.deliveryWindowStart],
                ['deliveryWindowEnd', 'Delivery Window End', booking?.deliveryWindowEnd]
              ].map(([name, label, value]) => (
                <div className="form-field" key={name}>
                  <label>{label}</label>
                  <div style={{ padding: '10px 14px', background: '#f3f4f6', borderRadius: '6px', border: '1px solid #d1d5db', color: '#374151' }}>
                    {formatDateTime(value)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Cargo Details - Read Only */}
          <div className="form-section">
            <h2 className="form-section-title">Cargo Details</h2>
            <div className="form-row form-row-3" style={{ marginBottom: 16 }}>
              <div className="form-field">
                <label>Weight (kg)</label>
                <div style={{ padding: '10px 14px', background: '#f3f4f6', borderRadius: '6px', border: '1px solid #d1d5db', color: '#374151' }}>
                  {booking?.weightKg || '–'}
                </div>
              </div>
              <div className="form-field">
                <label>Volume (m³)</label>
                <div style={{ padding: '10px 14px', background: '#f3f4f6', borderRadius: '6px', border: '1px solid #d1d5db', color: '#374151' }}>
                  {booking?.volumeM3 || '–'}
                </div>
              </div>
              <div className="form-field">
                <label>Number of Units</label>
                <div style={{ padding: '10px 14px', background: '#f3f4f6', borderRadius: '6px', border: '1px solid #d1d5db', color: '#374151' }}>
                  {booking?.pieces || '–'}
                </div>
              </div>
            </div>
            <div className="form-field" style={{ marginBottom: 20 }}>
              <label>Commodity</label>
              <div style={{ padding: '10px 14px', background: '#f3f4f6', borderRadius: '6px', border: '1px solid #d1d5db', color: '#374151' }}>
                {booking?.commodity || '–'}
              </div>
            </div>
            {flags.length > 0 && (
              <div className="form-field">
                <label>Special Handling Requirements</label>
                <div style={{ padding: '10px 14px', background: '#f3f4f6', borderRadius: '6px', border: '1px solid #d1d5db', color: '#374151' }}>
                  {HANDLING_FLAGS.filter(f => flags.includes(f.key)).map(f => f.label).join(', ')}
                </div>
              </div>
            )}
          </div>

          {/* Status - Editable */}
          <div className="form-section">
            <h2 className="form-section-title">Booking Status</h2>
            <div className="form-field" style={{ maxWidth: 480 }}>
              <label>Status <span className="required">*</span></label>
              <select name="status" value={status} onChange={handleStatusChange}>
                {Object.entries(STATUS_CONFIG).map(([key, value]) => (
                  <option key={key} value={key}>{value.label}</option>
                ))}
              </select>
            </div>
          </div>

          {message.text && (
            <div className={`auth-message auth-message-${message.type}`} style={{ marginBottom: 14 }}>
              <span>{message.type === 'success' ? '✔' : '⚠'}</span> {message.text}
            </div>
          )}

          <div className="form-footer">
            <div className="form-footer-spacer" />
            <div className="form-footer-actions">
              <button type="button" className="btn-secondary" onClick={() => navigate('/bookings')}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? 'Saving…' : 'Update Status'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </Layout>
  );
}
