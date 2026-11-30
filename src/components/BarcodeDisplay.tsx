import React, { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import { Download, Printer } from 'lucide-react';
import { StudentRecord } from '../types';
import { useTranslation } from '../lib/i18n';

interface BarcodeDisplayProps {
  student: StudentRecord;
  compact?: boolean;
}

export const BarcodeDisplay: React.FC<BarcodeDisplayProps> = ({
  student,
  compact = false,
}) => {
  const { t } = useTranslation();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [barcodeError, setBarcodeError] = useState<string>('');

  const codeValue = student.barcodeValue || student.studentId;

  useEffect(() => {
    setBarcodeError('');
    if (svgRef.current) {
      try {
        JsBarcode(svgRef.current, codeValue, {
          format: 'CODE128',
          lineColor: '#0F172A',
          width: compact ? 1.5 : 2,
          height: compact ? 44 : 60,
          displayValue: true,
          font: 'JetBrains Mono, monospace',
          fontSize: compact ? 11 : 13,
          margin: 6,
          background: '#FFFFFF',
        });
      } catch {
        setBarcodeError('Unable to encode Code 128 barcode for this ID.');
      }
    }

    QRCode.toDataURL(codeValue, {
      width: compact ? 112 : 160,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setBarcodeError('Unable to generate QR code.'));
  }, [codeValue, compact]);

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `${student.studentId}_qr.png`;
    link.click();
  };

  const handleDownloadCode128 = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgRef.current);
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width * 2;
      canvas.height = img.height * 2;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = `${student.studentId}_code128.png`;
        link.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="space-y-4">
      {barcodeError && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {barcodeError}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="p-4 rounded-lg border border-slate-200 bg-white flex flex-col items-center justify-between">
          <div className="w-full flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">
              {t.students.code128Label}
            </span>
            {!compact && (
              <button
                type="button"
                onClick={handleDownloadCode128}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer no-print"
              >
                <Download className="w-3.5 h-3.5" />
                PNG
              </button>
            )}
          </div>
          <div className="w-full flex items-center justify-center overflow-x-auto py-1">
            <svg ref={svgRef} className="max-w-full h-auto" />
          </div>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 bg-white flex flex-col items-center justify-between">
          <div className="w-full flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">
              {t.students.qrLabel}
            </span>
            {!compact && qrDataUrl && (
              <button
                type="button"
                onClick={handleDownloadQr}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer no-print"
              >
                <Download className="w-3.5 h-3.5" />
                PNG
              </button>
            )}
          </div>
          <div className="flex flex-col items-center justify-center py-1">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR code for ${student.studentId}`}
                className={compact ? 'w-24 h-24' : 'w-32 h-32'}
              />
            ) : (
              <div className="w-24 h-24 bg-slate-100 rounded animate-pulse" />
            )}
            <span className="mt-1.5 font-mono text-xs text-slate-600 tabular-nums">
              {codeValue}
            </span>
          </div>
        </div>
      </div>

      {!compact && (
        <div className="flex items-center justify-end gap-2 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            {t.students.printIdCard}
          </button>
        </div>
      )}
    </div>
  );
};
