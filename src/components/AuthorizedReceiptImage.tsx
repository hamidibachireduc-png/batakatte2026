import React, { useEffect, useState } from 'react';
import { fetchAuthorizedReceiptBlobUrl } from '../services/wilayaService';

interface AuthorizedReceiptImageProps {
  src: string;
  token: string;
  alt: string;
  className?: string;
}

export const AuthorizedReceiptImage: React.FC<AuthorizedReceiptImageProps> = ({
  src,
  token,
  alt,
  className = 'max-w-full h-auto rounded',
}) => {
  const [objectUrl, setObjectUrl] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    let createdBlobUrl = '';

    if (!src) {
      setObjectUrl('');
      setError('');
      return;
    }

    if (/^https?:\/\//i.test(src)) {
      setObjectUrl(src);
      setError('');
      return;
    }

    setLoading(true);
    setError('');
    fetchAuthorizedReceiptBlobUrl(token, src)
      .then((url) => {
        if (!active) {
          if (url.startsWith('blob:')) URL.revokeObjectURL(url);
          return;
        }
        if (url.startsWith('blob:')) createdBlobUrl = url;
        setObjectUrl(url);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'تعذر عرض الصورة.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [src, token]);

  if (!src) return null;
  if (loading) {
    return (
      <div className="p-4 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
        جاري تحميل صورة الوصل...
      </div>
    );
  }
  if (error) {
    return (
      <div className="p-3 text-center text-xs text-red-700 bg-red-50 rounded-lg border border-red-200">
        {error}
      </div>
    );
  }
  if (!objectUrl) return null;

  return <img src={objectUrl} alt={alt} className={className} />;
};
