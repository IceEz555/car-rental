import { supabaseAdmin } from "@/lib/supabase-admin";

export async function POST(req) {
  const body = await req.json();
  const { email, password, customer_name } = body;

  if (!email || !password || !customer_name) {
    return Response.json(
      { error: "Email, password and name are required" },
      { status: 400 }
    );
  }

  // สร้าง Auth user ด้วย admin client — set role = customer ทันที ไม่ต้องยืนยัน email
  const { data: authData, error: authError } =
    await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      app_metadata: { role: "customer" },
      email_confirm: true,
    });

  if (authError) {
    return Response.json({ error: authError.message }, { status: 400 });
  }

  const userId = authData.user.id;

  // Insert ข้อมูลลงตาราง customers
  const { data, error } = await supabaseAdmin
    .from("customers")
    .insert([{ user_id: userId, customer_name }])
    .select()
    .single();

  if (error) {
    // rollback — ลบ Auth user ถ้า insert ล้มเหลว
    await supabaseAdmin.auth.admin.deleteUser(userId);
    return Response.json({ error: error.message }, { status: 400 });
  }

  return Response.json({ success: true, customer: data }, { status: 201 });
}
