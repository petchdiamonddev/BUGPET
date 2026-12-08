import authService from './auth.service.js';

const REFRESH_COOKIE_NAME = 'refreshToken';

const getCookieOptions = () => ({
  httpOnly: true,
  // production ใช้ cookie แบบ secure (ต้องผ่าน HTTPS) ตั้ง COOKIE_SECURE=false ถ้าทดลองผ่าน http ที่ไม่ใช่ localhost
  secure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 วัน
});

const clearRefreshCookie = (res) =>
  res.clearCookie(REFRESH_COOKIE_NAME, { ...getCookieOptions(), maxAge: undefined });

// error ทั้งหมดถูกส่งต่อให้ global error handler ใน app.js (Express 5 จับ async error ให้เอง)
// จึงได้รูปแบบ { success, code, message } เหมือน route อื่น
class AuthController {
  async register(req, res) {
    const { username, email, password, acceptTerms } = req.body;
    const newUser = await authService.register({ username, email, password, acceptTerms, ip: req.ip });
    return res.status(201).json({
      success: true,
      message: 'สมัครสมาชิกสำเร็จ',
      data: newUser,
    });
  }

  async login(req, res) {
    const { identifier, username, email, password } = req.body;
    const { user, accessToken, refreshToken } = await authService.login({
      identifier: identifier || username || email,
      password,
      userAgent: req.get('user-agent'),
      ip: req.ip,
    });

    // ตั้งค่า HttpOnly Cookie สำหรับ Refresh Token
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, getCookieOptions());

    return res.status(200).json({
      success: true,
      message: 'เข้าสู่ระบบสำเร็จ',
      data: { user, accessToken },
    });
  }

  async refreshToken(req, res) {
    const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;

    let result;
    try {
      result = await authService.refreshToken(refreshToken);
    } catch (error) {
      // refresh ไม่ผ่าน ล้าง Cookie เพื่อความปลอดภัย แล้วส่ง error ต่อ
      clearRefreshCookie(res);
      throw error;
    }

    // ออก Refresh Token ใบใหม่ (Refresh Token Rotation)
    // ถ้าเป็นคำขอที่ซ้อนกับอีกคำขอ จะไม่มี token ใหม่ ให้ cookie เดิมจากคำขอแรกใช้ต่อ
    if (result.refreshToken) {
      res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getCookieOptions());
    }

    return res.status(200).json({
      success: true,
      message: 'ต่ออายุเซสชันสำเร็จ',
      data: { user: result.user, accessToken: result.accessToken },
    });
  }

  async logout(req, res) {
    const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;

    // ออกจากระบบต้องสำเร็จเสมอ แม้ลบเซสชันใน DB ไม่ได้ก็ยังล้าง Cookie ฝั่งเบราว์เซอร์
    try {
      await authService.logout({ refreshToken });
    } catch {
      // ignore
    }
    clearRefreshCookie(res);

    return res.status(200).json({ success: true, message: 'ออกจากระบบสำเร็จ' });
  }

  async logoutAll(req, res) {
    await authService.logoutAll(req.user.id);
    clearRefreshCookie(res);
    return res.status(200).json({
      success: true,
      message: 'ออกจากระบบทุกอุปกรณ์สำเร็จ',
    });
  }

  async me(req, res) {
    const user = await authService.getMe(req.user.id);
    return res.status(200).json({ success: true, data: user });
  }

  async updateProfile(req, res) {
    const updated = await authService.updateProfile(req.user.id, req.body);
    return res.status(200).json({
      success: true,
      message: 'อัปเดตโปรไฟล์เรียบร้อยแล้ว',
      data: updated,
    });
  }

  async changeEmail(req, res) {
    const data = await authService.changeEmail(req.user.id, req.body);
    return res.status(200).json({ success: true, message: 'เปลี่ยนอีเมลเรียบร้อยแล้ว', data });
  }

  async listLogins(req, res) {
    const data = await authService.listLogins(req.user.id);
    return res.status(200).json({ success: true, data });
  }

  async exportData(req, res) {
    const data = await authService.exportData(req.user.id);
    res.setHeader('Content-Disposition', 'attachment; filename="bugpet-my-data.json"');
    return res.status(200).json({ success: true, data });
  }

  async listSessions(req, res) {
    const data = await authService.listSessions(req.user.id, req.cookies?.[REFRESH_COOKIE_NAME]);
    return res.status(200).json({ success: true, data });
  }

  async revokeSession(req, res) {
    await authService.revokeSession(req.user.id, req.params.id);
    return res.status(200).json({ success: true, message: 'ออกจากระบบอุปกรณ์นั้นแล้ว' });
  }

  async deleteAccount(req, res) {
    await authService.deleteAccount(req.user.id, req.body);
    clearRefreshCookie(res);
    return res.status(200).json({ success: true, message: 'ลบบัญชีเรียบร้อยแล้ว' });
  }

  async changePassword(req, res) {
    const result = await authService.changePassword(req.user.id, req.body);
    return res.status(200).json({ success: true, message: result.message });
  }
}

export default new AuthController();
