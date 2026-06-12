"use client";
import { uploadImage } from "@/lib/uploadImage";
import { supabase } from "@/utils/supabase/client";
import { useEffect, useState } from "react";

export default function ProfileModal({ isOpen, onClose, profile, onUpdated }) {
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState({ name: "", mobile: "", address: "", image: null });
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // sync form เมื่อ profile เปลี่ยน
  useEffect(() => {
    if (profile) {
      setForm({
        name: profile.name || "",
        mobile: profile.mobile || "",
        address: profile.address || "",
        image: null,
      });
      setPreview(profile.img || null);
    }
  }, [profile]);

  // reset เมื่อปิด modal
  useEffect(() => {
    if (!isOpen) {
      setIsEditing(false);
      setError("");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setForm({ ...form, image: file });
    setPreview(URL.createObjectURL(file));
  };

  const handleSave = async () => {
    if (!form.name) {
      setError("Name is required");
      return;
    }
    setSaving(true);
    setError("");

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      let imgUrl = profile.img || null;
      let imgPath = profile.img_path || null;

      // อัปโหลดรูปใหม่ถ้ามี
      if (form.image instanceof File) {
        const uploaded = await uploadImage(form.image, "customers");
        imgUrl = uploaded.url;
        imgPath = uploaded.path;
      }

      const res = await fetch(`/api/customers/${user.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: form.name,
          customer_mobile: form.mobile,
          customer_address: form.address,
          img_url: imgUrl,
          img_path: imgPath,
        }),
      });

      const result = await res.json();
      if (!res.ok) {
        setError(result.error || "Update failed");
        return;
      }

      // อัปเดต localStorage
      const updatedProfile = {
        ...profile,
        name: form.name,
        mobile: form.mobile,
        address: form.address,
        img: imgUrl,
      };
      localStorage.setItem("userProfile", JSON.stringify(updatedProfile));

      setIsEditing(false);
      if (onUpdated) onUpdated(updatedProfile);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/20 backdrop-blur-sm">
      <div className="bg-white w-full max-w-md p-8 rounded-2xl shadow-2xl relative">
        {profile ? (
          <>
            {/* Header */}
            <div className="flex justify-between items-center mb-6">
              <h1 className="text-2xl font-bold text-gray-800">My Profile</h1>

              {/* รูปโปรไฟล์ */}
              <div className="relative">
                <img
                  src={preview || `https://ui-avatars.com/api/?name=${form.name || 'User'}&background=EBF4FF&color=1E3A8A`}
                  alt="Profile"
                  className="w-20 h-20 rounded-2xl object-cover border"
                  onError={(e) => { e.target.src = "https://ui-avatars.com/api/?name=User&background=EBF4FF&color=1E3A8A"; }}
                />
                {isEditing && (
                  <label className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-2xl cursor-pointer">
                    <span className="text-white text-xs font-medium">Change</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            {/* Fields */}
            <div className="space-y-4">
              <Field label="Name">
                {isEditing ? (
                  <input
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-gray-800 focus:ring-2 focus:ring-blue-400 focus:outline-none"
                  />
                ) : (
                  <p className="text-lg text-gray-700 pb-1">{profile.name}</p>
                )}
              </Field>

              <Field label="Tel">
                {isEditing ? (
                  <input
                    name="mobile"
                    value={form.mobile}
                    onChange={handleChange}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-gray-800 focus:ring-2 focus:ring-blue-400 focus:outline-none"
                  />
                ) : (
                  <p className="text-lg text-gray-700 pb-1">{profile.mobile || "-"}</p>
                )}
              </Field>

              <Field label="Address">
                {isEditing ? (
                  <textarea
                    name="address"
                    value={form.address}
                    onChange={handleChange}
                    rows={3}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-gray-800 focus:ring-2 focus:ring-blue-400 focus:outline-none"
                  />
                ) : (
                  <p className="text-lg text-gray-700">{profile.address || "-"}</p>
                )}
              </Field>
            </div>

            {error && (
              <p className="mt-3 text-sm text-red-500 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                {error}
              </p>
            )}

            {/* Buttons */}
            <div className="flex gap-3 mt-8">
              {isEditing ? (
                <>
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    className={`flex-1 py-2 rounded-xl bg-blue-600 text-white font-medium hover:bg-blue-700 transition ${saving ? "opacity-60 cursor-not-allowed" : ""}`}
                  >
                    {saving ? "Saving..." : "Save"}
                  </button>
                  <button
                    onClick={() => { setIsEditing(false); setError(""); }}
                    className="flex-1 py-2 rounded-xl bg-gray-100 text-gray-700 font-medium hover:bg-gray-200 transition"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setIsEditing(true)}
                    className="flex-1 py-2 rounded-xl bg-blue-600 text-white font-medium hover:bg-blue-700 transition"
                  >
                    Edit
                  </button>
                  <button
                    onClick={onClose}
                    className="flex-1 py-2 rounded-xl bg-gray-100 text-gray-700 font-medium hover:bg-gray-200 transition"
                  >
                    Close
                  </button>
                </>
              )}
            </div>
          </>
        ) : (
          <p className="text-center text-red-500 p-10">ไม่พบข้อมูลโปรไฟล์</p>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <label className="text-sm text-gray-400 font-bold block mb-1">{label}</label>
      {children}
    </div>
  );
}
