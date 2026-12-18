import React, { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  UploadCloud,
  FileCheck2,
  Loader2,
  FileText,
  User,
  Calendar,
  Hash,
  Users,
  ArrowLeft,
} from 'lucide-react';
import {
  getSignatureVerification,
  unlockSignatureVerification,
  verifyUploadedSignatureFile,
} from '../api/verificationService';

const MAX_VERIFY_FILE_BYTES = 10 * 1024 * 1024;

const formatDateTime = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};

const VerifySignaturePage = () => {
  const { signatureId } = useParams();

  const [loading, setLoading] = useState(true);
  const [fatalError, setFatalError] = useState('');
  const [meta, setMeta] = useState(null);

  // PIN unlock state
  const [accessCode, setAccessCode] = useState('');
  const [verifiedPin, setVerifiedPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [isUnlocking, setIsUnlocking] = useState(false);
  const pinInputRef = useRef(null);

  // PDF upload verification state
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [isVerifyingFile, setIsVerifyingFile] = useState(false);
  const [verificationResult, setVerificationResult] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    let active = true;

    const loadVerification = async () => {
      if (!signatureId) {
        setFatalError('ID tanda tangan tidak ditemukan pada URL.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setFatalError('');
      try {
        const res = await getSignatureVerification(signatureId);
        if (!active) return;
        setMeta(res?.data || null);
      } catch (err) {
        if (!active) return;
        setFatalError(err?.message || 'Data tanda tangan tidak ditemukan atau tidak valid.');
      } finally {
        if (active) setLoading(false);
      }
    };

    loadVerification();
    return () => {
      active = false;
    };
  }, [signatureId]);

  const handleUnlockSubmit = async (e) => {
    e.preventDefault();
    const cleanedPin = accessCode.trim();
    if (!cleanedPin) {
      setPinError('Kode akses (PIN) wajib diisi.');
      pinInputRef.current?.focus();
      return;
    }

    setIsUnlocking(true);
    setPinError('');
    try {
      const res = await unlockSignatureVerification(signatureId, cleanedPin);
      setVerifiedPin(cleanedPin);
      setMeta((prev) => ({
        ...(prev || {}),
        ...(res?.data || {}),
        isLocked: false,
        requireUpload: true,
      }));
    } catch (err) {
      setPinError(err?.message || 'Kode akses salah. Periksa kembali PIN Anda.');
      pinInputRef.current?.focus();
    } finally {
      setIsUnlocking(false);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    setFileError('');
    setVerificationResult(null);

    if (!file) {
      setSelectedFile(null);
      return;
    }

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setFileError('Hanya dokumen berformat PDF yang dapat diverifikasi.');
      setSelectedFile(null);
      e.target.value = '';
      return;
    }

    if (file.size > MAX_VERIFY_FILE_BYTES) {
      setFileError('Ukuran file PDF melebihi batas maksimal 10 MB.');
      setSelectedFile(null);
      e.target.value = '';
      return;
    }

    setSelectedFile(file);
  };

  const handleVerifyFileSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setFileError('Pilih file PDF yang ingin diverifikasi terlebih dahulu.');
      fileInputRef.current?.focus();
      return;
    }

    setIsVerifyingFile(true);
    setFileError('');
    try {
      const res = await verifyUploadedSignatureFile(signatureId, selectedFile, verifiedPin);
      const data = res?.data || {};
      if (data.isLocked) {
        setMeta((prev) => ({ ...(prev || {}), ...data, isLocked: true }));
        setPinError('Dokumen dilindungi PIN. Masukkan kode akses terlebih dahulu.');
        return;
      }
      setVerificationResult({
        ...data,
        message: res?.message,
        isValid: Boolean(data.isValid || data.isHashMatch),
      });
    } catch (err) {
      setFileError(err?.message || 'Gagal memverifikasi file PDF. Silakan coba lagi.');
    } finally {
      setIsVerifyingFile(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 py-10 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-600 dark:text-zinc-300 hover:text-emerald-600 transition-colors no-underline"
          >
            <ArrowLeft size={16} /> Kembali ke WeSign
          </Link>
          <span className="text-xs font-bold uppercase tracking-widest text-emerald-600">
            Verifikasi Publik
          </span>
        </div>

        <main className="bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-xl overflow-hidden">
          <div className="px-6 py-6 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/60">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
                <ShieldCheck size={24} />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-white">
                  Verifikasi Keaslian Dokumen
                </h1>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Cocokkan integritas kriptografi PDF terhadap catatan tanda tangan resmi WeSign.
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 space-y-6">
            {loading && (
              <div role="status" className="py-12 flex flex-col items-center gap-3 text-center">
                <Loader2 size={32} className="animate-spin text-emerald-600" />
                <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
                  Memeriksa catatan QR Code di server...
                </p>
              </div>
            )}

            {!loading && fatalError && (
              <div
                role="alert"
                className="p-5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 flex items-start gap-3"
              >
                <ShieldAlert size={22} className="text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-bold text-rose-800 dark:text-rose-200">
                    Tanda Tangan Tidak Ditemukan
                  </h2>
                  <p className="text-sm text-rose-700 dark:text-rose-300 mt-1">{fatalError}</p>
                </div>
              </div>
            )}

            {!loading && !fatalError && meta && (
              <>
                <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/60 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                    <FileText size={14} /> Informasi QR Terdaftar
                  </div>
                  <p className="text-base font-bold text-zinc-900 dark:text-white">
                    {meta.documentTitle || 'Dokumen Terdaftar'}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono break-all">
                    ID: {signatureId}
                  </p>
                </div>

                {/* TAHAP 1: BUKA KUNCI PIN */}
                {meta.isLocked ? (
                  <form onSubmit={handleUnlockSubmit} noValidate className="space-y-4">
                    <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 flex items-start gap-3">
                      <Lock size={18} className="text-amber-600 shrink-0 mt-0.5" />
                      <div className="text-sm text-amber-800 dark:text-amber-200">
                        <p className="font-semibold">Dokumen Dilindungi Kode Akses (PIN)</p>
                        <p className="text-xs mt-0.5">
                          Masukkan PIN verifikasi yang diberikan pemilik/penandatangan dokumen untuk melanjutkan.
                        </p>
                        {meta.lockedUntil && (
                          <p className="text-xs font-semibold mt-1">
                            Terkunci sementara hingga: {formatDateTime(meta.lockedUntil)}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="verify-access-code"
                        className="block text-sm font-semibold text-zinc-700 dark:text-zinc-200"
                      >
                        Kode Akses (PIN) <span aria-hidden="true" className="text-rose-500">*</span>
                      </label>
                      <input
                        ref={pinInputRef}
                        id="verify-access-code"
                        name="accessCode"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        enterKeyHint="done"
                        required
                        value={accessCode}
                        onChange={(e) => {
                          setAccessCode(e.target.value);
                          if (pinError) setPinError('');
                        }}
                        aria-invalid={pinError ? 'true' : 'false'}
                        aria-describedby={pinError ? 'verify-pin-error' : 'verify-pin-help'}
                        placeholder="Masukkan kode akses dokumen"
                        className="w-full px-4 py-3 text-base rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white focus-visible:outline-2 focus-visible:outline-emerald-600"
                      />
                      {pinError ? (
                        <p id="verify-pin-error" role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                          {pinError}
                        </p>
                      ) : (
                        <p id="verify-pin-help" className="text-xs text-zinc-500 dark:text-zinc-400">
                          Percobaan salah berulang akan mengunci verifikasi sementara demi keamanan.
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={isUnlocking}
                      className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold border-none cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {isUnlocking ? <Loader2 size={18} className="animate-spin" /> : <Lock size={16} />}
                      {isUnlocking ? 'Memeriksa PIN...' : 'Buka Kunci Verifikasi'}
                    </button>
                  </form>
                ) : (
                  /* TAHAP 2: UNGGAH PDF UNTUK COCOKKAN HASH */
                  <form onSubmit={handleVerifyFileSubmit} noValidate className="space-y-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="verify-pdf-file"
                        className="block text-sm font-semibold text-zinc-700 dark:text-zinc-200"
                      >
                        Unggah File PDF Bertanda Tangan <span aria-hidden="true" className="text-rose-500">*</span>
                      </label>
                      <div className="border-2 border-dashed border-zinc-300 dark:border-zinc-700 rounded-2xl p-6 text-center bg-zinc-50/50 dark:bg-zinc-950/30 space-y-3">
                        <UploadCloud size={32} className="mx-auto text-emerald-600" />
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                            {selectedFile ? selectedFile.name : 'Pilih file PDF yang diterima untuk dicek keasliannya'}
                          </p>
                          <p id="verify-file-help" className="text-xs text-zinc-500 dark:text-zinc-400">
                            Format PDF, maksimal 10 MB. File hanya dihitung hash SHA-256 dan tidak disimpan ulang.
                          </p>
                        </div>
                        <input
                          ref={fileInputRef}
                          id="verify-pdf-file"
                          name="file"
                          type="file"
                          accept=".pdf,application/pdf"
                          required
                          onChange={handleFileChange}
                          aria-invalid={fileError ? 'true' : 'false'}
                          aria-describedby={fileError ? 'verify-file-error' : 'verify-file-help'}
                          className="block mx-auto text-xs text-zinc-600 dark:text-zinc-300 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 cursor-pointer"
                        />
                      </div>
                      {fileError && (
                        <p id="verify-file-error" role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                          {fileError}
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={isVerifyingFile}
                      className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold border-none cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {isVerifyingFile ? <Loader2 size={18} className="animate-spin" /> : <FileCheck2 size={18} />}
                      {isVerifyingFile ? 'Memverifikasi Integritas...' : 'Verifikasi Keaslian PDF'}
                    </button>
                  </form>
                )}

                {/* HASIL VERIFIKASI */}
                {verificationResult && (
                  <section
                    aria-live="polite"
                    className={`p-5 rounded-2xl border space-y-4 ${
                      verificationResult.isValid
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/50'
                        : 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/50'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {verificationResult.isValid ? (
                        <ShieldCheck size={24} className="text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <ShieldAlert size={24} className="text-rose-600 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                          {verificationResult.isValid
                            ? 'Dokumen Asli & Terverifikasi'
                            : 'Dokumen Tidak Cocok (Hash Mismatch)'}
                        </h2>
                        <p className="text-sm text-zinc-600 dark:text-zinc-300 mt-0.5">
                          {verificationResult.message ||
                            verificationResult.verificationMessage ||
                            (verificationResult.isValid
                              ? 'Hash file PDF identik dengan arsip tanda tangan digital di sistem.'
                              : 'File PDF yang diunggah telah diubah atau berbeda dari dokumen final yang ditandatangani.')}
                        </p>
                      </div>
                    </div>

                    {verificationResult.isValid && (
                      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm pt-2 border-t border-emerald-200/60 dark:border-emerald-800/40">
                        <div className="flex items-start gap-2">
                          <User size={15} className="text-emerald-600 mt-0.5 shrink-0" />
                          <div>
                            <dt className="text-xs text-zinc-500 dark:text-zinc-400">Penandatangan</dt>
                            <dd className="font-semibold text-zinc-900 dark:text-white">
                              {verificationResult.signerName || '-'}
                            </dd>
                            {verificationResult.signerEmail && (
                              <dd className="text-xs text-zinc-500 dark:text-zinc-400">
                                {verificationResult.signerEmail}
                              </dd>
                            )}
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <Calendar size={15} className="text-emerald-600 mt-0.5 shrink-0" />
                          <div>
                            <dt className="text-xs text-zinc-500 dark:text-zinc-400">Waktu Tanda Tangan</dt>
                            <dd className="font-semibold text-zinc-900 dark:text-white">
                              {formatDateTime(verificationResult.signedAt)}
                            </dd>
                          </div>
                        </div>
                        {verificationResult.storedFileHash && (
                          <div className="sm:col-span-2 flex items-start gap-2">
                            <Hash size={15} className="text-emerald-600 mt-0.5 shrink-0" />
                            <div className="min-w-0">
                              <dt className="text-xs text-zinc-500 dark:text-zinc-400">SHA-256 Dokumen Final</dt>
                              <dd className="font-mono text-xs text-zinc-800 dark:text-zinc-200 break-all">
                                {verificationResult.storedFileHash}
                              </dd>
                            </div>
                          </div>
                        )}
                      </dl>
                    )}

                    {Array.isArray(verificationResult.groupSigners) && verificationResult.groupSigners.length > 0 && (
                      <div className="pt-3 border-t border-emerald-200/60 dark:border-emerald-800/40 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          <Users size={14} /> Seluruh Penandatangan Grup ({verificationResult.groupSigners.length})
                        </div>
                        <ul className="space-y-1.5">
                          {verificationResult.groupSigners.map((signer, idx) => (
                            <li
                              key={`${signer.email || signer.name}-${idx}`}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs bg-white/80 dark:bg-zinc-900/60 px-3 py-2 rounded-xl border border-emerald-100 dark:border-emerald-900/40"
                            >
                              <span className="font-semibold text-zinc-800 dark:text-zinc-100">
                                {signer.name} <span className="font-normal text-zinc-500">({signer.email})</span>
                              </span>
                              <span className="text-zinc-500 dark:text-zinc-400">
                                {formatDateTime(signer.signedAt)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </section>
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};

export default VerifySignaturePage;
