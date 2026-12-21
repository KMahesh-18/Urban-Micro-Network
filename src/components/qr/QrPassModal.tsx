import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Calendar, Clock, Copy, MapPin, Printer, ShieldCheck, Wallet } from 'lucide-react';
import type { Booking } from '../../types';
import { VEHICLE_LABELS, formatINR } from '../../utils/formatters';
import { useApp } from '../../context/AppContext';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

interface QrPassModalProps {
  booking: Booking | null;
  onClose: () => void;
}

export const QrPassModal: React.FC<QrPassModalProps> = ({ booking, onClose }) => {
  const { notify } = useApp();
  if (!booking) return null;

  const statusVariant =
    booking.status === 'active'
      ? 'teal'
      : booking.status === 'confirmed'
      ? 'navy'
      : booking.status === 'completed'
      ? 'success'
      : 'danger';

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(booking.bookingCode);
      notify({ type: 'success', title: 'Booking code copied', message: booking.bookingCode });
    } catch {
      notify({ type: 'info', title: 'Booking code', message: booking.bookingCode });
    }
  };

  return (
    <Modal
      open={Boolean(booking)}
      onClose={onClose}
      title="Digital QR Parking Pass"
      subtitle="Present this code to the authorized parking host at entry and exit."
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center dark:border-slate-700 dark:bg-slate-800/60">
          <div className="mb-3 flex items-center justify-between">
            <Badge variant={statusVariant} className="uppercase tracking-wider text-[10px]">
              {booking.status}
            </Badge>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {VEHICLE_LABELS[booking.vehicleType]}
            </span>
          </div>

          <div className="mx-auto inline-flex rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
            <QRCodeSVG
              value={booking.qrPayload}
              size={180}
              level="M"
              includeMargin={false}
            />
          </div>

          <div className="mt-4">
            <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Manual Booking Code
            </p>
            <div className="mt-1 flex items-center justify-center gap-2">
              <span className="font-mono text-xl font-bold tracking-widest text-navy-900 dark:text-white">
                {booking.bookingCode}
              </span>
              <button
                onClick={copyCode}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-700 cursor-pointer"
                title="Copy booking code"
                aria-label="Copy booking code"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-2 rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800">
          <div className="flex items-start gap-2 text-slate-700 dark:text-slate-200">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
            <div>
              <p className="font-semibold">{booking.spotName}</p>
              <p className="text-slate-500 dark:text-slate-400">{booking.zoneName}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <span>{booking.bookingDate}</span>
            </div>
            <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              <span>
                {booking.entryTime} ({booking.durationHours} hr)
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <Wallet className="h-3.5 w-3.5 text-slate-400" />
              Pay cash at parking site
            </span>
            <span className="font-bold text-slate-900 dark:text-white">
              {formatINR(booking.finalAmount ?? booking.estimatedAmount)}
            </span>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-lg bg-teal-50 p-2.5 text-[11px] text-teal-800 dark:bg-teal-950/50 dark:text-teal-300">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Privacy protection: This QR code contains only an opaque booking reference token — no
            name, phone number, email, or payment details are encoded inside it.
          </span>
        </div>

        <div className="flex items-center justify-end gap-2 no-print">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print Pass
          </Button>
          <Button variant="primary" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </Modal>
  );
};
