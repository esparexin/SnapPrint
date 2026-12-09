'use client';

import React from 'react';
import { adminTableStyles as styles } from './admin-table-styles';

interface AdminPlanSelectRowProps {
  category: 'free' | 'paid';
  intervalMonths: string;
  onCategoryChange: (category: 'free' | 'paid') => void;
  onIntervalChange: (interval: string) => void;
}

export function AdminPlanSelectRow({
  category,
  intervalMonths,
  onCategoryChange,
  onIntervalChange,
}: AdminPlanSelectRowProps) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
      <div>
        <label htmlFor="admin-plan-category" style={styles.formLabel}>
          Category
        </label>
        <select
          id="admin-plan-category"
          value={category}
          onChange={(e) => onCategoryChange(e.target.value as 'free' | 'paid')}
          style={styles.formControl}
        >
          <option value="paid">Paid Plan</option>
          <option value="free">Free Plan</option>
        </select>
      </div>
      <div>
        <label htmlFor="admin-plan-interval" style={styles.formLabel}>
          Interval
        </label>
        <select
          id="admin-plan-interval"
          value={intervalMonths}
          onChange={(e) => onIntervalChange(e.target.value)}
          style={styles.formControl}
        >
          {[1, 3, 6, 12].map((m) => (
            <option key={m} value={String(m)}>
              {m} {m === 1 ? 'Month' : 'Months'}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
