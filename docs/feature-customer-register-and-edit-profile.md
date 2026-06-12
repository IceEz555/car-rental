# Customer Registration & Edit Profile

Branches: `feature/customer-register`, `feature/edit-profile`

---

## 1. ภาพรวม (Overview)

ระบบนี้เพิ่ม 2 ฟีเจอร์ให้ฝั่ง Customer:

| ฟีเจอร์ | Branch | คำอธิบาย |
|---------|--------|---------|
| Self-Registration | `feature/customer-register` | ลูกค้าสมัครสมาชิกได้เองผ่าน `/register` |
| Edit Profile | `feature/edit-profile` | ลูกค้าแก้ไขข้อมูลโปรไฟล์ผ่าน Profile Modal |

---

## 2. โครงสร้างไฟล์ที่เกี่ยวข้อง

```
src/
├── app/
│   ├── register/
│   │   └── page.jsx                  ← หน้าสมัครสมาชิก (ใหม่)
│   ├── login/
│   │   └── page.jsx                  ← แก้ไข: error message, register link
│   ├── components/
│   │   ├── NavBar.jsx                ← แก้ไข: logout, hide menu, profile update
│   │   └── MyProfileModal.jsx        ← แก้ไข: เพิ่ม Edit mode ทั้งหมด
│   └── api/
│       ├── auth/
│       │   └── register/
│       │       └── route.js          ← ใหม่: สร้าง Auth user + insert customers
│       └── customers/
│           └── [id]/
│               └── route.js          ← แก้ไข: เพิ่ม PUT handler
docs/
└── feature-customer-register-and-edit-profile.md  ← ไฟล์นี้
```

---

## 3. การตั้งค่า Supabase

### 3.1 หา API Keys

ไปที่ Supabase Dashboard → **Project Settings** → **API**

| ตัวแปร `.env.local` | ที่อยู่ใน Dashboard | หมายเหตุ |
|---------------------|-------------------|---------|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL | URL ของโปรเจ็ก |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable key | ใช้ฝั่ง client ได้ |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role (กด reveal) | **server-side เท่านั้น** |

### 3.2 ปิด Email Confirmation (สำหรับ dev)

```
Supabase Dashboard → Authentication → Providers → Email
→ ปิด "Confirm email" → Save
```

> Production: ควรเปิดไว้และทำ email verification flow เพิ่มเติม

### 3.3 ไฟล์ .env.local

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_xxxx
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

> ⚠️ `.env.local` อยู่ใน `.gitignore` — ไม่ถูก commit ขึ้น git

---

## 4. อธิบาย Code ทีละไฟล์

### 4.1 หน้าสมัคร — `src/app/register/page.jsx`

หน้า Client Component ที่ไม่ต้องการ authentication

**State:**
```js
const [form, setForm]       // { name, email, password, confirmPassword }
const [loading, setLoading] // ปิดปุ่มระหว่างส่ง request
const [error, setError]     // แสดง error ใต้ฟอร์ม
```

**Validation ฝั่ง client (ก่อนส่ง API):**

| เงื่อนไข | Error Message |
|---------|--------------|
| ไม่กรอก name/email/password | "Please fill in all required fields" |
| password ≠ confirmPassword | "Passwords do not match" |
| password < 6 ตัวอักษร | "Password must be at least 6 characters" |

**Flow หลัง validate ผ่าน:**
```
POST /api/auth/register { email, password, customer_name }
    ├── res.ok → router.push("/login?registered=true")
    └── !res.ok → setError(result.error)
```

---

### 4.2 API Register — `src/app/api/auth/register/route.js`

รับ `POST` เท่านั้น ใช้ `supabaseAdmin` (Service Role Key)

**ขั้นตอนที่ 1 — สร้าง Supabase Auth user:**
```js
supabaseAdmin.auth.admin.createUser({
  email,
  password,
  app_metadata: { role: "customer" }, // ระบุ role ให้ login page อ่านได้
  email_confirm: true,                 // ข้าม email verification
})
```

- ใช้ `admin.createUser()` แทน `signUp()` เพราะสามารถ set `app_metadata.role` และ `email_confirm` ได้ทันที
- ต้องใช้ Service Role Key เท่านั้น — Anon key ไม่มีสิทธิ์เรียก `auth.admin`

**ขั้นตอนที่ 2 — Insert ลงตาราง customers:**
```js
supabaseAdmin.from("customers")
  .insert([{ user_id: userId, customer_name }])
```

- `user_id` คือ UUID จาก Supabase Auth — ใช้เชื่อมข้อมูล customer กับ Auth user
- ใช้ในภายหลังตอน login เพื่อ query `GET /api/customers/:userId`

**Rollback กรณี insert ล้มเหลว:**
```js
if (error) {
  await supabaseAdmin.auth.admin.deleteUser(userId)
  // ป้องกัน orphan Auth account ที่ไม่มีข้อมูลใน customers table
}
```

**Validation ฝั่ง server:**
- ตรวจว่ามี `email`, `password`, `customer_name` — ถ้าไม่มี return 400
- Email ซ้ำ → Supabase return error `"User already registered"`

**Response:**
```json
// 201 Created
{ "success": true, "customer": { "id": 10, "user_id": "uuid...", ... } }

// 400 Bad Request
{ "error": "User already registered" }
```

---

### 4.3 หน้า Login — `src/app/login/page.jsx`

**สิ่งที่เพิ่มจากเดิม:**

**1. Success banner หลังสมัครสำเร็จ:**
```js
// อ่าน ?registered=true จาก URL
const searchParams = useSearchParams();
useEffect(() => {
  if (searchParams.get("registered") === "true") setRegistered(true);
}, [searchParams]);
```

**2. Error message แทน `alert()`:**
```js
if (error.message.toLowerCase().includes("email not confirmed")) {
  setLoginError("Please confirm your email before logging in.");
} else if (error.message.toLowerCase().includes("invalid login")) {
  setLoginError("Incorrect email or password.");
} else {
  setLoginError(error.message); // fallback แสดง error จาก Supabase
}
```

**3. Login flow แยกตาม role:**
```js
const user = data.user;
if (user.app_metadata?.role === "admin") {
  // → /today-rental
} else if (user.app_metadata?.role === "customer") {
  // GET /api/customers/:userId → เก็บ profile ใน localStorage → /my-rentals
} else {
  setLoginError("Account not recognized. Please contact admin.");
}
```

**4. ลิงก์ไปหน้าสมัคร:**
```jsx
<a href="/register">Register here</a>
```

---

### 4.4 Navbar — `src/app/components/NavBar.jsx`

**สิ่งที่เปลี่ยนจากเดิม:**

**1. ซ่อน menu บนหน้า login/register:**
```js
const pathname = usePathname();
const isAuthPage = pathname === "/login" || pathname === "/register";

// ใช้ใน JSX
{!isAuthPage && role === "admin" && (...)}
{!isAuthPage && role === "customer" && (...)}
```

**2. Logout ล้าง localStorage ด้วย:**
```js
const handleLogout = async () => {
  await supabase.auth.signOut();
  localStorage.removeItem("userRole");
  localStorage.removeItem("userProfile");
  setRole(null);
  setProfile(null);
  router.push("/login");
};
```

**3. รูปโปรไฟล์ใน Navbar ใช้ ui-avatars เป็น fallback:**
```jsx
<img
  src={profile.img || `https://ui-avatars.com/api/?name=${profile.name}`}
  onError={(e) => { e.target.src = "https://ui-avatars.com/api/?name=User"; }}
/>
```

**4. รับ `onUpdated` callback จาก Modal เพื่ออัปเดตรูปทันที:**
```jsx
<MyProfileModal
  onUpdated={(updatedProfile) => setProfile(updatedProfile)}
/>
```

---

### 4.5 Profile Modal — `src/app/components/MyProfileModal.jsx`

Component เดียวที่มี 2 mode ควบคุมด้วย state `isEditing`

**Props:**
| Prop | Type | คำอธิบาย |
|------|------|---------|
| `isOpen` | boolean | เปิด/ปิด modal |
| `onClose` | function | callback เมื่อกด Close |
| `profile` | object | ข้อมูลโปรไฟล์ปัจจุบัน |
| `onUpdated` | function | callback ส่งข้อมูลใหม่กลับไป Navbar |

**State:**
```js
const [isEditing, setIsEditing] // toggle view/edit mode
const [form, setForm]           // { name, mobile, address, image }
const [preview, setPreview]     // URL preview รูปโปรไฟล์
const [saving, setSaving]       // loading ระหว่าง save
const [error, setError]         // error message
```

**useEffect sync form กับ profile:**
```js
useEffect(() => {
  if (profile) {
    setForm({ name: profile.name, mobile: profile.mobile, address: profile.address, image: null });
    setPreview(profile.img || null);
  }
}, [profile]);
```

**useEffect reset เมื่อปิด modal:**
```js
useEffect(() => {
  if (!isOpen) { setIsEditing(false); setError(""); }
}, [isOpen]);
```

**handleSave() flow:**
```
1. validate: name ต้องไม่ว่าง
2. getUser() → ดึง userId จาก Supabase Auth session
3. ถ้า form.image เป็น File → uploadImage(file, "customers") → imgUrl, imgPath
4. PUT /api/customers/:userId
5. อัปเดต localStorage("userProfile")
6. onUpdated(updatedProfile) → Navbar re-render รูปทันที
7. setIsEditing(false)
```

**การแสดงรูปโปรไฟล์:**
- มีรูป → แสดงรูปจริง
- ไม่มีรูป → `ui-avatars.com` generate รูปตัวอักษรชื่อ
- โหลดรูปไม่ได้ → `onError` fallback เป็น ui-avatars

**View mode** — แสดง Name/Tel/Address + ปุ่ม Edit + ปุ่ม Close

**Edit mode** — กดรูปเพื่อเปลี่ยน + input fields + ปุ่ม Save/Cancel

---

### 4.6 API Customers — `src/app/api/customers/[id]/route.js`

**GET** — ดึงข้อมูล customer ตาม `user_id`:
```js
supabaseAdmin.from("customers").select("*").eq("user_id", id).single()
```

ถูกเรียกตอน login สำเร็จ เพื่อโหลด profile ลง localStorage

**PUT** — อัปเดตข้อมูล customer:
```js
supabaseAdmin.from("customers")
  .update({ customer_name, customer_mobile, customer_address, img_url, img_path })
  .eq("user_id", id)
  .select().single()
```

- `id` คือ UUID จาก Supabase Auth (ไม่ใช่ integer primary key ของตาราง)
- filter ด้วย `user_id` เพื่อให้ลูกค้าแก้ได้เฉพาะข้อมูลตัวเอง

---

## 5. User Flow ทั้งหมด

### 5.1 Self-Registration Flow
```
เปิด /login → คลิก "Register here"
→ /register
→ กรอก Full Name, Email, Password, Confirm Password
→ กด Register
→ POST /api/auth/register
    → admin.createUser() (role: customer, email_confirm: true)
    → INSERT customers (user_id, customer_name)
    → 201 Created
→ redirect /login?registered=true
→ แสดง banner "Registration successful!"
→ Login → GET /api/customers/:userId → เก็บ profile ใน localStorage
→ redirect /my-rentals
```

### 5.2 Edit Profile Flow
```
Login เสร็จ → คลิก "Profile" ใน Navbar
→ MyProfileModal เปิด (View mode)
    แสดง: รูปโปรไฟล์ / Name / Tel / Address
→ คลิกปุ่ม "Edit"
→ Edit mode
    - คลิกรูป → เลือกไฟล์รูปใหม่ (preview ทันที)
    - แก้ไข Name / Tel / Address
→ กด Save
    → validate name
    → ถ้ามีรูปใหม่: uploadImage() → imgUrl, imgPath
    → PUT /api/customers/:userId
    → อัปเดต localStorage("userProfile")
    → onUpdated() → Navbar แสดงรูปใหม่ทันที
    → กลับ View mode พร้อมข้อมูลใหม่
```

---

## 6. วิธีรัน

```bash
npm install
npm run dev
```

เปิด browser ที่ `http://localhost:3000`

---

## 7. ชุดข้อมูลทดสอบ

### Register
| Field | Value |
|-------|-------|
| Full Name | John Smith |
| Email | john@test.com |
| Password | 123456 |
| Confirm Password | 123456 |

### Edit Profile
| Field | Value |
|-------|-------|
| Name | John Smith Jr. |
| Tel | 0891234567 |
| Address | 55 Rama 4 Rd, Bangkok 10110 |

### Validation Error Cases
| กรณี | สิ่งที่ทำ | Error ที่คาดหวัง |
|------|---------|----------------|
| ไม่กรอก Name | เว้น Name ว่าง กด Register | "Please fill in all required fields" |
| Password ไม่ตรง | Password: `abc123`, Confirm: `abc999` | "Passwords do not match" |
| Password สั้น | Password: `123`, Confirm: `123` | "Password must be at least 6 characters" |
| Email ซ้ำ | สมัครด้วย email ที่มีในระบบ | "User already registered" |
| Edit ลบ Name | ลบ Name จนว่าง กด Save | "Name is required" |

---

## 8. API Reference

### POST `/api/auth/register`

**Request Body:**
```json
{
  "email": "john@test.com",
  "password": "123456",
  "customer_name": "John Smith"
}
```

**Response 201:**
```json
{
  "success": true,
  "customer": {
    "id": 10,
    "user_id": "uuid-...",
    "customer_name": "John Smith",
    "customer_mobile": null,
    "customer_address": null,
    "img_url": null
  }
}
```

**Response 400:**
```json
{ "error": "User already registered" }
```

---

### GET `/api/customers/:userId`

- `userId` = UUID จาก Supabase Auth
- ถูกเรียกตอน login เพื่อโหลด profile

**Response 200:**
```json
{
  "id": 10,
  "user_id": "uuid-...",
  "customer_name": "John Smith",
  "customer_mobile": "0891234567",
  "customer_address": "Bangkok",
  "img_url": "https://...",
  "img_path": "uuid.jpg"
}
```

---

### PUT `/api/customers/:userId`

**Request Body:**
```json
{
  "customer_name": "John Smith Jr.",
  "customer_mobile": "0891234567",
  "customer_address": "55 Rama 4 Rd, Bangkok",
  "img_url": "https://...",
  "img_path": "uuid.jpg"
}
```

**Response 200:** ข้อมูล customer ที่อัปเดตแล้ว

---

## 9. Branch Strategy

| Branch | งาน |
|--------|-----|
| `main` | production-ready code |
| `feature/customer-register` | Self-Registration |
| `feature/edit-profile` | Edit Profile (แตกจาก feature/customer-register) |

**ลำดับการ merge:**
```
feature/edit-profile → feature/customer-register → main
```

---

## 10. สิ่งที่ต้องระวัง

| ประเด็น | รายละเอียด |
|---------|-----------|
| `SUPABASE_SERVICE_ROLE_KEY` | ต้องไม่ขึ้นต้นด้วย `NEXT_PUBLIC_` — ใช้ฝั่ง server เท่านั้น |
| `admin.createUser()` vs `signUp()` | ใช้ `admin.createUser()` เพราะ set `app_metadata.role` และ `email_confirm` ได้ทันที |
| `user_id` vs `id` | ตาราง customers มีทั้ง `id` (integer PK) และ `user_id` (UUID จาก Auth) — API ใช้ `user_id` เป็น filter |
| account unconfirmed | account ที่สมัครก่อนปิด email confirm จะ login ไม่ได้ ต้องลบและสมัครใหม่ |
| localStorage sync | หลัง edit profile สำเร็จ ต้องอัปเดต localStorage ด้วย ไม่งั้น Navbar จะแสดงข้อมูลเก่าหลัง refresh |
