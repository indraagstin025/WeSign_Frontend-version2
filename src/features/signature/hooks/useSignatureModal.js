import { useState, useCallback } from 'react';
import { toast } from 'react-toastify';
import { useSignatureCanvas } from './useSignatureCanvas';

/**
 * FUNGSI HELPER: Memotong (crop) otomatis area transparan berlebih pada canvas.
 * Ini menjamin border merah akan menempel super ketat pada teks atau coretan.
 */
const trimCanvas = (canvas) => {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const l = pixels.data.length;
  let bound = { top: null, left: null, right: null, bottom: null };

  // Scan setiap pixel untuk mencari batas tinta (pixel yang tidak transparan)
  for (let i = 0; i < l; i += 4) {
    if (pixels.data[i + 3] !== 0) {
      const x = (i / 4) % canvas.width;
      const y = Math.floor((i / 4) / canvas.width);

      if (bound.top === null) bound.top = y;
      if (bound.left === null || x < bound.left) bound.left = x;
      if (bound.right === null || x > bound.right) bound.right = x;
      if (bound.bottom === null || y > bound.bottom) bound.bottom = y;
    }
  }

  // Jika kanvas kosong, kembalikan aslinya
  if (bound.top === null) return canvas;

  // Perbaikan Asimetris: 0px samping (Perfect Hug), 15px atas-bawah (Breathing Room)
  const paddingX = 0; 
  const paddingY = 15;
  
  const trimWidth = bound.right - bound.left + 1 + (paddingX * 2);
  const trimHeight = bound.bottom - bound.top + 1 + (paddingY * 2);

  const trimmedCanvas = document.createElement('canvas');
  trimmedCanvas.width = trimWidth;
  trimmedCanvas.height = trimHeight;
  const trimmedCtx = trimmedCanvas.getContext('2d');

  // Gambar ulang bagian yang ada tintanya saja ke kanvas baru
  trimmedCtx.drawImage(
    canvas,
    Math.max(0, bound.left - paddingX),
    Math.max(0, bound.top - paddingY),
    trimWidth,
    trimHeight,
    0, 0, trimWidth, trimHeight
  );

  return trimmedCanvas;
};


/**
 * @hook useSignatureModal
 * @description Manages state for the multi-tab signature modal.
 */
export const useSignatureModal = (isOpen, onSave, onClose) => {
  const [activeTab, setActiveTab] = useState('draw');
  const [fullName, setFullName] = useState('');
  const [initials, setInitials] = useState('');
  const [typedName, setTypedName] = useState('');
  const [selectedFont, setSelectedFont] = useState('font-dancing');
  const [uploadedImage, setUploadedImage] = useState(null);

  const { state: canvasState, actions: canvasActions } = useSignatureCanvas(
    isOpen && activeTab === 'draw', 
    () => {}, 
    onClose
  );

  const handleTabChange = (tab) => {
    setActiveTab(tab);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const MAX_SIZE = 2 * 1024 * 1024; // 2 MB (sesuai batas backend signature assets)
    if (file.size > MAX_SIZE) {
      toast.error('Ukuran file maksimal 2 MB. Pilih file yang lebih kecil atau kompres dulu.');
      e.target.value = '';
      return;
    }

    // Hanya PNG/JPG karena PDF signing (pdf-lib) hanya mendukung embed PNG dan JPEG.
    const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/jpg'];
    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error('Format tidak didukung. Gunakan gambar PNG atau JPG.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const rawDataUrl = event.target.result;
      // Jika data URL melebihi batas payload signing backend (~500KB / 700k chars), kompres via canvas
      if (typeof rawDataUrl === 'string' && rawDataUrl.length > 600_000) {
        const img = new Image();
        img.onload = () => {
          const maxDim = 900;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const outputMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          const compressed = canvas.toDataURL(outputMime, 0.85);
          setUploadedImage(compressed.length <= 650_000 ? compressed : canvas.toDataURL('image/jpeg', 0.78));
        };
        img.onerror = () => setUploadedImage(rawDataUrl);
        img.src = rawDataUrl;
        return;
      }
      setUploadedImage(rawDataUrl);
    };
    reader.onerror = () => {
      toast.error('Gagal membaca file. Coba pilih ulang atau pakai file lain.');
    };
    reader.readAsDataURL(file);
  };

  const handleFinalSave = useCallback(() => {
    let dataUrl = null;

    if (activeTab === 'draw') {
      if (canvasState.isEmpty) return;
      // Gunakan fitur Crop Otomatis untuk coretan tangan agar bounding box ketat!
      const finalCanvas = trimCanvas(canvasState.canvasRef.current);
      dataUrl = finalCanvas.toDataURL('image/png');
    } 
    else if (activeTab === 'type') {
      if (!typedName.trim()) return;
      
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const dpr = window.devicePixelRatio || 2;
      
      let fontName = 'Dancing Script';
      if (selectedFont === 'font-caveat') fontName = 'Caveat';
      if (selectedFont === 'font-sacramento') fontName = 'Sacramento';
      if (selectedFont === 'font-inter') fontName = 'Inter';
      
      const fontSize = 80;
      
      // 1. Buat kanvas raksasa sementara agar huruf apa pun tidak ada yang terpotong
      const safeWidth = 1000 * dpr;
      const safeHeight = 400 * dpr;
      
      canvas.width = safeWidth;
      canvas.height = safeHeight;
      ctx.scale(dpr, dpr);
      
      // 2. Render teks tepat di tengah-tengah kanvas raksasa
      ctx.clearRect(0, 0, safeWidth, safeHeight);
      ctx.font = `${fontSize}px "${fontName}", cursive, sans-serif`;
      ctx.fillStyle = canvasState.color || '#334155';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      
      ctx.fillText(typedName, (safeWidth / dpr) / 2, (safeHeight / dpr) / 2);
      
      // 3. Gunakan fitur Crop Otomatis untuk memotong semua ruang kosong di kiri/kanan/atas/bawah
      const finalCanvas = trimCanvas(canvas);
      dataUrl = finalCanvas.toDataURL('image/png');
    } 
    else if (activeTab === 'upload') {
      if (!uploadedImage) return;
      dataUrl = uploadedImage;
    }

    if (dataUrl) {
      onSave(dataUrl);
      onClose();
      setTypedName('');
      setUploadedImage(null);
    }
  }, [activeTab, typedName, selectedFont, uploadedImage, canvasState, onSave, onClose]);

  const clear = () => {
    if (activeTab === 'draw') canvasActions.clear();
    else if (activeTab === 'type') setTypedName('');
    else if (activeTab === 'upload') setUploadedImage(null);
  };

  return {
    state: {
      activeTab,
      fullName,
      initials,
      typedName,
      selectedFont,
      uploadedImage,
      canvasState,
      isSaveDisabled: (
        (activeTab === 'draw' && canvasState.isEmpty) ||
        (activeTab === 'type' && !typedName.trim()) ||
        (activeTab === 'upload' && !uploadedImage)
      )
    },
    actions: {
      setActiveTab: handleTabChange,
      setFullName,
      setInitials,
      setTypedName,
      setSelectedFont,
      handleFileUpload,
      clear,
      save: handleFinalSave,
      canvasActions
    }
  };
};
