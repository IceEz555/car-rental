# Customer Self-Registration Feature

Branch: `feature/customer-register`

---

## 1. ภาพรวม (Overview)

ฟีเจอร์นี้เพิ่มความสามารถให้ลูกค้าสมัครสมาชิกได้เองผ่านหน้า `/register`
ระบบจะสร้าง Supabase Auth account พร้อม role `customer` และบันทึกข้อมูลลงตาราง `customers` ในขั้นตอนเดียว

### Flow ภาพรวม

```
ผู้ใช้เปิด /login
    → คลิก "Register here"
    → กรอกข้อมูลที่ /register (Name, Email, Password)
    → กด Register
    → POST /api/auth/register
        → admin.createUser() — สร้าง Auth user, role: customer, email_confirm: true
        → INSERT ลงตาราง customers
    → redirect ไป /login?registered=true
    → แสดง "Registration successful!"
    → Login → ไปหน้า /my-rentals
```

---

## 2. การตั้งค่า Supabase

### 2.1 หา API Keys

1. เปิด [supabase.com/dashboard](https://supabase.com/dashboard) → เลือกโปรเจ็ก
2. ไปที่ **Project Settings** (ไอคอนเฟือง) → **API**
3. คัดลอกค่าต่อไปนี้:

| ตัวแปร | ที่อยู่ใน Dashboard | หมายเหตุ |
|--------|-------------------|----------|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL | URL ของโปรเจ็ก |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable key / anon key | ใช้ฝั่ง client ได้ |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role (กด reveal) | **ใช้ฝั่ง server เท่านั้น** |

> ⚠️ `service_role` key มีสิทธิ์เต็ม ห้าม expose ฝั่ง client และห้าม commit ขึ้น git

### 2.2 ปิด Email Confirmation 

เพื่อให้ลูกค้า login ได้ทันทีหลังสมัคร โดยไม่ต้องยืนยัน email:

1. Supabase Dashboard → **Authentication** → **Providers**
2. คลิก **Email**
3. ปิด toggle **"Confirm email"**
4. กด **Save**

> หมายเหตุ: สำหรับ production ควรเปิดไว้และจัดการ email verification flow เพิ่มเติม

### 2.3 ตั้งค่า .env.local

สร้างไฟล์ `.env.local` ที่ root โปรเจ็ก:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_xxxx
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

> `.env.local` อยู่ใน `.gitignore` แล้ว จะไม่ถูก commit ขึ้น git

---

## 3. ไฟล์ที่เกี่ยวข้อง

| ไฟล์ | ประเภท | หน้าที่ |
|------|--------|---------|
| `src/app/register/page.jsx` | Frontend (Client Component) | หน้าฟอร์มสมัครสมาชิก |
| `src/app/api/auth/register/route.js` | Backend (API Route) | สร้าง Auth user + insert customers |
| `src/app/login/page.jsx` | Frontend (แก้ไข) | เพิ่มลิงก์ Register + error/success message |
| `src/app/api/customers/[id]/route.js` | Backend (API Route) | GET ข้อมูลลูกค้าตาม user_id |

---

## 4. อธิบาย Code

### 4.1 หน้าสมัคร — `src/app/register/page.jsx`

```
RegisterPage
├── State
│   ├── form        — { name, email, password, confirmPassword }
│   ├── loading     — ปิดปุ่มระหว่างส่งข้อมูล
│   └── error       — ข้อความ error แสดงใต้ฟอร์ม
│
├── handleChange()  — อัปเดต form state + ล้าง error
│
└── handleSubmit()
    ├── Validate ฝั่ง client
    │   ├── ต้องมี name, email, password
    │   ├── password === confirmPassword
    │   └── password ยาวอย่างน้อย 6 ตัวอักษร
    ├── POST /api/auth/register
    ├── ถ้า error → แสดง error message
    └── ถ้าสำเร็จ → router.push("/login?registered=true")
```

**ฟิลด์ในฟอร์ม:**

| ฟิลด์ | Required |
|-------|----------|
| Full Name | ✅ |
| Email | ✅ |
| Password (min 6 ตัว) | ✅ |
| Confirm Password | ✅ |

---

### 4.2 API Route — `src/app/api/auth/register/route.js`

รับ `POST` เท่านั้น ทำงาน 2 ขั้นตอน:

**ขั้นตอนที่ 1 — สร้าง Supabase Auth user**

```js
supabaseAdmin.auth.admin.createUser({
  email,
  password,
  app_metadata: { role: "customer" },  // กำหนด role ให้ระบบ login รู้ว่าเป็น customer
  email_confirm: true,                  // ข้ามขั้นตอน email verification
})
```

- ใช้ `supabaseAdmin` (Service Role Key) เพราะ `auth.admin` ต้องการสิทธิ์ระดับ admin
- `app_metadata.role` ถูกอ่านตอน login ใน `login/page.jsx` เพื่อ redirect ไปหน้าที่ถูกต้อง

**ขั้นตอนที่ 2 — Insert ลงตาราง customers**

```js
supabaseAdmin.from("customers").insert([{
  user_id: userId,      // UUID จาก Auth — ใช้เชื่อมกับ /api/customers/[id]
  customer_name,
}])
```

**Rollback กรณี insert ล้มเหลว:**

```js
if (error) {
  await supabaseAdmin.auth.admin.deleteUser(userId);
  // ลบ Auth user ออกเพื่อไม่ให้มี orphan account
}
```

**Validation ฝั่ง server:**
- ตรวจว่ามี `email`, `password`, `customer_name`
- ถ้า email ซ้ำ Supabase จะ return error `"User already registered"`

---

### 4.3 API Route — `src/app/api/customers/[id]/route.js`

```js
// GET /api/customers/:userId
// ดึงข้อมูลลูกค้าโดยใช้ user_id (UUID จาก Supabase Auth)
supabaseAdmin.from("customers").select("*").eq("user_id", id).single()
```

ถูกเรียกตอน login สำเร็จ เพื่อโหลด profile ลง `localStorage`:

```js
// ใน login/page.jsx
const res = await fetch(`/api/customers/${user.id}`);
const customerData = await res.json();
localStorage.setItem("userProfile", JSON.stringify(profile));
```

---

### 4.4 หน้า Login — `src/app/login/page.jsx` (ส่วนที่แก้ไข)

**เพิ่ม 1: ลิงก์ไปหน้าสมัคร**
```jsx
<a href="/register">Register here</a>
```

**เพิ่ม 2: Success message หลังสมัครสำเร็จ**
```js
// อ่าน ?registered=true จาก URL
const searchParams = useSearchParams();
useEffect(() => {
  if (searchParams.get("registered") === "true") setRegistered(true);
}, [searchParams]);
```

**เพิ่ม 3: Error message แทน alert()**
```js
if (error.message.includes("email not confirmed")) {
  setLoginError("Please confirm your email before logging in.");
} else if (error.message.includes("invalid login")) {
  setLoginError("Incorrect email or password.");
}
```

---

## 5. วิธีรันโปรเจ็ก

```bash
npm install
npm run dev
```

เปิด browser ที่ `http://localhost:3000`

---

## 6. วิธีทดสอบ

### 6.1 Happy Path

1. เปิด `/login` → คลิก **"Register here"**
2. กรอก: Name, Email, Password, Confirm Password → กด **Register**
3. ✅ redirect ไป `/login` พร้อม banner เขียว
4. Login ด้วย email/password ที่สมัคร
5. ✅ redirect ไป `/my-rentals`

**ตรวจสอบใน Supabase:**
- Authentication → Users → มี user ใหม่, Last sign in ไม่ใช่ "Waiting for verification"
- Table Editor → customers → มีแถวใหม่ที่มี `user_id` ตรงกัน

### 6.2 Validation Errors

| กรณี | ผลที่คาดหวัง |
|------|-------------|
| ไม่กรอก Name/Email/Password | "Please fill in all required fields" |
| Password ไม่ตรงกัน | "Passwords do not match" |
| Password < 6 ตัว | "Password must be at least 6 characters" |
| Email ซ้ำ | "User already registered" |

### 6.3 ทดสอบ API โดยตรง

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"123456","customer_name":"Test User"}'
```

**Response สำเร็จ (201):**
```json
{ "success": true, "customer": { "id": 10, "user_id": "uuid...", "customer_name": "Test User" } }
```

---

## 7. Branch Strategy

| Branch | งาน |
|--------|-----|
| `main` | production-ready code |
| `feature/customer-register` | ฟีเจอร์นี้ (self-registration) |


---

## 8. สิ่งที่ต้องระวัง

| ประเด็น | รายละเอียด |
|---------|-----------|
| `SUPABASE_SERVICE_ROLE_KEY` | ต้องไม่ขึ้นต้นด้วย `NEXT_PUBLIC_` — ใช้ฝั่ง server เท่านั้น |
| `email_confirm: true` | ใช้ได้เฉพาะ `admin.createUser()` เท่านั้น ไม่ใช่ `signUp()` |
| account เก่าที่ unconfirmed | ต้องลบออกจาก Authentication → Users ก่อนสมัครใหม่ด้วย email เดิม |
| ตาราง customers | ต้องมีคอลัมน์ `user_id` (UUID) สำหรับเชื่อมกับ Supabase Auth |
