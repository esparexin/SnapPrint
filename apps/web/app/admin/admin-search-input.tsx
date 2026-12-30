'use client';

import React from 'react';
import { SearchInput } from '../components/search-input';

export interface AdminSearchInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
  maxLength?: number;
}

export function AdminSearchInput(props: AdminSearchInputProps) {
  return <SearchInput {...props} className="admin-search-wrap" />;
}
