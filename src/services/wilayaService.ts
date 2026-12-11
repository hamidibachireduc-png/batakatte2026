import { AppSettings, AuthUser, WilayaRecord, WilayaRecordDraft } from '../types';

async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `خطأ في الاتصال بالخادم (${res.status})`);
  }
  return data as T;
}

export async function fetchAuthAccounts(): Promise<AuthUser[]> {
  const data = await apiRequest<{ accounts: AuthUser[] }>('/api/auth/accounts');
  return data.accounts;
}

export async function loginWithCredentials(
  username: string,
  password: string
): Promise<{ token: string; user: AuthUser }> {
  return apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export async function fetchRecordsAndSettings(
  token: string
): Promise<{ records: WilayaRecord[]; settings: AppSettings }> {
  return apiRequest<{ records: WilayaRecord[]; settings: AppSettings }>(
    '/api/records',
    { method: 'GET' },
    token
  );
}

export async function createWilayaRecord(
  token: string,
  draft: WilayaRecordDraft
): Promise<WilayaRecord> {
  const data = await apiRequest<{ record: WilayaRecord }>(
    '/api/records',
    {
      method: 'POST',
      body: JSON.stringify(draft),
    },
    token
  );
  return data.record;
}

export async function updateWilayaRecord(
  token: string,
  recordId: string,
  draft: WilayaRecordDraft
): Promise<WilayaRecord> {
  const data = await apiRequest<{ record: WilayaRecord }>(
    `/api/records/${encodeURIComponent(recordId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(draft),
    },
    token
  );
  return data.record;
}

export async function deleteWilayaRecord(token: string, recordId: string): Promise<void> {
  await apiRequest<{ success: boolean }>(
    `/api/records/${encodeURIComponent(recordId)}`,
    {
      method: 'DELETE',
    },
    token
  );
}

export async function batchImportWilayas(
  token: string,
  records: Array<WilayaRecordDraft & { id?: string }>
): Promise<{ added: number; updated: number }> {
  return apiRequest<{ added: number; updated: number }>(
    '/api/records/import',
    {
      method: 'POST',
      body: JSON.stringify({ records }),
    },
    token
  );
}

export async function batchUpdateSerialRanges(
  token: string,
  updates: Array<{
    id: string;
    serialStart: number;
    serialEnd: number;
    cardsCount: number;
    cardsAmount: number;
    serialPrefix: string;
  }>
): Promise<number> {
  const data = await apiRequest<{ updatedCount: number }>(
    '/api/records/batch-serials',
    {
      method: 'POST',
      body: JSON.stringify({ updates }),
    },
    token
  );
  return data.updatedCount;
}

export async function syncWithSheetNow(
  token: string,
  reset = false
): Promise<{ records: WilayaRecord[]; settings: AppSettings; added: number }> {
  return apiRequest<{ records: WilayaRecord[]; settings: AppSettings; added: number }>(
    '/api/records/sync-sheet',
    {
      method: 'POST',
      body: JSON.stringify({ reset }),
    },
    token
  );
}

export async function saveToAttachedSheetNow(
  token: string
): Promise<{ savedCount: number; lastSavedAt: string }> {
  return apiRequest<{ savedCount: number; lastSavedAt: string }>(
    '/api/records/save-sheet',
    {
      method: 'POST',
    },
    token
  );
}

export async function updateAppSettings(
  token: string,
  settings: { cardUnitPrice: number; seasonYear: string; serialPrefix: string }
): Promise<AppSettings> {
  const data = await apiRequest<{ settings: AppSettings }>(
    '/api/settings',
    {
      method: 'PUT',
      body: JSON.stringify(settings),
    },
    token
  );
  return data.settings;
}

export async function uploadBaridimobReceiptImage(token: string, file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('يُسمح فقط برفع صور بصيغة PNG أو JPG أو WebP.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('حجم صورة الوصل يجب أن يكون أقل من 5 ميغابايت.');
  }

  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.readAsDataURL(file);
  });

  const data = await apiRequest<{ imageUrl: string }>(
    '/api/uploads/baridimob',
    {
      method: 'POST',
      body: JSON.stringify({ base64Data }),
    },
    token
  );
  return data.imageUrl;
}

export async function fetchAuthorizedReceiptBlobUrl(
  token: string,
  imageUrl: string
): Promise<string> {
  if (!imageUrl) return '';
  if (/^https?:\/\//i.test(imageUrl)) return imageUrl;

  const res = await fetch(imageUrl, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    throw new Error('تعذر تحميل صورة وصل بريدي موب.');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
