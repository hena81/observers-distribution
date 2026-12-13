import { NextRequest, NextResponse } from "next/server";
import { authenticateUser } from "@/lib/auth";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/session";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const username = typeof body?.username === "string" ? body.username.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const rememberMe = Boolean(body?.rememberMe);

    if (!username || !password) {
      return NextResponse.json(
        { error: "يرجى إدخال اسم المستخدم وكلمة المرور" },
        { status: 400 }
      );
    }

    const user = await authenticateUser(username, password);
    if (!user) {
      return NextResponse.json(
        { error: "اسم المستخدم أو كلمة المرور غير صحيحة" },
        { status: 401 }
      );
    }

    const ttlSeconds = rememberMe ? 60 * 60 * 24 * 7 : 60 * 60 * 24;
    const exp = Date.now() + ttlSeconds * 1000;

    const token = await signSessionToken({
      userId: user.id,
      username: user.username,
      displayName: user.displayName,
      role: user.role,
      exp,
    });

    const res = NextResponse.json({ user });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: ttlSeconds,
    });

    return res;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء تسجيل الدخول" },
      { status: 500 }
    );
  }
}
