import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, ShieldCheck, QrCode, Layers } from 'lucide-react';
import { Button } from '@/components/UI/button';
import { Badge } from '@/components/UI/badge';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/UI/card';
import { fadeInUp, staggerContainer, scaleUp } from '@/lib/animations';

const PricingSection = () => {
  const navigate = useNavigate();

  return (
    <section className="py-32 px-6 max-w-7xl mx-auto overflow-hidden relative" id="harga">
      <motion.div
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: '-100px' }}
        variants={fadeInUp}
        className="text-center max-w-3xl mx-auto mb-20"
      >
        <h2 className="text-4xl md:text-5xl font-heading font-bold mb-6 text-zinc-900 dark:text-white">
          Akses Penuh, Tanpa Biaya Langganan
        </h2>
        <p className="text-xl text-zinc-600 dark:text-zinc-400">
          Satu akun WeSign langsung mencakup tanda tangan personal, paket massal, audit trail, dan verifikasi QR publik.
        </p>
      </motion.div>

      <motion.div
        variants={staggerContainer}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: '-100px' }}
        className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center"
      >
        {/* Personal Signing */}
        <motion.div variants={fadeInUp} className="h-full">
          <Card className="h-full rounded-3xl bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 flex flex-col">
            <CardHeader className="pb-8 border-b border-zinc-100 dark:border-zinc-700 mb-8 text-center sm:text-left">
              <CardTitle className="text-2xl font-heading mb-2 text-zinc-900 dark:text-white flex items-center gap-2 justify-center sm:justify-start">
                <ShieldCheck className="w-5 h-5 text-primary" /> Personal Vault
              </CardTitle>
              <CardDescription className="h-10 text-zinc-500">
                Kelola dan tanda tangani dokumen pribadi secara cepat & aman.
              </CardDescription>
              <div className="mt-4">
                <span className="text-4xl font-heading font-bold text-zinc-900 dark:text-white">200</span>
                <span className="text-zinc-500 font-medium text-sm ml-2">dokumen personal</span>
              </div>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col">
              <ul className="space-y-4 mb-10 flex-1">
                <li className="flex items-center gap-3 text-zinc-700 dark:text-zinc-300">
                  <CheckCircle2 className="text-primary w-5 h-5 flex-shrink-0" />
                  <span className="text-sm font-medium">PDF hingga 10 MB per file</span>
                </li>
                <li className="flex items-center gap-3 text-zinc-700 dark:text-zinc-300">
                  <CheckCircle2 className="text-primary w-5 h-5 flex-shrink-0" />
                  <span className="text-sm font-medium">Verifikasi QR & hash SHA-256 publik</span>
                </li>
                <li className="flex items-center gap-3 text-zinc-700 dark:text-zinc-300">
                  <CheckCircle2 className="text-primary w-5 h-5 flex-shrink-0" />
                  <span className="text-sm font-medium">Audit Trail & PIN proteksi dokumen</span>
                </li>
              </ul>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/register')}
                className="w-full py-6 rounded-xl border-2 font-bold hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Daftar Gratis
              </Button>
            </CardContent>
          </Card>
        </motion.div>

        {/* Verifikasi QR Publik */}
        <motion.div variants={scaleUp} className="h-full transform md:-translate-y-4 relative z-10">
          <Card className="h-full rounded-3xl bg-zinc-900 dark:bg-zinc-950 border-zinc-800 shadow-2xl flex flex-col text-white relative">
            <Badge className="absolute top-0 right-8 transform -translate-y-1/2 rounded-full px-4 py-1 text-xs uppercase tracking-wide gap-1.5 border-none shadow-md">
              <QrCode className="w-3.5 h-3.5" /> Termasuk di Akun
            </Badge>
            <CardHeader className="pb-8 border-b border-zinc-800 mb-8 text-center sm:text-left">
              <CardTitle className="text-2xl font-heading mb-2 text-white">Verifikasi & Integritas</CardTitle>
              <CardDescription className="h-10 text-zinc-400">
                Pastikan keaslian setiap dokumen bertanda tangan lewat QR & hash kriptografis.
              </CardDescription>
              <div className="mt-4 flex items-baseline gap-2 justify-center sm:justify-start">
                <span className="text-4xl font-heading font-bold text-white">SHA-256</span>
                <span className="text-zinc-400 font-medium text-sm">+ PAdES PDF</span>
              </div>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col">
              <ul className="space-y-4 mb-10 flex-1">
                <li className="flex items-center gap-3 font-medium text-white">
                  <CheckCircle2 className="text-primary w-5 h-5 flex-shrink-0" />
                  <span className="text-sm">Halaman verifikasi QR publik tanpa perlu login</span>
                </li>
                <li className="flex items-center gap-3 font-medium text-white">
                  <CheckCircle2 className="text-primary w-5 h-5 flex-shrink-0" />
                  <span className="text-sm">Proteksi PIN opsional dengan lockout otomatis</span>
                </li>
                <li className="flex items-center gap-3 font-medium text-white">
                  <CheckCircle2 className="text-primary w-5 h-5 flex-shrink-0" />
                  <span className="text-sm">Lampiran sertifikat & jejak Audit Trail lengkap</span>
                </li>
              </ul>
              <Button
                type="button"
                onClick={() => navigate('/register')}
                className="w-full py-6 rounded-xl font-bold shadow-lg shadow-primary/20 hover:scale-[1.02] transition-transform cursor-pointer"
              >
                Mulai Sekarang
              </Button>
            </CardContent>
          </Card>
        </motion.div>

        {/* Paket Tanda Tangan */}
        <motion.div variants={fadeInUp} className="h-full">
          <Card className="h-full rounded-3xl bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 flex flex-col">
            <CardHeader className="pb-8 border-b border-zinc-100 dark:border-zinc-700 mb-8 text-center sm:text-left">
              <CardTitle className="text-2xl font-heading mb-2 text-zinc-900 dark:text-white flex items-center gap-2 justify-center sm:justify-start">
                <Layers className="w-5 h-5 text-primary" /> Paket Massal
              </CardTitle>
              <CardDescription className="h-10 text-zinc-500">
                Proses banyak dokumen sekaligus dalam satu paket terstruktur.
              </CardDescription>
              <div className="mt-4">
                <span className="text-4xl font-heading font-bold text-zinc-900 dark:text-white">5</span>
                <span className="text-zinc-500 font-medium text-sm ml-2">dokumen / paket</span>
              </div>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col">
              <ul className="space-y-4 mb-10 flex-1">
                <li className="flex items-center gap-3 text-zinc-700 dark:text-zinc-300">
                  <CheckCircle2 className="text-primary w-5 h-5 flex-shrink-0" />
                  <span className="text-sm font-medium">Direct upload tervalidasi SHA-256</span>
                </li>
                <li className="flex items-center gap-3 text-zinc-700 dark:text-zinc-300">
                  <CheckCircle2 className="text-primary w-5 h-5 flex-shrink-0" />
                  <span className="text-sm font-medium">Pemrosesan async dengan retry aman</span>
                </li>
                <li className="flex items-center gap-3 text-zinc-700 dark:text-zinc-300">
                  <CheckCircle2 className="text-primary w-5 h-5 flex-shrink-0" />
                  <span className="text-sm font-medium">Simpan aset tanda tangan default</span>
                </li>
              </ul>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/login')}
                className="w-full py-6 rounded-xl border-2 font-bold hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Masuk ke Akun
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      </motion.div>
    </section>
  );
};

export default PricingSection;
