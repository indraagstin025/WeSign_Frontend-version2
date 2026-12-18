import { useRef, useState, useCallback } from 'react';
import { uploadPackageDocuments, uploadPackageDirect } from '../api/packageService';
import { pdfjs } from 'react-pdf';
import { createLogger } from '../../../utils/logger';

const logger = createLogger('CreatePackage');

// PDF.js worker singleton — sudah di-init di main.jsx via config/pdfWorker.js.
// pdfjs masih di-import di sini untuk akses pdfjs.getDocument() (parse PDF
// untuk count halaman, tidak butuh react-pdf rendering).

/**
 * @hook useCreatePackage
 * @description Hook untuk mengelola logika create paket baru — validasi
 * file PDF lokal (password protection + scan-only detection), file batch
 * processing, direct upload ke Backblaze B2, dan submission ke server.
 *
 * @param {() => void} onSuccess - Callback saat upload sukses
 * @param {() => void} onClose - Callback tutup modal upload
 */
export const useCreatePackage = (onSuccess, onClose) => {
  const uploadIdempotencyKeyRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('General');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  /**
   * Local validation for PDF files (check for password protection and images-only/scans)
   */
  const validatePdfLocally = async (selectedFile) => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = async (e) => {
        const data = new Uint8Array(e.target.result);
        try {
          const loadingTask = pdfjs.getDocument({ 
            data,
            disableWorker: false,
            password: '', 
            disableAutoFetch: true 
          });

          const pdf = await loadingTask.promise;
          const page = await pdf.getPage(1);
          const textContent = await page.getTextContent();
          const hasText = textContent.items.length > 0;
          
          resolve({ valid: true, hasText });
        } catch (err) {
          logger.error('Validation error trace:', err.name, err.message);
          
          if (err.name === 'PasswordException' || err.name === 'PasswordResponseException' || err.message?.toLowerCase().includes('password')) {
            resolve({ 
              valid: false, 
              error: 'File PDF terproteksi password. Silakan hapus proteksi sebelum mengunggah.' 
            });
          } else if (err.message?.includes('worker')) {
            resolve({ valid: true, skipLocal: true });
          } else {
            resolve({ 
              valid: false, 
              error: 'Konten PDF tidak terbaca atau rusak secara struktur.' 
            });
          }
        }
      };
      reader.onerror = () => resolve({ valid: false, error: 'Gagal membaca file dari penyimpanan lokal.' });
      reader.readAsArrayBuffer(selectedFile);
    });
  };

  /**
   * Process and validate a batch of newly selected/dropped files
   */
  const processNewFiles = useCallback(async (newFiles) => {
    setError(null);
    let validFiles = [];
    
    setLoading(true);
    for (let f of newFiles) {
      if (f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf')) {
        setError('Beberapa file ditolak. Hanya diperbolehkan dokumen PDF.');
        continue;
      }
      if (f.size > 10 * 1024 * 1024) {
        setError(`File ${f.name} melebihi kapasitas maksimal 10MB.`);
        continue;
      }

      const validation = await validatePdfLocally(f);
      if (!validation.valid) {
        setError(`${f.name}: ${validation.error}`);
        continue;
      }
      if (validation.valid && !validation.hasText && !validation.skipLocal) {
        setError(`${f.name}: Dokumen terdeteksi hasil scan (hanya gambar). Gunakan PDF digital.`);
        continue;
      }

      const isDuplicateInArray = files.some(ef => ef.name === f.name && ef.size === f.size);
      const isDuplicateInCurrentSelection = validFiles.some(vf => vf.name === f.name && vf.size === f.size);

      if (isDuplicateInArray || isDuplicateInCurrentSelection) {
        setError(`Dokumen ${f.name} sudah Anda pilih sebelumnya.`);
        continue;
      }

      validFiles.push(f);
    }
    setLoading(false);

    if (files.length + validFiles.length > 5) {
      setError('Maksimal 5 dokumen per paket tanda tangan.');
      validFiles = validFiles.slice(0, 5 - files.length);
    }

    if (validFiles.length > 0) {
      uploadIdempotencyKeyRef.current = null;
      setFiles((prev) => {
        const updatedFiles = [...prev, ...validFiles];
        // Auto-set title if empty and this is the first batch
        if (!title && updatedFiles.length > 0) {
          setTitle(`Paket: ${updatedFiles[0].name.replace(/\.[^/.]+$/, "")}`);
        }
        return updatedFiles;
      });
    }
  }, [files, title]);

  const removeFile = (indexToRemove) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const clearFiles = () => {
    uploadIdempotencyKeyRef.current = null;
    setFiles([]);
    setTitle('');
    setCategory('General');
    setError(null);
  };

  /**
   * Helper menghitung SHA-256 hash file di browser menggunakan Web Crypto API
   */
  const calculateSha256 = async (file) => {
    try {
      const buffer = await file.arrayBuffer();
      const hashBuffer = await window.crypto.subtle.digest('SHA-256', buffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    } catch {
      return null;
    }
  };

  /**
   * Submit the package to the server
   */
  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (files.length === 0) {
      setError('Silakan pilih setidaknya 1 dokumen.');
      return;
    }

    setLoading(true);
    setError(null);

    // Hitung SHA-256 hash dokumen di browser (index-aligned agar aman untuk nama file duplikat)
    const fileHashes = [];
    for (const file of files) {
      fileHashes.push(await calculateSha256(file));
    }
    const allHashesReady = fileHashes.every(Boolean);
    const idempotencyKey =
      uploadIdempotencyKeyRef.current ||
      (uploadIdempotencyKeyRef.current = crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`);

    const submitLegacyPackageUpload = () => {
      const formData = new FormData();
      formData.append('title', title || (files[0] ? `Paket: ${files[0].name.replace(/\.[^/.]+$/, '')}` : 'Paket Dokumen'));
      formData.append('label', category);
      files.forEach((file) => {
        formData.append('documentFiles', file);
      });

      return uploadPackageDocuments(formData, { idempotencyKey });
    };

    try {
      let response;
      if (!allHashesReady) {
        response = await submitLegacyPackageUpload();
      } else {
        try {
          // Coba Direct Upload ke Backblaze B2 via Presigned URLs
          response = await uploadPackageDirect(files, title, category, {
            fileHashes,
            idempotencyKey,
          });
        } catch (directErr) {
          const status = directErr?.status;
          const isDeterministicClientError = status >= 400 && status < 500 && status !== 408;
          if (isDeterministicClientError) {
            throw directErr;
          }
          logger.warn('Direct upload paket ke Backblaze gagal, beralih ke upload server:', directErr.message);
          response = await submitLegacyPackageUpload();
        }
      }

      if (response?.status === 'success') {
        // Semua file berhasil
        setSuccess(true);
        setTimeout(() => {
          onSuccess();
          resetAndClose();
        }, 1500);
      } else if (response?.status === 'partial_success') {
        // Sebagian file gagal — tampilkan detail
        const { data } = response;
        const failedDetails = (data?.failed || [])
          .map(f => `• ${f.fileName}: ${f.reason}`)
          .join('\n');

        setSuccess(true);
        setError(
          `${data?.summary?.success} dari ${data?.summary?.total} file berhasil diunggah.\n` +
          `${data?.summary?.failed} file gagal:\n${failedDetails}`
        );
        // Tetap anggap sukses (package terbuat), tapi tampilkan warning
        setTimeout(() => {
          onSuccess();
          resetAndClose();
        }, 4000); // Beri waktu lebih lama untuk baca error detail
      }
    } catch (err) {
      setError(err.message || 'Gagal mengunggah paket. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  const resetAndClose = useCallback(() => {
    if (loading) return;
    setFiles([]);
    uploadIdempotencyKeyRef.current = null;
    setTitle('');
    setCategory('General');
    setError(null);
    setSuccess(false);
    onClose();
  }, [loading, onClose]);

  return {
    files,
    title,
    setTitle,
    category,
    setCategory,
    loading,
    error,
    setError,
    success,
    processNewFiles,
    removeFile,
    clearFiles,
    handleSubmit,
    handleClose: resetAndClose
  };
};
