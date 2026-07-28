export const emailVerifiedTemplate = (data) => ({
  description: `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 550px; margin: 0 auto; padding: 30px; border: 1px solid #e4e6eb; border-radius: 12px; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
      <div style="text-align: center; margin-bottom: 25px;">
        <h2 style="color: #1a1a1a; margin-bottom: 10px; font-size: 24px;">Verify Your Email Address</h2>
        <p style="color: #65676b; font-size: 16px; margin: 0;">Welcome, ${data.firstName}! Please confirm your account below.</p>
      </div>
      
      <div style="text-align: center; margin: 35px 0;">
        <a href="${data.link}" target="_blank" style="background-color: #2563eb; color: #ffffff; padding: 14px 32px; text-decoration: none; font-size: 16px; font-weight: 600; border-radius: 6px; display: inline-block; transition: background-color 0.2s ease;">
          Verify Email Account
        </a>
      </div>
    </div>
  `,
  arabicDescription: `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 550px; margin: 0 auto; padding: 30px; border: 1px solid #e4e6eb; border-radius: 12px; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0,0,0,0.05); direction: rtl; text-align: right;">
      <div style="text-align: center; margin-bottom: 25px;">
        <h2 style="color: #1a1a1a; margin-bottom: 10px; font-size: 24px;">تأكيد البريد الإلكتروني</h2>
        <p style="color: #65676b; font-size: 16px; margin: 0;">مرحباً ${data.firstName}! يرجى تأكيد حسابك بالضغط أدناه.</p>
      </div>
      
      <div style="text-align: center; margin: 35px 0;">
        <a href="${data.link}" target="_blank" style="background-color: #2563eb; color: #ffffff; padding: 14px 32px; text-decoration: none; font-size: 16px; font-weight: 600; border-radius: 6px; display: inline-block;">
          تفعيل الحساب الشخصي
        </a>
      </div>
    </div>
  `
});