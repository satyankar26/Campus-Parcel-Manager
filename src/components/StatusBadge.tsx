import React from 'react';
import { CheckCircle2, Clock } from 'lucide-react';
import { ParcelStatus } from '../types';
import { useTranslation } from '../lib/i18n';

interface StatusBadgeProps {
  status: ParcelStatus;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const { t } = useTranslation();

  if (status === 'COLLECTED') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        {t.status.collected}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-orange-50 text-orange-700 border border-orange-200 whitespace-nowrap">
      <Clock className="w-3.5 h-3.5 shrink-0" />
      {t.status.notCollected}
    </span>
  );
};
