import React from 'react';
import { Package } from 'lucide-react';
import { CourierRecord } from '../types';

export interface DefaultCourierSeed {
  courierId: string;
  name: string;
  brandColor: string;
  isOther: boolean;
  sortOrder: number;
}

export const DEFAULT_COURIERS: DefaultCourierSeed[] = [
  { courierId: 'amazon', name: 'Amazon', brandColor: '#FF9900', isOther: false, sortOrder: 1 },
  { courierId: 'flipkart', name: 'Flipkart', brandColor: '#2874F0', isOther: false, sortOrder: 2 },
  { courierId: 'bluedart', name: 'BlueDart', brandColor: '#003399', isOther: false, sortOrder: 3 },
  { courierId: 'dtdc', name: 'DTDC', brandColor: '#D9232A', isOther: false, sortOrder: 4 },
  { courierId: 'myntra', name: 'Myntra', brandColor: '#E11B6D', isOther: false, sortOrder: 5 },
  { courierId: 'shiprocket', name: 'Shiprocket', brandColor: '#6D28D9', isOther: false, sortOrder: 6 },
  { courierId: 'delhivery', name: 'Delhivery', brandColor: '#1E293B', isOther: false, sortOrder: 7 },
  { courierId: 'other', name: 'Other', brandColor: '#64748B', isOther: true, sortOrder: 99 },
];

interface CourierMarkProps {
  courier: Pick<CourierRecord, 'courierId' | 'name' | 'brandColor' | 'logoDataUrl' | 'isOther'>;
  size?: 'sm' | 'md' | 'lg';
}

export const CourierMark: React.FC<CourierMarkProps> = ({ courier, size = 'md' }) => {
  const [imgFailed, setImgFailed] = React.useState(false);

  const dims =
    size === 'sm' ? 'w-7 h-7 text-xs' : size === 'lg' ? 'w-11 h-11 text-sm' : 'w-9 h-9 text-xs';

  if (courier.logoDataUrl && !imgFailed) {
    return (
      <div
        className={`${dims} rounded-lg border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0 p-1`}
      >
        <img
          src={courier.logoDataUrl}
          alt={courier.name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain"
          onError={() => setImgFailed(true)}
        />
      </div>
    );
  }

  const id = courier.courierId.toLowerCase();

  if (id === 'amazon') {
    return (
      <div className={`${dims} rounded-lg bg-slate-900 flex items-center justify-center shrink-0`}>
        <svg viewBox="0 0 32 32" className="w-6 h-6" aria-hidden="true">
          <text x="16" y="18" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontWeight="700" fontFamily="sans-serif">
            a
          </text>
          <path
            d="M7 22.5c5.2 3.2 12.8 3.2 18 0"
            fill="none"
            stroke="#FF9900"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M23.5 20.5l2.2 1.8-1.6 2.3"
            fill="none"
            stroke="#FF9900"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  }

  if (id === 'flipkart') {
    return (
      <div className={`${dims} rounded-lg bg-[#2874F0] flex items-center justify-center shrink-0`}>
        <svg viewBox="0 0 32 32" className="w-6 h-6" aria-hidden="true">
          <rect x="6" y="6" width="20" height="20" rx="4" fill="#FFE500" />
          <text x="16" y="21" textAnchor="middle" fill="#2874F0" fontSize="15" fontWeight="800" fontStyle="italic" fontFamily="sans-serif">
            f
          </text>
        </svg>
      </div>
    );
  }

  if (id === 'bluedart') {
    return (
      <div className={`${dims} rounded-lg bg-[#003399] flex items-center justify-center shrink-0`}>
        <svg viewBox="0 0 32 32" className="w-6 h-6" aria-hidden="true">
          <path d="M5 18L26 9L17 24L15 18L5 18Z" fill="#FFFFFF" />
          <path d="M15 18L26 9L19 19" fill="#38BDF8" />
        </svg>
      </div>
    );
  }

  if (id === 'dtdc') {
    return (
      <div className={`${dims} rounded-lg bg-[#D9232A] flex items-center justify-center shrink-0`}>
        <span className="text-[10px] font-extrabold tracking-tight text-white font-display">
          DTDC
        </span>
      </div>
    );
  }

  if (id === 'myntra') {
    return (
      <div className={`${dims} rounded-lg bg-[#FDF2F8] border border-pink-200 flex items-center justify-center shrink-0`}>
        <svg viewBox="0 0 32 32" className="w-6 h-6" aria-hidden="true">
          <path
            d="M6 23V10l5.5 7L16 10l4.5 7L26 10v13"
            fill="none"
            stroke="#E11B6D"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  }

  if (id === 'shiprocket') {
    return (
      <div className={`${dims} rounded-lg bg-[#6D28D9] flex items-center justify-center shrink-0`}>
        <svg viewBox="0 0 32 32" className="w-6 h-6" aria-hidden="true">
          <path
            d="M16 5c4.5 4 6.5 8.5 6.5 13.5L16 24l-6.5-5.5C9.5 13.5 11.5 9 16 5z"
            fill="#FFFFFF"
          />
          <circle cx="16" cy="14" r="2.2" fill="#6D28D9" />
          <path d="M12.5 24.5L16 28l3.5-3.5" fill="#FDE047" />
        </svg>
      </div>
    );
  }

  if (id === 'delhivery') {
    return (
      <div className={`${dims} rounded-lg bg-slate-900 flex items-center justify-center shrink-0`}>
        <svg viewBox="0 0 32 32" className="w-6 h-6" aria-hidden="true">
          <rect x="6" y="7" width="6" height="18" rx="1.5" fill="#EF4444" />
          <path
            d="M14 7h4.5c4.2 0 7.5 3.5 7.5 9s-3.3 9-7.5 9H14V7z"
            fill="#FFFFFF"
          />
        </svg>
      </div>
    );
  }

  if (courier.isOther || id === 'other') {
    return (
      <div className={`${dims} rounded-lg bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center shrink-0`}>
        <Package className="w-4 h-4" />
      </div>
    );
  }

  const initials = courier.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      className={`${dims} rounded-lg flex items-center justify-center shrink-0 text-white font-bold font-display`}
      style={{ backgroundColor: courier.brandColor || '#2563EB' }}
    >
      {initials || 'CR'}
    </div>
  );
};
