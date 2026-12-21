import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, KeyRound, ScanLine, Upload } from 'lucide-react';
import { parseQrPayload } from '../../utils/formatters';
import { Button } from '../ui/Button';

interface QrScannerPanelProps {
  onDecoded: (result: { bookingId?: string; bookingCode?: string; method: 'qr' | 'manual_code' }) => void;
}

export const QrScannerPanel: React.FC<QrScannerPanelProps> = ({ onDecoded }) => {
  const scannerDomId = useId().replace(/:/g, '');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // Ignore teardown issues
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  const handleDecodedRaw = async (text: string) => {
    const parsed = parseQrPayload(text);
    if (!parsed) {
      setCameraError('QR code scanned, but it is not a valid Urban Micro-Parking pass.');
      return;
    }
    await stopCamera();
    setCameraError(null);
    onDecoded({ ...parsed, method: 'qr' });
  };

  const startCamera = async () => {
    setCameraError(null);
    try {
      const html5QrCode = new Html5Qrcode(scannerDomId);
      scannerRef.current = html5QrCode;
      await html5QrCode.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          void handleDecodedRaw(decodedText);
        },
        () => {
          // Ignore per-frame miss callbacks
        }
      );
      setCameraActive(true);
    } catch {
      setCameraActive(false);
      setCameraError(
        'Camera access unavailable or denied. Use image upload or manual booking-code verification below.'
      );
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError(null);
    try {
      const instance = new Html5Qrcode(scannerDomId);
      const decoded = await instance.scanFile(file, false);
      instance.clear();
      await handleDecodedRaw(decoded);
    } catch {
      setCameraError('Could not read a valid parking QR code from the selected image.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim().toUpperCase();
    if (!cleaned) {
      setManualError('Enter a booking code such as UMP-4821-K.');
      return;
    }
    setManualError(null);
    onDecoded({ bookingCode: cleaned, method: 'manual_code' });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <ScanLine className="h-4 w-4 text-teal-600" />
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              Browser QR Scanner
            </h4>
          </div>
          <div className="flex items-center gap-2">
            {!cameraActive ? (
              <Button variant="teal" size="sm" onClick={startCamera}>
                <Camera className="h-3.5 w-3.5" />
                Start Camera
              </Button>
            ) : (
              <Button variant="danger" size="sm" onClick={stopCamera}>
                <CameraOff className="h-3.5 w-3.5" />
                Stop Camera
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" />
              Scan Image
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileUpload}
            />
          </div>
        </div>

        <div
          id={scannerDomId}
          className={`w-full overflow-hidden rounded-lg bg-slate-900 ${
            cameraActive ? 'min-h-[240px]' : 'h-0'
          }`}
        />

        {!cameraActive && (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-400">
            Click <strong>Start Camera</strong> to scan a driver&apos;s QR parking pass, upload a
            screenshot, or enter the booking code manually below.
          </div>
        )}

        {cameraError && (
          <p className="mt-2.5 rounded-lg bg-orange-50 px-3 py-2 text-xs text-orange-800 dark:bg-orange-950/50 dark:text-orange-300">
            {cameraError}
          </p>
        )}
      </div>

      <form
        onSubmit={handleManualSubmit}
        className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center gap-2 mb-2.5">
          <KeyRound className="h-4 w-4 text-navy-700 dark:text-teal-400" />
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
            Manual Booking-Code Verification (Fallback)
          </h4>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value.toUpperCase())}
            placeholder="e.g., UMP-4821-K"
            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm uppercase tracking-wider text-slate-900 placeholder:normal-case placeholder:tracking-normal focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          <Button type="submit" variant="primary" size="md">
            Look Up Pass
          </Button>
        </div>
        {manualError && <p className="mt-1.5 text-xs text-red-600">{manualError}</p>}
      </form>
    </div>
  );
};
