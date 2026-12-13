export function formatUgx(amount: number, currency: 'UGX' | 'KES' | 'USD' = 'UGX'): string {
  if (currency === 'USD') {
    return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `${currency} ${Math.round(amount).toLocaleString('en-US')}`;
}

export function formatValidity(hours: number): string {
  if (hours < 24) return `${hours} ${hours === 1 ? 'Hour' : 'Hours'}`;
  const days = Math.round(hours / 24);
  if (days === 7) return '7 Days';
  if (days === 30) return '30 Days';
  return `${days} ${days === 1 ? 'Day' : 'Days'}`;
}

export function formatDataSize(mb: number | null): string {
  if (mb === null) return 'Unlimited';
  if (mb < 1024) return `${Math.round(mb)} MB`;
  return `${(mb / 1024).toFixed(1)} GB`;
}

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return '—';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (diffMs < 0) {
    const minsAhead = Math.round(Math.abs(diffMs) / 60_000);
    if (minsAhead < 60) return `in ${minsAhead}m`;
    const hoursAhead = Math.round(minsAhead / 60);
    if (hoursAhead < 48) return `in ${hoursAhead}h`;
    return `in ${Math.round(hoursAhead / 24)}d`;
  }
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('en-UG', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | boolean | null>>): void {
  const escapeCell = (val: string | number | boolean | null) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function generateRandomCode(prefix: string, existingCodes: Set<string>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 500; attempt += 1) {
    let suffix = '';
    for (let i = 0; i < 5; i += 1) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const cleanPrefix = prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'MK';
    const candidate = `${cleanPrefix}-${suffix}`;
    if (!existingCodes.has(candidate)) {
      existingCodes.add(candidate);
      return candidate;
    }
  }
  const fallback = `${prefix.toUpperCase()}-${Date.now().toString(36).toUpperCase().slice(-5)}`;
  existingCodes.add(fallback);
  return fallback;
}

export function generatePin(length = 4): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += Math.floor(Math.random() * 10).toString();
  }
  return out;
}

export function detectUgandaMobileNetwork(rawPhone: string): 'MTN Mobile Money' | 'Airtel Money' | null {
  const digits = rawPhone.replace(/\D/g, '');
  let local = '';
  if (digits.startsWith('256') && digits.length >= 5) {
    local = digits.slice(3);
  } else if (digits.startsWith('0') && digits.length >= 3) {
    local = digits.slice(1);
  } else if (digits.startsWith('7') && digits.length >= 2) {
    local = digits;
  }
  const prefix = local.slice(0, 2);
  if (prefix === '70' || prefix === '74' || prefix === '75') {
    return 'Airtel Money';
  }
  if (prefix === '76' || prefix === '77' || prefix === '78' || prefix === '79') {
    return 'MTN Mobile Money';
  }
  return null;
}
