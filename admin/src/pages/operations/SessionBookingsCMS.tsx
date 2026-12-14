import { LiveSessionBookings } from './LiveSessionBookings';
import { adminAuthService } from '../../services/adminAuthService';
import React, { useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  User,
  Clock,
  Video,
  ExternalLink,
  Calendar,
} from 'lucide-react';
import { adminDataService } from '../../services/adminDataService';
import type { SessionBooking } from '../../types/admin';

export const SessionBookingsCMS: React.FC = () => (
  adminAuthService.isBackendConfigured() ? <LiveSessionBookings /> : <DemoSessionBookings />
);

const DemoSessionBookings: React.FC = () => {
  const [bookings, setBookings] = useState<SessionBooking[]>(adminDataService.getBookings());
  const [selectedBooking, setSelectedBooking] = useState<SessionBooking | null>(null);
  const [trainerInput, setTrainerInput] = useState('');
  const [linkInput, setLinkInput] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleOpenModal = (b: SessionBooking) => {
    setSelectedBooking(b);
    setTrainerInput(b.assignedTrainer || 'Dr. Joseph Kurian');
    setLinkInput(b.meetingLink || 'https://meet.google.com/treda-consult-room');
  };

  const handleConfirmBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBooking) return;

    adminDataService.updateBookingStatus(
      selectedBooking.id,
      'confirmed',
      trainerInput,
      linkInput
    );

    setBookings(adminDataService.getBookings());
    setFeedback(`Session confirmed for ${selectedBooking.userName}. Trainer assigned.`);
    setSelectedBooking(null);
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleCancelBooking = (id: string) => {
    if (window.confirm('Cancel this consultation request?')) {
      adminDataService.updateBookingStatus(id, 'cancelled');
      setBookings(adminDataService.getBookings());
    }
  };

  return (
    <div className="space-y-6 text-left animate-in fade-in duration-200">
      {/* Header */}
      <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-teal-500/20 text-teal-400 border border-teal-500/30">
              Operations & Consultations
            </span>
            <span className="text-xs text-slate-400">
              User 1-on-1 Trainer Booking Requests
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-teal-400" />
            <span>Doubt-Clearing & Trainer Bookings</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Approve consultation appointments requested by community users, assign qualified clinical faculty, and provision Google Meet / Zoom conference links.
          </p>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-emerald-950/40 border border-emerald-800/80 text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Bookings Table / Cards */}
      <div className="grid grid-cols-1 gap-3">
        {bookings.map((b) => {
          const isPending = b.status === 'pending';
          const isConfirmed = b.status === 'confirmed';
          const isCancelled = b.status === 'cancelled';

          return (
            <div
              key={b.id}
              className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-slate-700 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    {b.userName}
                  </span>
                  <span className="text-xs text-slate-500">({b.userEmail})</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      isPending
                        ? 'bg-amber-950/80 text-amber-400 border border-amber-800/40'
                        : isConfirmed
                        ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800/40'
                        : 'bg-rose-950/80 text-rose-400 border border-rose-800/40'
                    }`}
                  >
                    {b.status}
                  </span>
                </div>

                <h3 className="text-sm font-bold text-white">{b.topic}</h3>
                <div className="text-xs text-teal-400 font-semibold">{b.sessionType}</div>

                <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400 pt-1">
                  <span className="flex items-center gap-1 text-slate-300">
                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                    <span>{b.requestedDate}</span>
                  </span>
                  <span className="flex items-center gap-1 text-slate-300">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <span>{b.timeSlot}</span>
                  </span>
                  {b.assignedTrainer && (
                    <span className="text-amber-300">
                      Assigned Faculty: <strong className="text-white">{b.assignedTrainer}</strong>
                    </span>
                  )}
                </div>

                {b.meetingLink && isConfirmed && (
                  <div className="pt-2">
                    <a
                      href={b.meetingLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-teal-400 hover:text-teal-300 underline font-mono"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>{b.meetingLink}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>

              <div className="shrink-0 flex items-center gap-2">
                {isPending && (
                  <button
                    onClick={() => handleOpenModal(b)}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-slate-950 font-bold text-xs transition-colors shadow cursor-pointer"
                  >
                    Approve & Assign
                  </button>
                )}

                {isConfirmed && (
                  <button
                    onClick={() => handleOpenModal(b)}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 cursor-pointer"
                  >
                    Edit Link / Trainer
                  </button>
                )}

                {!isCancelled && (
                  <button
                    onClick={() => handleCancelBooking(b.id)}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-950/40 text-slate-400 hover:text-rose-400 text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Confirmation & Assignment Modal */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">Confirm Session Booking</h3>
            <p className="text-xs text-slate-400 mb-4">
              Learner: <strong className="text-white">{selectedBooking.userName}</strong> ({selectedBooking.requestedDate} • {selectedBooking.timeSlot})
            </p>

            <form onSubmit={handleConfirmBooking} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Assign Clinical Trainer *</label>
                <select
                  value={trainerInput}
                  onChange={(e) => setTrainerInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-teal-500"
                >
                  <option value="Dr. Joseph Kurian">Dr. Joseph Kurian (CBT Senior Consultant)</option>
                  <option value="Fr. Anthony OCD">Fr. Anthony OCD (Community Care Director)</option>
                  <option value="Prof. Mary Fernandez">Prof. Mary Fernandez (Clinical Psychometrics)</option>
                  <option value="Dr. R. Sneha">Dr. R. Sneha (Neuropsychiatry)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Video Meeting Room Link *</label>
                <input
                  type="url"
                  required
                  placeholder="https://meet.google.com/..."
                  value={linkInput}
                  onChange={(e) => setLinkInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-teal-500 font-mono"
                />
              </div>

              <div className="flex items-center gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setSelectedBooking(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-slate-950 font-bold"
                >
                  Confirm & Notify
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

