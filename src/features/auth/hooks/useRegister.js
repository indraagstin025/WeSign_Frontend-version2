import { useState } from "react";
import { registerUser } from "../api/authService";
import { sanitizeText, sanitizeEmail, isValidEmail, isValidName, validatePasswordStrength } from "../../../utils/sanitize";

/**
 * Hook to manage the logic of the Registration Form.
 * Handles password strength validation, input sanitization, and success state.
 *
 * Tidak ada auto-redirect: setelah register sukses, halaman menampilkan
 * instruksi verifikasi email agar pengguna tidak meninggalkan konteks.
 *
 * @returns {{
 *   state: {
 *     formData: {
 *       name: string,
 *       email: string,
 *       password: string,
 *       confirmPassword: string,
 *       isCompany: boolean
 *     },
 *     loading: boolean,
 *     error: string,
 *     success: string,
 *     showPassword: boolean,
 *     showConfirm: boolean,
 *     passwordErrors: string[],
 *     isPasswordValid: boolean
 *   },
 *   actions: {
 *     handleFieldChange: (e: import('react').ChangeEvent<HTMLInputElement>) => void,
 *     setAccountType: (isCompany: boolean) => void,
 *     handleRegister: (e: import('react').FormEvent) => Promise<void>,
 *     togglePasswordVisibility: () => void,
 *     toggleConfirmVisibility: () => void
 *   }
 * }}
 */
export const useRegister = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    isCompany: false,
  });

  // Tidak ada auto-redirect lagi, user akan melihat halaman sukses.

  const handleFieldChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const setAccountType = (isCompany) => {
    setFormData((prev) => ({ ...prev, isCompany }));
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setSuccess("");
    setError("");

    // Client-side Validation: Matching Passwords
    if (formData.password !== formData.confirmPassword) {
      setError("Kata sandi dan konfirmasi sandi tidak cocok.");
      return;
    }

    // Client-side Validation: Password Strength (match backend requirements)
    const passwordValidation = validatePasswordStrength(formData.password);
    if (!passwordValidation.isValid) {
      setError(`Password lemah: ${passwordValidation.errors.join(", ")}.`);
      return;
    }

    // Sanitization
    const cleanName = sanitizeText(formData.name);
    const cleanEmail = sanitizeEmail(formData.email);

    // Name Validation
    if (!isValidName(cleanName)) {
      setError("Nama harus terdiri dari 2 hingga 100 karakter yang valid.");
      return;
    }

    // Email Validation
    if (!isValidEmail(cleanEmail)) {
      setError("Format email tidak valid. Contoh: nama@email.com");
      return;
    }

    setLoading(true);

    try {
      const result = await registerUser({
        name: cleanName,
        email: cleanEmail,
        password: formData.password,
        isCompany: formData.isCompany,
      });

      if (result?.success) {
        setSuccess(result.message || "Registrasi berhasil! Silakan cek email Anda untuk memverifikasi akun.");
      }
    } catch (err) {
      // Jangan teruskan pesan "email sudah terdaftar" mentah-mentah:
      // itu memungkinkan penyerang memetakan akun. Validasi input tetap
      // ditampilkan spesifik; kegagalan lain memakai pesan generik.
      if (err?.code === "VALIDATION_ERROR" || err?.code === "PASSWORD_TOO_WEAK") {
        setError(err.message || "Data registrasi tidak valid.");
      } else {
        setError(
          "Registrasi gagal. Periksa kembali data Anda, atau masuk jika sudah memiliki akun."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const togglePasswordVisibility = () => setShowPassword(!showPassword);
  const toggleConfirmVisibility = () => setShowConfirm(!showConfirm);

  // Derived Values - Use centralized password validation from sanitize.js
  const passwordValidation = formData.password ? validatePasswordStrength(formData.password) : { isValid: false, errors: [] };
  const passwordErrors = passwordValidation.errors;
  const isPasswordValid = formData.password.length > 0 && passwordValidation.isValid;

  return {
    state: {
      formData,
      loading,
      error,
      success,
      showPassword,
      showConfirm,
      passwordErrors,
      isPasswordValid,
    },
    actions: {
      handleFieldChange,
      setAccountType,
      handleRegister,
      togglePasswordVisibility,
      toggleConfirmVisibility,
    },
  };
};
