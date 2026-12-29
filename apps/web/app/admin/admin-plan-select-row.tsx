'use client';

import React from 'react';
import { SelectField } from '../components/form';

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
    <div className="sp-form-grid-2">
      <SelectField
        id="admin-plan-category"
        label="Category"
        value={category}
        onChange={(e) => onCategoryChange(e.target.value as 'free' | 'paid')}
      >
        <option value="paid">Paid Plan</option>
        <option value="free">Free Plan</option>
      </SelectField>
      <SelectField
        id="admin-plan-interval"
        label="Interval"
        value={intervalMonths}
        onChange={(e) => onIntervalChange(e.target.value)}
      >
        {[1, 3, 6, 12].map((m) => (
          <option key={m} value={String(m)}>
            {m} {m === 1 ? 'Month' : 'Months'}
          </option>
        ))}
      </SelectField>
    </div>
  );
}
